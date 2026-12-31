import { AiError, getAiMode, runAnalysisAgent, type AgentCallResult } from "../agent/ai.ts";
import { planWorkflows } from "./workflows.ts";
import { groundedTitle } from "../shared/titles.ts";
import { normalise, quoteExists, validateAiOutput } from "./engine.ts";
import type { Framework, MaskedSource } from "./types.ts";

// Split after masking, keeping original source IDs for evidence lookup.
export function batches(sources: MaskedSource[], singleSource: boolean) {
  const groups: MaskedSource[][] = [];
  let group: MaskedSource[] = [];
  let left = 10000;
  for (const source of sources) {
    let rest = source.text;
    while (rest) {
      if (group.length && (singleSource || left < 1000 || group.length >= 20 || (rest.length > left && rest.length <= 10000))) {
        groups.push(group);
        group = [];
        left = 10000;
      }
      let end = Math.min(rest.length, left);
      if (end < rest.length) {
        const boundary = Math.max(rest.lastIndexOf("\n", end), rest.lastIndexOf(" ", end));
        if (boundary > end / 2) end = boundary;
      }
      group.push({ ...source, text: rest.slice(0, end) });
      left -= end;
      rest = rest.slice(end);
    }
  }
  if (group.length) groups.push(group);
  return groups;
}

export async function analyzeBatches(sources: MaskedSource[], frameworks: Framework[], selected?: string[]) {
  const provider = getAiMode();
  const sample = provider === "fake-sample";
  let plans = planWorkflows(sources, frameworks, selected);
  const aggregate: AgentCallResult = {
    rawOutput: { categories: [], points: [] },
    rejectedPoints: [],
    meta: { provider, isSampleData: sample, estimatedTokens: 0 },
  };
  // In live mode retain semantic discovery for requests outside local vocabulary.
  // Discovery points are never treated as evidence for the extraction pass.
  if (!sample && !plans.length && !selected?.length) {
    const found = new Set<string>();
    for (const maskedSources of batches(sources, false)) {
      const discovery = await runAnalysisAgent({ maskedSources, frameworks });
      aggregate.meta.estimatedTokens += discovery.meta.estimatedTokens;
      discovery.rawOutput.categories.forEach(c => found.add(c));
    }
    plans = planWorkflows(sources, frameworks, undefined, [...found]);
  }
  const seen = new Set<string>();
  const titles = new Map<string, string>();
  for (const plan of plans) {
    const { framework } = plan;
    const category = framework.category;
    aggregate.rawOutput.categories.push(category);
    for (const maskedSources of batches(plan.sources, sample)) {
      if (!maskedSources.some(s => s.text.trim())) continue;
      const result = await runAnalysisAgent({ maskedSources, frameworks: [framework], requestedCategories: [category] });
      const valid = validateAiOutput(result.rawOutput, [framework]);
      if (!valid.ok) throw new AiError("Unexpected analysis format. Please try again.", 502, "AI_INVALID_OUTPUT");
      aggregate.meta.estimatedTokens += result.meta.estimatedTokens;
      aggregate.rejectedPoints.push(...result.rejectedPoints, ...valid.rejectedPoints);
      const candidate = groundedTitle(valid.data.projectTitle, maskedSources);
      for (const point of valid.data.points) {
        const key = JSON.stringify([category, point.field, point.status, normalise(point.quote)]);
        if (seen.has(key)) continue;
        const source = maskedSources.find(s => quoteExists(s.text, point.quote));
        if (!source) {
          aggregate.rejectedPoints.push({ ...point, fieldKey: category + ":" + point.field, reason: "not_found_in_source" });
          continue;
        }
        seen.add(key);
        aggregate.rawOutput.points.push({ ...point, sourceId: source.id });
        if (candidate && point.status === "confirmed" && !titles.has(category)) {
          titles.set(category, candidate);
        }
      }
    }
  }
  return { ...aggregate, plans, titles };
}
