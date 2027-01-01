import type { AnalysisResult } from "./types.ts";

export type Section = { heading: string; lines: string[]; questions?: boolean };

export type SpecRow = {
  stage: string;
  label: string;
  confirmed: string;
  toBeConfirmed: string;
  missing: string;
  edited?: boolean;
};

export type SpecTable = {
  heading: string;
  rows: SpecRow[];
};

export type DraftSummary = {
  total: number;
  confirmed: number;
  toBeConfirmed: number;
  missing: number;
  readinessPct: number;
};

export type Draft = {
  title: string;
  stamp: string;
  categories?: string[];
  summary?: DraftSummary;
  specTables?: SpecTable[];
  sections: Section[];
  questionGroups?: { heading: string; items: { number: number; text: string }[] }[];
};

const plainLabels: Record<string, string> = {
  users: "Who will use it",
  features: "What people can do",
  constraints: "What to include or avoid",
  done: "How we’ll know it’s ready",
  approver: "Who gives final approval",
  integrations: "Connected services",
  deliverables: "Items to create",
  count: "Work requested",
  revisions: "Rounds of changes",
  publishing_owner: "Who will publish it",
  paid_or_organic: "Paid or unpaid promotion",
};
const schedule = new Set(["deadline", "budget", "dates", "shoot_dates", "schedule"]);
const work = new Set([
  "deliverables",
  "features",
  "pages",
  "formats",
  "count",
  "length",
  "duration",
  "platforms",
  "content",
]);
const goals = new Set(["goal", "product", "target", "topic", "brand", "users", "audience"]);

function cleanBudget(field: string, value: string): string {
  return field === "budget"
    ? value.replace(/^budget(?: of| is)?\s*:?\s*(?=[$₹€£\d])/i, "")
    : value;
}

export function buildDraft(
  result: AnalysisResult,
  title: string,
  labels: Record<string, string>,
  edits: Record<string, string>,
  questions: Record<string, string>,
  partial: boolean,
  prompts: Record<string, string> = {},
): Draft {
  const sections: Section[] = [
    { heading: "Project and audience", lines: [] },
    { heading: "What we’ll deliver", lines: [] },
    { heading: "Timing and budget", lines: [] },
    { heading: "Other requirements", lines: [] },
    { heading: "Proposed changes for your review", lines: [] },
    { heading: "What we need before work starts", questions: true, lines: [] },
    { heading: "Other questions for you", questions: true, lines: [] },
  ];
  const multi = result.categories.length > 1;
  const prefix = (category: string) => (multi ? (labels[category] ?? category) + " · " : "");

  // Tabular specification grouped by category -> ordered stage rows
  const tableMap = new Map<string, SpecRow[]>();
  let confirmedCount = 0;
  let toBeConfirmedCount = 0;
  let missingCount = 0;

  for (const item of result.brief) {
    const edited = edits[item.fieldKey] !== undefined;
    const editedText = edited ? edits[item.fieldKey]!.trim() : "";
    const label = plainLabels[item.field] ?? item.label;

    // Populate legacy narrative sections (used by the Overview summary panel)
    const sectionText = edited
      ? editedText
      : item.status === "confirmed"
        ? item.displayValue
        : item.quotes
            .filter((q) => q.status === "confirmed" && !schedule.has(item.field))
            .map((q) => q.text)
            .join("; ");
    if (sectionText) {
      const index = edited
        ? 4
        : goals.has(item.field)
          ? 0
          : work.has(item.field)
            ? 1
            : schedule.has(item.field)
              ? 2
              : 3;
      const value = cleanBudget(item.field, sectionText);
      sections[index]!.lines.push(prefix(item.category) + label + ": " + value);
    }

    // Build Confirmed / To be confirmed / Missing cells for the Specification table
    let confirmed = "";
    let toBeConfirmed = "";
    let missing = "";

    if (edited && editedText) {
      confirmed = `${cleanBudget(item.field, editedText)} (Proposed edit)`;
      confirmedCount += 1;
    } else if (item.status === "confirmed") {
      confirmed = cleanBudget(item.field, item.displayValue);
      confirmedCount += 1;
    } else if (item.status === "unclear") {
      const verifiedPart = item.quotes
        .filter((q) => q.status === "confirmed")
        .map((q) => cleanBudget(item.field, q.text))
        .join("; ");
      const unclearPart = item.quotes
        .filter((q) => q.status === "unclear")
        .map((q) => cleanBudget(item.field, q.text))
        .join("; ");
      confirmed = verifiedPart;
      if (item.displayValue.toLowerCase().includes("conflicting")) {
        toBeConfirmed = unclearPart
          ? `Conflicting details: ${unclearPart}`
          : "Conflicting details to confirm";
      } else {
        toBeConfirmed = unclearPart || "Needs clarification";
      }
      toBeConfirmedCount += 1;
    } else {
      missing = "Not provided yet";
      missingCount += 1;
    }

    const catHeading = multi ? labels[item.category] ?? item.category : "Specification";
    const rows = tableMap.get(catHeading) ?? [];
    rows.push({
      stage: item.stage,
      label,
      confirmed,
      toBeConfirmed,
      missing,
      edited,
    });
    tableMap.set(catHeading, rows);
  }

  const specTables: SpecTable[] = [...tableMap.entries()].map(([heading, rows]) => ({
    heading,
    rows,
  }));

  const blockingItems: string[] = [];
  const otherItems: string[] = [];
  const seen = new Set<string>();

  for (const q of result.questions) {
    // Replace the analyzer's generic quote prompt with the client-facing framework question.
    const prompt = q.text.startsWith("You mentioned ") ? prompts[q.fieldKey] ?? q.text : q.text;
    const answer = (questions[q.fieldKey] ?? prompt).trim();
    if (!answer) continue;
    const line = prefix(q.category) + answer;
    if (seen.has(line)) continue;
    seen.add(line);
    if (q.priority === 1) {
      blockingItems.push(line);
      sections[5]!.lines.push(line);
    } else {
      otherItems.push(line);
      sections[6]!.lines.push(line);
    }
  }

  for (const section of sections) {
    if (section.questions) {
      section.lines = section.lines.map((line, i) => i + 1 + ". " + line);
    }
  }

  const questionGroups = [
    {
      heading: "Before work starts",
      items: blockingItems.map((text, i) => ({ number: i + 1, text })),
    },
    {
      heading: "Other questions to confirm",
      items: otherItems.map((text, i) => ({ number: i + 1, text })),
    },
  ].filter((g) => g.items.length > 0);

  const total = result.brief.length;
  const summary: DraftSummary = {
    total,
    confirmed: confirmedCount,
    toBeConfirmed: toBeConfirmedCount,
    missing: missingCount,
    readinessPct: total > 0 ? Math.round((confirmedCount / total) * 100) : 0,
  };

  const date = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const stamp = [
    "Draft for review",
    date,
    result.meta?.isSampleData && "Sample data",
    partial && "Selected sources only",
  ]
    .filter(Boolean)
    .join("   ·   ");

  return {
    title: title.trim() || "Project brief",
    stamp,
    categories: result.categories.map((c) => labels[c] ?? c),
    summary,
    specTables,
    sections: sections.filter((s) => s.lines.length),
    questionGroups,
  };
}
