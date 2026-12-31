import { maskSources } from "./privacy.ts";
import type {
  AiOutput,
  AiPoint,
  AnalysisResult,
  BriefItem,
  BriefStatus,
  ChecklistItem,
  Framework,
  FrameworkField,
  QuestionItem,
  RejectedQuote,
  SourceInput,
  ValidatedAiPoint,
  VerifiedQuote,
} from "./types.ts";

export type { AiPoint, Framework };
export type Field = FrameworkField;

export const TO_BE_CONFIRMED = "To be confirmed";
export const DEFAULT_VISIBLE_QUESTIONS = 7;

export function fieldKey(category: string, field: string): string {
  return `${category}:${field}`;
}

export const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, " ")
    .trim();

// A quote counts only if it appears in the source text as whole words.
export function quoteExists(sourceText: string, quote: string): boolean {
  const q = normalise(quote);
  if (!q) return false;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u").test(normalise(sourceText));
}

export function splitQuestions<T>(questions: T[], limit = DEFAULT_VISIBLE_QUESTIONS): {
  visible: T[];
  more: T[];
} {
  return {
    visible: questions.slice(0, limit),
    more: questions.slice(limit),
  };
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type AiValidationResult =
  | {
      ok: true;
      data: AiOutput;
      rejectedPoints: RejectedQuote[];
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Validates the raw JSON returned by the AI model against the loaded frameworks.
 * - Top-level structure, categories, and point statuses ("confirmed" | "unclear") must be valid.
 * - Unknown category/field ids in points are rejected (dropped into rejectedPoints) and never used.
 */
export function validateAiOutput(raw: unknown, frameworks: Framework[]): AiValidationResult {
  if (!isPlainObject(raw)) {
    return { ok: false, error: "AI output must be a JSON object." };
  }

  const fwMap = new Map(frameworks.map((fw) => [fw.category, fw]));

  if (!Array.isArray(raw.categories)) {
    return { ok: false, error: "AI output must include a 'categories' array." };
  }

  const categories: string[] = [];
  for (const cat of raw.categories) {
    if (typeof cat !== "string" || !fwMap.has(cat)) {
      return { ok: false, error: `Unknown or invalid category in AI output: ${String(cat)}` };
    }
    if (!categories.includes(cat)) {
      categories.push(cat);
    }
  }

  if (!Array.isArray(raw.points)) {
    return { ok: false, error: "AI output must include a 'points' array." };
  }

  const points: ValidatedAiPoint[] = [];
  const rejectedPoints: RejectedQuote[] = [];

  for (const item of raw.points) {
    if (!isPlainObject(item)) {
      return { ok: false, error: "Every entry in AI output 'points' must be an object." };
    }

    const { category, field, status, quote } = item;

    if (typeof category !== "string" || typeof field !== "string" || typeof quote !== "string") {
      return {
        ok: false,
        error: "Each AI point must contain string values for 'category', 'field', and 'quote'.",
      };
    }

    if (status !== "confirmed" && status !== "unclear") {
      return {
        ok: false,
        error: `AI point status must be 'confirmed' or 'unclear', got: ${String(status)}`,
      };
    }

    const fw = fwMap.get(category);
    if (!fw) {
      rejectedPoints.push({
        fieldKey: fieldKey(category, field),
        category,
        field,
        quote,
        reason: "unknown_category",
      });
      continue;
    }

    const fieldExists = fw.fields.some((f) => f.id === field);
    if (!fieldExists) {
      rejectedPoints.push({
        fieldKey: fieldKey(category, field),
        category,
        field,
        quote,
        reason: "unknown_field",
      });
      continue;
    }

    points.push({ category, field, status, quote });
  }

  return {
    ok: true,
    data: {
      categories,
      points,
      ...(typeof raw.projectTitle === "string" ? { projectTitle: raw.projectTitle } : {}),
    },
    rejectedPoints,
  };
}

/**
 * Full server-side analysis pipeline:
 * 1. Masks all incoming source texts again (never trusts client-side masking).
 * 2. Verifies every AI quote strictly against the server-masked text.
 * 3. Applies each selected category framework (including optional conditions and security rule).
 * 4. Computes statuses, "To be confirmed" display values, checklist, and P1–P3 sorted questions.
 */
export function analyzeSources(params: {
  sources: SourceInput[];
  aiOutput: AiOutput;
  frameworks: Framework[];
  selectedCategories?: string[];
  preRejectedPoints?: RejectedQuote[];
}): AnalysisResult {
  const { sources, aiOutput, frameworks, selectedCategories, preRejectedPoints = [] } = params;

  const { maskedSources, warnings } = maskSources(sources);
  const combinedMaskedText = maskedSources.map((s) => s.text).join("\n");

  const fwMap = new Map(frameworks.map((fw) => [fw.category, fw]));
  const rawActive =
    selectedCategories && selectedCategories.length > 0 ? selectedCategories : aiOutput.categories;
  const categories = [...new Set(rawActive.filter((c) => fwMap.has(c)))];
  const activeSet = new Set(categories);

  if (categories.length === 0) {
    return {
      maskedSources,
      warnings,
      categories: [],
      brief: [],
      checklist: [],
      questions: [],
      rejectedQuotes: [...preRejectedPoints],
      updatedFields: [],
    };
  }

  const rejectedQuotes: RejectedQuote[] = [...preRejectedPoints];

  type VerifiedEntry = {
    category: string;
    field: string;
    status: "confirmed" | "unclear";
    quote: VerifiedQuote;
  };

  const verified: VerifiedEntry[] = [];

  for (const point of aiOutput.points) {
    const key = fieldKey(point.category, point.field);

    if (!activeSet.has(point.category)) {
      rejectedQuotes.push({
        fieldKey: key,
        category: point.category,
        field: point.field,
        quote: point.quote,
        reason: "unknown_category",
      });
      continue;
    }

    const fw = fwMap.get(point.category)!;
    if (!fw.fields.some((f) => f.id === point.field)) {
      rejectedQuotes.push({
        fieldKey: key,
        category: point.category,
        field: point.field,
        quote: point.quote,
        reason: "unknown_field",
      });
      continue;
    }

    if (!normalise(point.quote)) {
      rejectedQuotes.push({
        fieldKey: key,
        category: point.category,
        field: point.field,
        quote: point.quote,
        reason: "empty_quote",
      });
      continue;
    }

    // Match quote against individual masked sources so every quote carries its exact source.
    const matchedSource = maskedSources.find((src) => (!point.sourceId || src.id === point.sourceId) && quoteExists(src.text, point.quote));
    if (!matchedSource) {
      rejectedQuotes.push({
        fieldKey: key,
        category: point.category,
        field: point.field,
        quote: point.quote,
        reason: "not_found_in_source",
      });
      continue;
    }

    verified.push({
      category: point.category,
      field: point.field,
      status: point.status,
      quote: {
        text: point.quote,
        sourceId: matchedSource.id,
        sourceName: matchedSource.name,
      },
    });
  }

  const brief: BriefItem[] = [];
  const checklist: ChecklistItem[] = [];
  const questions: QuestionItem[] = [];

  for (const category of categories) {
    const fw = fwMap.get(category)!;

    for (const f of fw.fields) {
      // Optional conditional fields (used by Media & Production and Writing & Content in Stage 8)
      if (f.condition?.pattern && !new RegExp(f.condition.pattern, "i").test(combinedMaskedText)) {
        continue;
      }

      const key = fieldKey(fw.category, f.id);
      const own = verified.filter((v) => v.category === fw.category && v.field === f.id);
      const conflict = ["deadline", "budget"].includes(f.id) && new Set(own.map(v => normalise(v.quote.text))).size > 1;
      const confirmedQuotes = own
        .filter((v) => v.status === "confirmed")
        .map((v) => ({ ...v.quote, status: "confirmed" as const }));
      const unclearQuotes = own
        .filter((v) => v.status === "unclear")
        .map((v) => ({ ...v.quote, status: "unclear" as const }));

      const status: BriefStatus =
        conflict || unclearQuotes.length > 0
          ? "unclear"
          : confirmedQuotes.length > 0
            ? "confirmed"
            : "missing";

      const allQuotes = [...confirmedQuotes, ...unclearQuotes];
      const displayValue = conflict ? "Conflicting details — to be confirmed" :
        status === "confirmed"
          ? confirmedQuotes.map((q) => q.text).join("; ")
          : confirmedQuotes.length > 0
            ? `${confirmedQuotes.map((q) => q.text).join("; ")} (${TO_BE_CONFIRMED})`
            : TO_BE_CONFIRMED;

      brief.push({
        fieldKey: key,
        category: fw.category,
        field: f.id,
        stage: f.stage,
        label: f.label,
        priority: f.priority,
        status,
        displayValue,
        quotes: allQuotes,
      });

      checklist.push({
        fieldKey: key,
        category: fw.category,
        field: f.id,
        label: f.label,
        status,
        text: displayValue,
      });

      if (status !== "confirmed") {
        const text = conflict
          ? `Which ${f.label.toLowerCase()} should we use? We found ${allQuotes.map(q => '“' + q.text + '”').join(" and ")}.`
          : unclearQuotes.length > 0
            ? `You mentioned "${unclearQuotes.map((q) => q.text).join('", "')}". ${f.question}`
            : f.question;
        questions.push({
          fieldKey: key,
          category: fw.category,
          field: f.id,
          priority: f.priority,
          text,
        });
      }
    }

    if (fw.security && new RegExp(fw.security.pattern, "i").test(combinedMaskedText)) {
      questions.push({
        fieldKey: fieldKey(fw.category, "security"),
        category: fw.category,
        field: "security",
        priority: 1,
        text: fw.security.question,
      });
    }
  }

  // Sort P1 → P2 → P3 (Node's sort is stable, keeping framework stage order within each priority).
  questions.sort((a, b) => a.priority - b.priority);

  return {
    maskedSources,
    warnings,
    categories,
    brief,
    checklist,
    questions,
    rejectedQuotes,
    updatedFields: [],
  };
}

/**
 * Single-framework helper kept compatible with the starter test suite.
 */
export function buildBrief(request: string, points: AiPoint[], framework: Framework) {
  const verified = points.filter((p) => quoteExists(request, p.quote));

  const brief = framework.fields.map((f) => {
    const own = verified.filter((p) => p.field === f.id);
    const confirmed = own.filter((p) => p.status === "confirmed").map((p) => p.quote);
    const unclear = own.filter((p) => p.status === "unclear").map((p) => p.quote);
    const status: BriefStatus = unclear.length
      ? "unclear"
      : confirmed.length
        ? "confirmed"
        : "missing";
    return {
      fieldKey: fieldKey(framework.category, f.id),
      category: framework.category,
      id: f.id,
      stage: f.stage,
      label: f.label,
      status,
      displayValue:
        status === "confirmed"
          ? confirmed.join("; ")
          : confirmed.length > 0
            ? `${confirmed.join("; ")} (${TO_BE_CONFIRMED})`
            : TO_BE_CONFIRMED,
      confirmed,
      unclear,
    };
  });

  const questions = framework.fields.flatMap((f, i) => {
    const item = brief[i]!;
    if (item.status === "confirmed") return [];
    const text = item.unclear.length
      ? `You mentioned "${item.unclear.join('", "')}". Can you say exactly what you mean?`
      : f.question;
    return [
      {
        fieldKey: fieldKey(framework.category, f.id),
        category: framework.category,
        field: f.id,
        priority: f.priority,
        text,
      },
    ];
  });

  if (framework.security && new RegExp(framework.security.pattern, "i").test(request)) {
    questions.push({
      fieldKey: fieldKey(framework.category, "security"),
      category: framework.category,
      field: "security",
      priority: 1,
      text: framework.security.question,
    });
  }
  questions.sort((a, b) => a.priority - b.priority);

  return { brief, questions, rejected: points.filter((p) => !verified.includes(p)) };
}
