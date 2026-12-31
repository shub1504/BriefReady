import { Router } from "express";
import { AiError } from "../../agent/ai.ts";
import { analyzeBatches } from "../batches.ts";
import { analyzeSources } from "../engine.ts";
import { workflowReport } from "../workflows.ts";
import { projectTitle } from "../../shared/titles.ts";
import { maskSources } from "../privacy.ts";
import type { Framework, SourceInput } from "../types.ts";

export const MAX_SOURCE_CHARS = 10_000;
export const MAX_SOURCES_COUNT = 20;

export function createAnalyzeRouter(frameworks: Framework[]) {
  const router = Router();
  const validCategories = new Set(frameworks.map((f) => f.category));

  // NOTE: Stage 6 adds session auth + X-CSRF-Token verification middleware before this route.
  router.post("/analyze", async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || !Array.isArray(body.sources) || body.sources.length === 0) {
        res.status(400).json({
          error: "Please provide at least one request source to analyze.",
          code: "INVALID_INPUT",
        });
        return;
      }

      const maxCount = body.documents === true ? 300 : MAX_SOURCES_COUNT;
      const maxChars = body.documents === true ? 100_000 : MAX_SOURCE_CHARS;
      if (body.sources.length > maxCount) {
        res.status(400).json({
          error: `Too many sources (maximum ${maxCount}).`,
          code: "LIMIT_EXCEEDED",
        });
        return;
      }

      const sources: SourceInput[] = [];
      let totalChars = 0;

      for (const item of body.sources) {
        if (
          typeof item !== "object" ||
          item === null ||
          typeof (item as Record<string, unknown>).id !== "string" ||
          typeof (item as Record<string, unknown>).name !== "string" ||
          typeof (item as Record<string, unknown>).text !== "string"
        ) {
          res.status(400).json({
            error: "Each source must include string id, name, and text fields.",
            code: "INVALID_INPUT",
          });
          return;
        }
        const text = (item as { text: string }).text;
        totalChars += text.length;
        sources.push({
          id: (item as { id: string }).id.slice(0, 64),
          name: (item as { name: string }).name.slice(0, 350),
          text,
        });
      }

      if (new Set(sources.map(s => s.id)).size !== sources.length) {
        res.status(400).json({ error: "Duplicate source IDs." });
        return;
      }
      if (totalChars === 0 || sources.every((s) => s.text.trim().length === 0)) {
        res.status(400).json({
          error: "Please paste a client request before clicking Analyze.",
          code: "EMPTY_INPUT",
        });
        return;
      }

      if (totalChars > maxChars) {
        res.status(413).json({
          error: `Request text is too long (${totalChars} characters). Maximum allowed is ${maxChars} characters so we never silently cut off your text.`,
          code: "INPUT_TOO_LARGE",
        });
        return;
      }

      let requestedCategories: string[] | undefined;
      if (body.categories !== undefined) {
        if (!Array.isArray(body.categories)) {
          res.status(400).json({
            error: "categories must be an array of category ids.",
            code: "INVALID_CATEGORIES",
          });
          return;
        }
        if (body.categories.length > 0) {
          const filtered = body.categories.filter(
            (c): c is string => typeof c === "string" && validCategories.has(c),
          );
          if (filtered.length === 0) {
            res.status(400).json({
              error: "None of the selected categories are recognized.",
              code: "INVALID_CATEGORIES",
            });
            return;
          }
          requestedCategories = filtered;
        }
      }

      // Server-side re-masking ALWAYS runs before calling the AI agent (never trusts client masking).
      const { maskedSources } = maskSources(sources);

      const agentResult = await analyzeBatches(maskedSources, frameworks, requestedCategories);

      // analyzeSources masks again deterministically and verifies every quote strictly against the masked text.
      const analysis = analyzeSources({
        sources,
        aiOutput: agentResult.rawOutput,
        frameworks: agentResult.plans.map(plan => plan.framework),
        selectedCategories: agentResult.rawOutput.categories,
        preRejectedPoints: agentResult.rejectedPoints,
      });

      res.setHeader("Cache-Control", "no-store");
      res.json({
        ...analysis,
        projectTitle: projectTitle({ ...analysis, sources: maskedSources }, agentResult.titles),
        workflows: workflowReport(agentResult.plans, analysis),
        meta: agentResult.meta,
      });
    } catch (err) {
      if (err instanceof AiError) {
        res.status(err.status).json({
          error: err.message,
          code: err.code,
        });
        return;
      }
      // Never log source/reply/file contents.
      res.status(500).json({
        error: "Something went wrong while analyzing your request. Please try again.",
        code: "INTERNAL_ERROR",
      });
    }
  });

  return router;
}
