import { Router, type Response } from "express";
import { FixedWindowLimiter, getClientIp, getRateLimits } from "../rateLimit.ts";
import { StoreError, type BriefStore } from "../store.ts";
import type { FormAnswer } from "../types.ts";

function handleError(res: Response, err: unknown, fallback: string) {
  if (err instanceof StoreError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  res.status(500).json({ error: fallback, code: "INTERNAL_ERROR" });
}

function isFormExpired(expiresAt?: string | null): boolean {
  if (!expiresAt) return false;
  const ts = Date.parse(expiresAt);
  return Number.isFinite(ts) && ts <= Date.now();
}

export function createPublicFormsRouter(store: BriefStore) {
  const router = Router();
  const submitLimiter = new FixedWindowLimiter();

  router.get("/public/forms/:token", async (req, res) => {
    try {
      const token = String(req.params.token || "").trim();
      if (!token) {
        res.status(404).json({ error: "Form not found.", code: "FORM_NOT_FOUND" });
        return;
      }

      const found = await store.getPublicForm(token);
      if (!found) {
        res.status(404).json({ error: "Form link not found or expired.", code: "FORM_NOT_FOUND" });
        return;
      }

      res.setHeader("Cache-Control", "no-store");
      if (isFormExpired(found.form.expiresAt)) {
        res.status(410).json({
          error: "This form link has expired. Please ask the project owner for a new link.",
          code: "FORM_EXPIRED",
        });
        return;
      }
      if (!found.form.isActive) {
        res.status(410).json({
          error: "This form is no longer accepting responses.",
          code: "FORM_CLOSED",
        });
        return;
      }

      res.json({
        form: {
          id: found.form.id,
          title: found.form.title,
          intro: found.form.intro,
          questions: found.form.questions,
          isActive: found.form.isActive,
        },
        projectTitle: found.projectTitle,
        clientName: found.clientName,
      });
    } catch (err) {
      handleError(res, err, "Could not load form.");
    }
  });

  router.post("/public/forms/:token/submit", async (req, res) => {
    try {
      const limits = getRateLimits();
      const rate = submitLimiter.check(
        `form-submit:${getClientIp(req)}`,
        limits.formSubmitPerMin,
        60_000,
      );
      if (!rate.allowed) {
        res.setHeader("Retry-After", String(rate.retryAfterSeconds));
        res.status(429).json({
          error: `Too many form submissions from this connection (${limits.formSubmitPerMin}/min). Please wait ${rate.retryAfterSeconds}s and try again.`,
          code: "RATE_LIMITED",
        });
        return;
      }

      const token = String(req.params.token || "").trim();
      const found = await store.getPublicForm(token);
      if (!found) {
        res.status(404).json({ error: "Form not found.", code: "FORM_NOT_FOUND" });
        return;
      }
      if (isFormExpired(found.form.expiresAt)) {
        res.status(410).json({
          error: "This form link has expired. Please ask the project owner for a new link.",
          code: "FORM_EXPIRED",
        });
        return;
      }
      if (!found.form.isActive) {
        res.status(410).json({
          error: "This form is currently closed to new responses.",
          code: "FORM_CLOSED",
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const clientName =
        typeof body.clientName === "string" ? body.clientName.trim().slice(0, 120) : "";
      const clientNote =
        typeof body.clientNote === "string" ? body.clientNote.trim().slice(0, 2000) : "";

      const rawAnswers = body.answers;
      const answerById = new Map<string, string>();
      if (Array.isArray(rawAnswers)) {
        for (const item of rawAnswers) {
          if (
            typeof item === "object" &&
            item !== null &&
            typeof (item as Record<string, unknown>).questionId === "string" &&
            typeof (item as Record<string, unknown>).answer === "string"
          ) {
            answerById.set(
              (item as { questionId: string }).questionId,
              (item as { answer: string }).answer.trim().slice(0, 2000),
            );
          }
        }
      } else if (typeof rawAnswers === "object" && rawAnswers !== null) {
        for (const [k, v] of Object.entries(rawAnswers)) {
          if (typeof v === "string") {
            answerById.set(k, v.trim().slice(0, 2000));
          }
        }
      }

      const answers: FormAnswer[] = [];
      for (const q of found.form.questions) {
        const value = answerById.get(q.id) ?? "";
        if (q.required && !value) {
          res.status(400).json({
            error: `Please answer the required question: "${q.label}"`,
            code: "MISSING_REQUIRED_ANSWER",
          });
          return;
        }
        answers.push({
          questionId: q.id,
          fieldKey: q.fieldKey,
          label: q.label,
          prompt: q.prompt,
          answer: value,
        });
      }

      if (answers.every((a) => !a.answer) && !clientNote) {
        res.status(400).json({
          error: "Please fill in at least one answer before submitting.",
          code: "EMPTY_SUBMISSION",
        });
        return;
      }

      const result = await store.submitPublicForm({
        shareToken: token,
        clientName,
        clientNote,
        answers,
      });

      res.status(201).json({
        ok: true,
        submissionId: result.submission.id,
        appliedCount: result.appliedFields.length,
        submittedAt: result.submission.submittedAt,
      });
    } catch (err) {
      handleError(res, err, "Could not submit form answers.");
    }
  });

  return router;
}
