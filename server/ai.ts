import type { AiOutput, Framework, MaskedSource, ValidatedAiPoint } from "./types.ts";

export type AgentCallMeta = {
  provider: "fake-sample" | "foundry";
  isSampleData: boolean;
  estimatedTokens: number;
};

export type AgentCallResult = {
  rawOutput: AiOutput;
  meta: AgentCallMeta;
};

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function matchSnippet(text: string, regex: RegExp): string | null {
  const m = regex.exec(text);
  return m?.[0] ? m[0].trim() : null;
}

/**
 * STAGE 3 FAKE AI PROVIDER.
 * Every model call stays isolated inside server/ai.ts so Stage 4 can swap in
 * Microsoft Foundry (briefready-analyst) without modifying routes or engine code.
 *
 * The fake provider extracts ONLY exact whole-word substrings present in the
 * server-masked source text (never inventing requirements, dates, or budgets).
 */
export async function runAnalysisAgent(params: {
  maskedSources: MaskedSource[];
  frameworks: Framework[];
  requestedCategories?: string[];
}): Promise<AgentCallResult> {
  const { maskedSources, frameworks, requestedCategories } = params;
  const combined = maskedSources.map((s) => s.text).join("\n");
  const available = new Set(frameworks.map((f) => f.category));

  const categories =
    requestedCategories && requestedCategories.length > 0
      ? requestedCategories.filter((c) => available.has(c))
      : frameworks.slice(0, 1).map((f) => f.category);

  const points: ValidatedAiPoint[] = [];

  if (categories.includes("technology")) {
    const goal = matchSnippet(
      combined,
      /\b(?:bakery system|brochure website|portfolio site|website|web app|mobile app|booking system)\b/i,
    );
    if (goal) {
      points.push({ category: "technology", field: "goal", status: "confirmed", quote: goal });
    }

    const users = matchSnippet(combined, /\b(?:users|customers|visitors|team|students)\b/i);
    if (users) {
      points.push({ category: "technology", field: "users", status: "unclear", quote: users });
    }

    const pages = matchSnippet(combined, /\b(?:menu|static page|dashboard|homepage|landing page)\b/i);
    if (pages) {
      points.push({ category: "technology", field: "pages", status: "unclear", quote: pages });
    }

    // Confirmed + unclear example for the bakery request (preserves confirmed info)
    const seeMenu = matchSnippet(combined, /\bsee menu\b/i);
    if (seeMenu) {
      points.push({ category: "technology", field: "features", status: "confirmed", quote: seeMenu });
    }
    const orderFrom = matchSnippet(combined, /\border from it\b/i);
    if (orderFrom) {
      points.push({ category: "technology", field: "features", status: "confirmed", quote: orderFrom });
    }
    const deliveryTracking = matchSnippet(combined, /\bdelie?very tracking\b/i);
    if (deliveryTracking) {
      points.push({
        category: "technology",
        field: "features",
        status: "unclear",
        quote: deliveryTracking,
      });
    }
    const showcase = matchSnippet(combined, /\bshowcase our bakery portfolio\b/i);
    if (showcase) {
      points.push({ category: "technology", field: "features", status: "confirmed", quote: showcase });
    }

    const deadline = matchSnippet(
      combined,
      /\b(?:within \d+ (?:days?|weeks?|months?)|by \d{4}-\d{2}-\d{2}|by \d{1,2}\/\d{1,2}\/\d{4}|next month|asap|soon|quickly)\b/i,
    );
    if (deadline) {
      const isVague = /^(asap|soon|quickly|next month)$/i.test(deadline);
      points.push({
        category: "technology",
        field: "deadline",
        status: isVague ? "unclear" : "confirmed",
        quote: deadline,
      });
    }

    const budget = matchSnippet(combined, /\bbudget\s+\d[\d,.-]*|\blow budget\b/i);
    if (budget) {
      const isVague = /low budget/i.test(budget);
      points.push({
        category: "technology",
        field: "budget",
        status: isVague ? "unclear" : "confirmed",
        quote: budget,
      });
    }

    const style = matchSnippet(combined, /\b(?:simple|modern|clean|minimal|warm colours)\b/i);
    if (style) {
      points.push({ category: "technology", field: "style", status: "unclear", quote: style });
    }
  }

  return {
    rawOutput: { categories, points },
    meta: {
      provider: "fake-sample",
      isSampleData: true,
      estimatedTokens: estimateTokens(combined),
    },
  };
}
