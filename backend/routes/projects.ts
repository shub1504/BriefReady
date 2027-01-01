import crypto from "node:crypto";
import { Router, type Response } from "express";
import { AiError } from "../../agent/ai.ts";
import { requireAuth, type AuthenticatedRequest } from "../auth.ts";
import { applyClientUpdateToProject, buildInitialFormQuestions } from "../formUpdate.ts";
import { maskSources } from "../privacy.ts";
import { ensureUniqueProjectTitle, formTitle, projectTitle } from "../../shared/titles.ts";
import { StoreError, type BriefStore } from "../store.ts";
import type {
  BriefItem,
  ChecklistItem,
  FormQuestion,
  FormQuestionType,
  Framework,
  ProjectForm,
  ProjectRecord,
  QuestionItem,
  RejectedQuote,
  SourceInput,
  WorkflowReport,
} from "../types.ts";

const VALID_QUESTION_TYPES = new Set<FormQuestionType>([
  "short_text",
  "long_text",
  "date",
  "choice",
]);

function handleRouteError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof StoreError || err instanceof AiError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  res.status(500).json({ error: fallbackMessage, code: "INTERNAL_ERROR" });
}

function sanitizeQuestions(raw: unknown): FormQuestion[] | null {
  if (!Array.isArray(raw)) return null;
  const out: FormQuestion[] = [];
  for (const entry of raw.slice(0, 60)) {
    if (typeof entry !== "object" || entry === null) return null;
    const item = entry as Record<string, unknown>;
    const prompt = typeof item.prompt === "string" ? item.prompt.trim().slice(0, 600) : "";
    if (!prompt) continue;
    const type: FormQuestionType =
      typeof item.type === "string" && VALID_QUESTION_TYPES.has(item.type as FormQuestionType)
        ? (item.type as FormQuestionType)
        : "short_text";
    const options =
      type === "choice" && Array.isArray(item.options)
        ? item.options
            .filter((o): o is string => typeof o === "string" && o.trim().length > 0)
            .map((o) => o.trim().slice(0, 120))
            .slice(0, 20)
        : undefined;

    out.push({
      id: typeof item.id === "string" && item.id.trim() ? item.id.trim().slice(0, 64) : crypto.randomUUID(),
      fieldKey:
        typeof item.fieldKey === "string" && item.fieldKey.trim()
          ? item.fieldKey.trim().slice(0, 120)
          : null,
      category:
        typeof item.category === "string" && item.category.trim()
          ? item.category.trim().slice(0, 60)
          : null,
      field:
        typeof item.field === "string" && item.field.trim()
          ? item.field.trim().slice(0, 60)
          : null,
      label:
        typeof item.label === "string" && item.label.trim()
          ? item.label.trim().slice(0, 120)
          : prompt.slice(0, 80),
      prompt,
      type,
      options,
      required: Boolean(item.required),
      placeholder:
        typeof item.placeholder === "string" ? item.placeholder.trim().slice(0, 160) : undefined,
      priority: item.priority === 1 || item.priority === 2 || item.priority === 3 ? item.priority : undefined,
    });
  }
  return out;
}

