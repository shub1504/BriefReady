import { Router } from "express";
import { AiError } from "../../agent/ai.ts";
import { optionalAuthUser } from "../auth.ts";
import { analyzeBatches } from "../batches.ts";
import { analyzeSources } from "../engine.ts";
import {
  FixedWindowLimiter,
  getClientIp,
  getRateLimits,
  secondsUntilNextUtcDay,
  utcDayKey,
} from "../rateLimit.ts";
import { workflowReport } from "../workflows.ts";
import { projectTitle } from "../../shared/titles.ts";
import { maskSources } from "../privacy.ts";
import type { Framework, SourceInput } from "../types.ts";

export const MAX_SOURCE_CHARS = 10_000;
export const MAX_SOURCES_COUNT = 20;

export function createAnalyzeRouter(frameworks: Framework[]) {
  const router = Router();
  const validCategories = new Set(frameworks.map((f) => f.category));
  const minuteLimiter = new FixedWindowLimiter();
  const dayLimiter = new FixedWindowLimiter();
  const globalDailyLimiter = new FixedWindowLimiter();

  // Quick mode stays intentionally open without sign-in; protected by per-IP limits
  // (higher limits for server-verified signed-in users) and a global daily AI cap.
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

      // Apply abuse limits AFTER input validation so empty/400/413 typos don't spend quota.
      const limits = getRateLimits();
      const user = await optionalAuthUser(req);
      const actorKey = user ? `user:${user.id}` : `ip:${getClientIp(req)}`;
      const perMin = user ? limits.analyzeAuthPerMin : limits.analyzeAnonPerMin;
      const perDay = user ? limits.analyzeAuthPerDay : limits.analyzeAnonPerDay;

      const minCheck = minuteLimiter.check(actorKey, perMin, 60_000);
      if (!minCheck.allowed) {
        res.setHeader("Retry-After", String(minCheck.retryAfterSeconds));
        res.status(429).json({
          error: user
            ? `You've reached the analysis limit (${perMin}/min). Please wait ${minCheck.retryAfterSeconds}s and try again.`
            : `Quick mode limit reached (${perMin} analyses/min). Please wait ${minCheck.retryAfterSeconds}s, or sign in for higher limits.`,
          code: "RATE_LIMITED",
        });
        return;
      }

      const dayMs = secondsUntilNextUtcDay() * 1000;
      const actorDayCheck = dayLimiter.check(`${utcDayKey()}:${actorKey}`, perDay, dayMs);
      if (!actorDayCheck.allowed) {
        res.setHeader("Retry-After", String(actorDayCheck.retryAfterSeconds));
        res.status(429).json({
          error: user
            ? `You've reached your daily analysis limit (${perDay}/day). Please try again tomorrow.`
            : `Daily Quick mode limit reached (${perDay}/day). Please try again tomorrow, or sign in for higher limits.`,
          code: "RATE_LIMITED",
        });
        return;
      }

      const globalCheck = globalDailyLimiter.check(
        `global:${utcDayKey()}`,
        limits.aiDailyCap,
        dayMs,
      );
      if (!globalCheck.allowed) {
        res.setHeader("Retry-After", String(globalCheck.retryAfterSeconds));
        res.status(429).json({
          error:
            "BriefReady has reached its daily AI analysis cap for today to protect service availability. Please try again tomorrow.",
          code: "DAILY_CAP_REACHED",
        });
        return;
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
