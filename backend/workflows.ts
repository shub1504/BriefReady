import type { AnalysisResult, Framework, MaskedSource } from "./types.ts";

export type Plan = {
  framework: Framework;
  sources: MaskedSource[];
  via: "selected" | "detected" | "agent";
};

export function detect(text: string, frameworks: Framework[]) {
  return frameworks.filter(({ category, label, detection }) => {
    const heading = text.trim().replace(/^category:\s*|:$/gi, "").toLowerCase();
    if (heading === category || heading === label?.toLowerCase()) return true;
    if (!detection) return false;
    const candidate = detection.ignore ? text.replace(new RegExp(detection.ignore, "gi"), " ") : text;
    for (const match of candidate.matchAll(new RegExp(detection.pattern, "gi"))) {
      const before = candidate.slice(Math.max(0, match.index - 45), match.index);
      if (!/\b(?:no|without|not|don't need|do not need|not requesting|exclude)\s+(?:a |an |any )?$/i.test(before)) return true;
    }
    return false;
  }).map(f => f.category);
}

function segments(text: string, frameworks: Framework[]) {
  return text.split(/(?<=[.!?;])\s+|\n+/).filter(t => t.trim()).flatMap(sentence => {
    const categories = detect(sentence, frameworks);
    if (categories.length > 1) {
      // "A logo within 2 weeks and a website within 5 weeks" has separate
      // constraints. A single trailing constraint on a list stays shared.
      const clauses = sentence.split(/,\s+|\s+(?:and|but|while)\s+/i);
      const constraint = /\b(?:within|budget|deadline|by \d|due)\b/i;
      if (clauses.slice(0,-1).some(c => constraint.test(c))) {
        return clauses.map(text => ({ text, categories: detect(text, frameworks) }));
      }
    }
    return [{text: sentence, categories}];
  });
}

function fileGroup(id: string) {
  // Uploaded pages and slides use the same document UUID and a numeric suffix.
  return id.replace(/^([a-f0-9-]{36})-\d+$/i, "$1");
}

function countMatches(text: string, framework: Framework): { count: number; actionable: boolean } {
  const { detection } = framework;
  if (!detection) return { count: 0, actionable: false };
  const candidate = detection.ignore ? text.replace(new RegExp(detection.ignore, "gi"), " ") : text;
  let count = 0;
  let actionable = false;
  const actionBefore =
    /\b(?:need|needs|want|wants|build|develop|design|create|make|write|edit|produce|launch|promote|run|shoot|film|redesign|rebrand|hire|looking for|request(?:ing)?)(?:\s+(?:a|an|the|our|my|new|short|modern|custom|professional|simple|some|\d+|one|two|three|four|five|and|with|also)){0,4}\s+$/i;

  for (const match of candidate.matchAll(new RegExp(detection.pattern, "gi"))) {
    const before = candidate.slice(Math.max(0, match.index - 45), match.index);
    if (/\b(?:no|without|not|don't need|do not need|not requesting|exclude)\s+(?:a |an |any )?$/i.test(before)) {
      continue;
    }
    count += 1;
    const wideBefore = candidate.slice(Math.max(0, match.index - 65), match.index);
    if (actionBefore.test(wideBefore)) {
      actionable = true;
    }
  }
  return { count, actionable };
}

function pruneIncidentalCategories(
  passages: { text: string; categories: string[] }[],
  detected: Set<string>,
  frameworks: Framework[],
): Set<string> {
  if (detected.size <= 1) return detected;
  const fullText = passages.map((p) => p.text).join("\n");
  const stats = new Map<string, { count: number; actionable: boolean; hasConstraint: boolean }>();

  for (const fw of frameworks) {
    if (!detected.has(fw.category)) continue;
    const { count, actionable } = countMatches(fullText, fw);
    const hasConstraint = passages.some(
      (p) =>
        p.categories.includes(fw.category) &&
        p.categories.length === 1 &&
        /\b(?:within|budget|deadline|by \d|due|₹|\$|€|£)\b/i.test(p.text),
    );
    stats.set(fw.category, { count, actionable, hasConstraint });
  }

  const maxCount = Math.max(0, ...[...stats.values()].map((s) => s.count));
  if (maxCount < 4) return detected;

  const kept = new Set<string>();
  for (const [cat, stat] of stats.entries()) {
    // Drop a lone passive mention when another category clearly dominates the brief
    // (e.g. a 15-signal video editing brief mentioning an existing logo or flyer once).
    const isIncidental =
      stat.count === 1 &&
      maxCount >= stat.count * 4 &&
      !stat.actionable &&
      !stat.hasConstraint;
    if (!isIncidental) kept.add(cat);
  }
  return kept.size ? kept : detected;
}

export function planWorkflows(sources: MaskedSource[], frameworks: Framework[], selected?: string[], fallback?: string[]): Plan[] {
  const passages = sources.flatMap(source =>
    segments(source.text, frameworks).map(p => ({ ...p, source, group: fileGroup(source.id) }))
  );
  const rawDetected = new Set(passages.flatMap(p => p.categories));
  const detected = selected?.length ? rawDetected : pruneIncidentalCategories(passages, rawDetected, frameworks);
  const wanted = new Set(selected?.length ? selected : detected.size ? detected : fallback);
  const via = selected?.length ? "selected" : detected.size ? "detected" : "agent";
  const perFile = new Map<string, Set<string>>();
  for (const p of passages) {
    const tags = perFile.get(p.group) ?? new Set<string>();
    for (const c of p.categories) if (wanted.has(c)) tags.add(c);
    perFile.set(p.group,tags);
  }

  return frameworks.filter(f => wanted.has(f.category)).map(fw => {
    const scoped: MaskedSource[] = [];
    if (wanted.size === 1) scoped.push(...sources);
    else {
      // Untagged follow-up sentences inherit their workstream. An independent,
      // untagged document or explicit project-wide constraint is shared.
      const previous = new Map<string, string[]>();
      for (const p of passages) {
        const tagged = p.categories.filter(c => wanted.has(c));
        if (tagged.length) previous.set(p.group, tagged);
        const scope = /\b(?:all deliverables|whole project|both projects|overall budget|everything)\b/i.test(p.text)
          ? [] : previous.get(p.group) ?? [...perFile.get(p.group)!];
        if (!scope.length || scope.includes(fw.category)) {
          const last = scoped.at(-1);
          // Keep a document passage together instead of spending one model
          // source slot for every matching sentence.
          if (last?.id === p.source.id) last.text += "\n" + p.text;
          else scoped.push({ ...p.source, text: p.text });
        }
      }
    }
    const text = scoped.map(s => s.text).join("\n");
    const fields = fw.fields.filter(({condition}) => !condition ||
      (new RegExp(condition.pattern, "i").test(text) &&
        !(condition.exclude && new RegExp(condition.exclude, "i").test(text))));
    const security = fw.security && new RegExp(fw.security.pattern,"i").test(text) ? fw.security : undefined;
    return { framework: { ...fw, fields, security }, sources: scoped, via };
  });
}

export function workflowReport(plans: Plan[], result: AnalysisResult) {
  return plans.map(({framework, via}) => {
    const { category, label, workflow = [] } = framework;
    const questions = result.questions.filter(q => q.category === category);
    const stages = workflow.flatMap(({stage,goal}) => {
      const fields = result.brief.filter(item => item.category === category && item.stage === stage);
      if (!fields.length) return [];
      return [{
        stage, goal,
        fields: fields.map(f => f.fieldKey),
        confirmed: fields.filter(f => f.status === "confirmed").length,
        blockers: fields.filter(f => f.priority === 1 && f.status !== "confirmed").length,
      }];
    });
    return { category, label: label ?? category, via, stages,
      blockers: questions.filter(q => q.priority === 1).length,
      next: questions[0]?.fieldKey ?? null };
  });
}