export function createProjectsRouter(store: BriefStore, frameworks: Framework[]) {
  const router = Router();
  router.use("/projects", requireAuth);

  router.get("/projects", async (req: AuthenticatedRequest, res) => {
    try {
      const projects = await store.listProjects(req.authUser!.id, req.accessToken!);
      res.setHeader("Cache-Control", "no-store");
      res.json({ projects });
    } catch (err) {
      handleRouteError(res, err, "Could not load projects.");
    }
  });

  router.post("/projects", async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const clientName =
        typeof body.clientName === "string" ? body.clientName.trim().slice(0, 100) : "";

      const categories = Array.isArray(body.categories)
        ? body.categories.filter((c): c is string => typeof c === "string")
        : [];
      const rawSources = Array.isArray(body.sources)
        ? (body.sources as SourceInput[]).filter(
            (s) => s && typeof s.id === "string" && typeof s.name === "string" && typeof s.text === "string",
          )
        : [];

      // Always mask sources server-side before saving
      const { maskedSources } = maskSources(rawSources);
      const brief = Array.isArray(body.brief) ? (body.brief as BriefItem[]) : [];
      const existingProjects = await store.listProjects(req.authUser!.id, req.accessToken!);
      const rawTitle =
        typeof body.title === "string" && body.title.trim()
          ? body.title.trim().slice(0, 120)
          : projectTitle({ categories, brief, sources: maskedSources });
      const title = ensureUniqueProjectTitle(
        rawTitle,
        existingProjects.map((p) => p.title),
        clientName,
      );

      const now = new Date().toISOString();
      const project: ProjectRecord = {
        id: crypto.randomUUID(),
        userId: req.authUser!.id,
        title,
        clientName,
        categories,
        sources: maskedSources,
        brief,
        briefEdits:
          typeof body.briefEdits === "object" && body.briefEdits !== null
            ? (body.briefEdits as Record<string, string>)
            : {},
        checklist: Array.isArray(body.checklist) ? (body.checklist as ChecklistItem[]) : [],
        checkedItems:
          typeof body.checkedItems === "object" && body.checkedItems !== null
            ? (body.checkedItems as Record<string, boolean>)
            : {},
        questions: Array.isArray(body.questions) ? (body.questions as QuestionItem[]) : [],
        questionEdits:
          typeof body.questionEdits === "object" && body.questionEdits !== null
            ? (body.questionEdits as Record<string, string>)
            : {},
        workflows: Array.isArray(body.workflows) ? (body.workflows as WorkflowReport[]) : [],
        rejectedQuotes: Array.isArray(body.rejectedQuotes)
          ? (body.rejectedQuotes as RejectedQuote[])
          : [],
        warnings: Array.isArray(body.warnings)
          ? body.warnings.filter((w): w is string => typeof w === "string")
          : [],
        updatedFields: [],
        updateHistory: [
          {
            id: crypto.randomUUID(),
            type: "created",
            summary: "Project saved from analyzed client request.",
            updatedFields: [],
            createdAt: now,
          },
        ],
        meta:
          typeof body.meta === "object" && body.meta !== null
            ? (body.meta as ProjectRecord["meta"])
            : undefined,
        partial: Boolean(body.partial),
        createdAt: now,
        updatedAt: now,
      };

      const saved = await store.createProject(req.authUser!.id, project, req.accessToken!);
      res.status(201).json({ project: saved });
    } catch (err) {
      handleRouteError(res, err, "Could not save project.");
    }
  });

  router.get("/projects/:id", async (req: AuthenticatedRequest, res) => {
    try {
      const detail = await store.getProject(
        req.authUser!.id,
        String(req.params.id),
        req.accessToken!,
      );
      if (!detail) {
        res.status(404).json({ error: "Project not found.", code: "NOT_FOUND" });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      res.json(detail);
    } catch (err) {
      handleRouteError(res, err, "Could not load project details.");
    }
  });

  router.patch("/projects/:id", async (req: AuthenticatedRequest, res) => {
    try {
      const detail = await store.getProject(
        req.authUser!.id,
        String(req.params.id),
        req.accessToken!,
      );
      if (!detail) {
        res.status(404).json({ error: "Project not found.", code: "NOT_FOUND" });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const updated: ProjectRecord = {
        ...detail.project,
        title:
          typeof body.title === "string" && body.title.trim()
            ? body.title.trim().slice(0, 120)
            : detail.project.title,
        clientName:
          typeof body.clientName === "string"
            ? body.clientName.trim().slice(0, 100)
            : detail.project.clientName,
        briefEdits:
          typeof body.briefEdits === "object" && body.briefEdits !== null
            ? (body.briefEdits as Record<string, string>)
            : detail.project.briefEdits,
        checkedItems:
          typeof body.checkedItems === "object" && body.checkedItems !== null
            ? (body.checkedItems as Record<string, boolean>)
            : detail.project.checkedItems,
        questionEdits:
          typeof body.questionEdits === "object" && body.questionEdits !== null
            ? (body.questionEdits as Record<string, string>)
            : detail.project.questionEdits,
        updatedFields: body.clearUpdatedFields === true ? [] : detail.project.updatedFields,
        updatedAt: new Date().toISOString(),
      };

      const saved = await store.saveProject(req.authUser!.id, updated, req.accessToken!);
      res.json({ project: saved });
    } catch (err) {
      handleRouteError(res, err, "Could not update project.");
    }
  });

  router.delete("/projects/:id", async (req: AuthenticatedRequest, res) => {
    try {
      const deleted = await store.deleteProject(
        req.authUser!.id,
        String(req.params.id),
        req.accessToken!,
      );
      if (!deleted) {
        res.status(404).json({ error: "Project not found.", code: "NOT_FOUND" });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err, "Could not delete project.");
    }
  });

  router.post("/projects/:id/update-info", async (req: AuthenticatedRequest, res) => {
    try {
      const detail = await store.getProject(
        req.authUser!.id,
        String(req.params.id),
        req.accessToken!,
      );
      if (!detail) {
        res.status(404).json({ error: "Project not found.", code: "NOT_FOUND" });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const newSources: SourceInput[] = [];

      if (typeof body.text === "string" && body.text.trim()) {
        newSources.push({
          id: `update-${Date.now()}`,
          name:
            typeof body.name === "string" && body.name.trim()
              ? body.name.trim().slice(0, 120)
              : `Client update (${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" })})`,
          text: body.text.trim(),
        });
      }

      if (Array.isArray(body.sources)) {
        for (const item of body.sources) {
          if (
            typeof item === "object" &&
            item !== null &&
            typeof (item as Record<string, unknown>).id === "string" &&
            typeof (item as Record<string, unknown>).name === "string" &&
            typeof (item as Record<string, unknown>).text === "string" &&
            (item as { text: string }).text.trim()
          ) {
            newSources.push({
              id: (item as { id: string }).id.slice(0, 64),
              name: (item as { name: string }).name.slice(0, 350),
              text: (item as { text: string }).text,
            });
          }
        }
      }

      if (newSources.length === 0) {
        res.status(400).json({
          error: "Provide new client text or files to update this project brief.",
          code: "EMPTY_INPUT",
        });
        return;
      }

      const totalChars = newSources.reduce((acc, s) => acc + s.text.length, 0);
      if (totalChars > 100_000) {
        res.status(413).json({
          error: "Update text exceeds 100,000 characters.",
          code: "INPUT_TOO_LARGE",
        });
        return;
      }

      const { updatedProject, newlyUpdatedFields } = await applyClientUpdateToProject({
        project: detail.project,
        newSources,
        frameworks,
      });

      const saved = await store.saveProject(req.authUser!.id, updatedProject, req.accessToken!);
      res.json({ project: saved, newlyUpdatedFields });
    } catch (err) {
      handleRouteError(res, err, "Could not update project with new client information.");
    }
  });

  router.post("/projects/:id/forms", async (req: AuthenticatedRequest, res) => {
    try {
      const detail = await store.getProject(
        req.authUser!.id,
        String(req.params.id),
        req.accessToken!,
      );
      if (!detail) {
        res.status(404).json({ error: "Project not found.", code: "NOT_FOUND" });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const existing = detail.form;
      const parsedQuestions =
        body.questions !== undefined
          ? sanitizeQuestions(body.questions)
          : existing?.questions ?? buildInitialFormQuestions(detail.project);

      if (!parsedQuestions) {
        res.status(400).json({
          error: "Form questions list is invalid.",
          code: "INVALID_QUESTIONS",
        });
        return;
      }

      const now = new Date().toISOString();
      const regenerate = body.regenerateLink === true;
      const defaultExpiry = () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      let expiresAt: string | null = existing?.expiresAt ?? defaultExpiry();
      if (regenerate && body.expiresAt === undefined) {
        expiresAt = defaultExpiry();
      } else if (body.expiresAt === null) {
        expiresAt = null;
      } else if (typeof body.expiresAt === "string" && Number.isFinite(Date.parse(body.expiresAt))) {
        expiresAt = new Date(body.expiresAt).toISOString();
      }
      const form: ProjectForm = {
        id: existing?.id ?? crypto.randomUUID(),
        projectId: detail.project.id,
        userId: req.authUser!.id,
        shareToken:
          !existing || regenerate
            ? crypto.randomBytes(32).toString("base64url")
            : existing.shareToken,
        title:
          typeof body.title === "string" && body.title.trim()
            ? body.title.trim().slice(0, 140)
            : existing?.title ?? formTitle(detail.project),
        intro:
          typeof body.intro === "string"
            ? body.intro.trim().slice(0, 600)
            : existing?.intro ??
              "Please fill out the missing project details below so we can finalize the scope and timeline.",
        questions: parsedQuestions,
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : existing?.isActive ?? true,
        expiresAt,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      const saved = await store.upsertProjectForm(
        req.authUser!.id,
        detail.project.id,
        form,
        req.accessToken!,
      );
      res.status(existing ? 200 : 201).json({ form: saved });
    } catch (err) {
      handleRouteError(res, err, "Could not save project form.");
    }
  });

  return router;
}
