import type { Framework, FrameworkField, ValidatedAiPoint } from "../backend/types.ts";
import { detect } from "../backend/workflows.ts";

// Shared field vocabulary for the local preview. Category-specific rules live
// alongside their questions in the framework files.
const common: Record<string, { confirmed?: string; unclear?: string }> = {
  deadline: {
    confirmed: "\\b(?:within \\d+ (?:days?|weeks?|months?)|by \\d{4}-\\d{2}-\\d{2}|by \\d{1,2}/\\d{1,2}/\\d{4})\\b",
    unclear: "\\b(?:before [^.,;\\n]{1,70}|next month|next week|asap|soon|quickly)\\b",
  },
  budget: {
    confirmed:
      "\\bbudget(?: of| is)?\\s*:?\\s*[$₹€£]?\\s*\\d[\\d,.-]*(?:\\s*(?:rupees?|rs\\.?|inr|usd|dollars?|aed|dirhams?|eur|euros?|gbp|pounds?|k|lakhs?))?\\b",
    unclear:
      "\\b(?:budget(?: of| is)?\\s*:?\\s*(?:around|about|roughly|approx(?:imately)?|up to|nearly|less than|more than|under|over|maybe)\\s*[$₹€£]?\\s*\\d[\\d,.-]*(?:\\s*(?:rupees?|rs\\.?|inr|usd|dollars?|aed|dirhams?|eur|euros?|gbp|pounds?|k|lakhs?))?|keep the budget low|low budget|tight budget|affordable budget)\\b",
  },
};
const audience =
  "\\b(?:small business owners|small businesses|startups|customers|users|visitors|students|teachers|parents|teams|members|clients|readers|buyers|shoppers|patients)\\b";
common.users = common.audience = { unclear: audience };

const vague =
  /^(?:tbd|tbc|unknown|not sure|none yet|to be (?:decided|confirmed)|n\/a|soon|asap|flexible|low|quickly|modern|simple|short|next month|next week)$/i;
const approxHedge =
  /\b(?:(?:around|about|roughly|approx(?:imately)?|up to|nearly|less than|more than|under|over)\s+[$₹€£]?\s*\d|maybe\b)/i;
const negationBefore =
  /\b(?:no|not|never|without|exclude(?:s|d|ing)?|skip|avoid|don't|do\s+not|doesn't|does\s+not|won't|will\s+not)\s+(?:(?:need|want|require|include|build|add|support)\s+)?(?:an?|the|any|my|our)?\s*$/i;

function labeledValues(text: string) {
  const values = new Map<string, string[]>();
  for (const line of text.split(/(?<=[.!?])\s+|[\n;]+/)) {
    const match = /^([^:=]{1,70})[:=]\s*(.+)$/.exec(line.trim());
    if (!match) continue;
    const label = match[1]!.trim().toLowerCase();
    values.set(label, [...(values.get(label) ?? []), match[2]!.trim()]);
  }
  return values;
}

function extractField(
  category: string,
  field: FrameworkField,
  text: string,
  values: Map<string, string[]>,
) {
  const points: ValidatedAiPoint[] = [];
  const seen = new Set<string>();
  function collect(quote: string, status: "confirmed" | "unclear") {
    quote = quote.trim().replace(/[.!?]+$/, "");
    const key = quote.toLowerCase();
    if (!quote || seen.has(key) || /\[(EMAIL|PHONE)_REDACTED\]/.test(quote)) return;
    seen.add(key);
    const finalStatus = vague.test(quote) || approxHedge.test(quote) ? "unclear" : status;
    points.push({ category, field: field.id, quote, status: finalStatus });
  }
  const keys = new Set([field.label.toLowerCase(), field.id.replaceAll("_", " ")]);
  for (const key of keys) {
    for (const value of values.get(key) ?? []) collect(value, "confirmed");
  }
  if (points.length) return points;
  for (const status of ["confirmed", "unclear"] as const) {
    const pattern = field[status] ?? common[field.id]?.[status];
    if (!pattern) continue;
    for (const match of text.matchAll(new RegExp(pattern, "gi"))) {
      const before = text.slice(Math.max(0, match.index - 40), match.index);
      if (negationBefore.test(before)) continue;
      collect(match[0], status);
    }
  }
  return points;
}

export function sampleAnalysis(text: string, frameworks: Framework[], requested?: string[]) {
  const chosen = new Set(requested?.length ? requested : detect(text, frameworks));
  const active = frameworks.filter((fw) => chosen.has(fw.category));
  const values = labeledValues(text);
  const points = active.flatMap((fw) =>
    fw.fields.flatMap((field) => extractField(fw.category, field, text, values)),
  );
  return { categories: active.map((fw) => fw.category), points };
}
