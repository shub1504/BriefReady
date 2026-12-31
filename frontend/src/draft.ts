import type { AnalysisResult, BriefItem } from "./types.ts";

export type Section = { heading: string; lines: string[]; questions?: boolean };
export type Draft = { title: string; stamp: string; sections: Section[] };

const plainLabels: Record<string, string> = {
  users: "Who will use it", features: "What people can do", constraints: "What to include or avoid",
  done: "How we’ll know it’s ready", approver: "Who gives final approval", integrations: "Connected services",
  deliverables: "Items to create", count: "Work requested", revisions: "Rounds of changes",
  publishing_owner: "Who will publish it", paid_or_organic: "Paid or unpaid promotion",
};
const schedule = new Set(["deadline", "budget", "dates", "shoot_dates", "schedule"]);
const work = new Set(["deliverables", "features", "pages", "formats", "count", "length", "duration", "platforms", "content"]);
const goals = new Set(["goal","product","target","topic","brand","users","audience"]);

export function projectTitle(items: BriefItem[], categories: string[]) {
  const subject = items.find(i => ["goal","deliverables","product","count"].includes(i.field) && i.status === "confirmed");
  const name = subject?.displayValue || categories.join(" & ");
  return name ? name[0]!.toUpperCase() + name.slice(1, 100) : "Project brief";
}

export function buildDraft(result: AnalysisResult, title: string, labels: Record<string,string>,
  edits: Record<string,string>, questions: Record<string,string>, partial: boolean, prompts: Record<string,string> = {}): Draft {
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
  const prefix = (category: string) => multi ? (labels[category] ?? category) + " · " : "";
  for (const item of result.brief) {
    const edited = edits[item.fieldKey] !== undefined;
    const text = edited ? edits[item.fieldKey]!.trim() : item.status === "confirmed" ? item.displayValue :
      item.quotes.filter(q => q.status === "confirmed" && !schedule.has(item.field)).map(q => q.text).join("; ");
    if (!text) continue;
    const index = edited ? 4 : goals.has(item.field) ? 0 : work.has(item.field) ? 1 : schedule.has(item.field) ? 2 : 3;
    const label = plainLabels[item.field] ?? item.label;
    const value = item.field === "budget" ? text.replace(/^budget(?: of| is)?\s*:?\s*(?=[$₹€£\d])/i, "") : text;
    sections[index]!.lines.push(prefix(item.category) + label + ": " + value);
  }
  const seen = new Set<string>();
  for (const q of result.questions) {
    // Replace the analyzer's generic quote prompt with the client-facing framework question.
    const prompt = q.text.startsWith("You mentioned ") ? prompts[q.fieldKey] ?? q.text : q.text;
    const answer = (questions[q.fieldKey] ?? prompt).trim();
    if (!answer) continue;
    const line = prefix(q.category) + answer;
    if (seen.has(line)) continue;
    seen.add(line);
    sections[q.priority === 1 ? 5 : 6]!.lines.push(line);
  }
  for (const section of sections) {
    if (section.questions) section.lines = section.lines.map((line, i) => (i + 1) + ". " + line);
  }
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const stamp = ["Draft for review", date, result.meta?.isSampleData && "Sample data", partial && "Selected sources only"].filter(Boolean).join("   ·   ");
  return { title: title.trim() || "Project brief", stamp, sections: sections.filter(s => s.lines.length) };
}
