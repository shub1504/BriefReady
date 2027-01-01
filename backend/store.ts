import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import crypto from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getAuthConfig } from "./config.ts";
import { applyFormSubmissionToProject } from "./formUpdate.ts";
import type {
  FormAnswer,
  FormSubmission,
  NotificationItem,
  ProjectForm,
  ProjectRecord,
  ProjectSummary,
} from "./types.ts";

export class StoreError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "StoreError";
    this.status = status;
    this.code = code;
  }
}

export type ProjectDetail = {
  project: ProjectRecord;
  form: ProjectForm | null;
  submissions: FormSubmission[];
};

export interface BriefStore {
  listProjects(userId: string, token: string): Promise<ProjectSummary[]>;
  getProject(userId: string, projectId: string, token: string): Promise<ProjectDetail | null>;
  createProject(userId: string, project: ProjectRecord, token: string): Promise<ProjectRecord>;
  saveProject(userId: string, project: ProjectRecord, token: string): Promise<ProjectRecord>;
  deleteProject(userId: string, projectId: string, token: string): Promise<boolean>;

  upsertProjectForm(
    userId: string,
    projectId: string,
    form: ProjectForm,
    token: string,
  ): Promise<ProjectForm>;

  getPublicForm(shareToken: string): Promise<{
    form: ProjectForm;
    projectTitle: string;
    clientName: string;
  } | null>;

  submitPublicForm(params: {
    shareToken: string;
    clientName: string;
    clientNote: string;
    answers: FormAnswer[];
  }): Promise<{
    submission: FormSubmission;
    appliedFields: string[];
    notification: NotificationItem;
  }>;

  listNotifications(userId: string, token: string): Promise<NotificationItem[]>;
  markNotificationRead(userId: string, notificationId: string, token: string): Promise<boolean>;
  markAllNotificationsRead(userId: string, token: string): Promise<void>;
}

function toProjectSummary(
  project: ProjectRecord,
  form: ProjectForm | null,
  submissionCount: number,
): ProjectSummary {
  return {
    id: project.id,
    title: project.title,
    clientName: project.clientName,
    categories: project.categories,
    confirmedCount: project.brief.filter((b) => b.status === "confirmed").length,
    totalCount: project.brief.length,
    blockerCount: project.questions.filter((q) => q.priority === 1).length,
    openQuestionCount: project.questions.length,
    hasForm: Boolean(form),
    formActive: Boolean(form?.isActive),
    shareToken: form?.shareToken ?? null,
    submissionCount,
    updatedFieldsCount: project.updatedFields.length,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

// ============================================================================
// Local JSON Store (offline tests + local dev before Supabase keys are added)
// ============================================================================

type LocalDbShape = {
  projects: ProjectRecord[];
  forms: ProjectForm[];
  submissions: FormSubmission[];
  notifications: NotificationItem[];
};

export class LocalJsonStore implements BriefStore {
  private readonly filePath: string;
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(filePath?: string) {
    this.filePath =
      filePath ||
      process.env.BRIEFREADY_STORE_PATH?.trim() ||
      path.resolve(process.cwd(), "data/briefready-store.json");
  }

  private readDb(): LocalDbShape {
    if (!existsSync(this.filePath)) {
      return { projects: [], forms: [], submissions: [], notifications: [] };
    }
    try {
      const raw = readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<LocalDbShape>;
      return {
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        forms: Array.isArray(parsed.forms) ? parsed.forms : [],
        submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      };
    } catch {
      return { projects: [], forms: [], submissions: [], notifications: [] };
    }
  }

  private writeDb(db: LocalDbShape): void {
    const dir = path.dirname(this.filePath);
    mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
    renameSync(tmp, this.filePath);
  }

  private serialize<T>(fn: () => T): Promise<T> {
    const run = this.writeQueue.then(fn, fn);
    this.writeQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async listProjects(userId: string): Promise<ProjectSummary[]> {
    const db = this.readDb();
    return db.projects
      .filter((p) => p.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((p) => {
        const form = db.forms.find((f) => f.projectId === p.id) ?? null;
        const count = db.submissions.filter((s) => s.projectId === p.id).length;
        return toProjectSummary(p, form, count);
      });
  }

  async getProject(userId: string, projectId: string): Promise<ProjectDetail | null> {
    const db = this.readDb();
    const project = db.projects.find((p) => p.id === projectId && p.userId === userId);
    if (!project) return null;
    const form = db.forms.find((f) => f.projectId === project.id) ?? null;
    const submissions = db.submissions
      .filter((s) => s.projectId === project.id)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    return { project, form, submissions };
  }

  async createProject(userId: string, project: ProjectRecord): Promise<ProjectRecord> {
    return this.serialize(() => {
      const db = this.readDb();
      const record: ProjectRecord = { ...project, userId };
      db.projects.push(record);
      this.writeDb(db);
      return record;
    });
  }

  async saveProject(userId: string, project: ProjectRecord): Promise<ProjectRecord> {
    return this.serialize(() => {
      const db = this.readDb();
      const idx = db.projects.findIndex((p) => p.id === project.id && p.userId === userId);
      if (idx === -1) {
        throw new StoreError("Project not found.", 404, "NOT_FOUND");
      }
      db.projects[idx] = { ...project, userId };
      this.writeDb(db);
      return db.projects[idx]!;
    });
  }

  async deleteProject(userId: string, projectId: string): Promise<boolean> {
    return this.serialize(() => {
      const db = this.readDb();
      const exists = db.projects.some((p) => p.id === projectId && p.userId === userId);
      if (!exists) return false;
      db.projects = db.projects.filter((p) => p.id !== projectId);
      db.forms = db.forms.filter((f) => f.projectId !== projectId);
      db.submissions = db.submissions.filter((s) => s.projectId !== projectId);
      db.notifications = db.notifications.filter((n) => n.projectId !== projectId);
      this.writeDb(db);
      return true;
    });
  }

  async upsertProjectForm(
    userId: string,
    projectId: string,
    form: ProjectForm,
  ): Promise<ProjectForm> {
    return this.serialize(() => {
      const db = this.readDb();
      const ownsProject = db.projects.some((p) => p.id === projectId && p.userId === userId);
      if (!ownsProject) {
        throw new StoreError("Project not found.", 404, "NOT_FOUND");
      }
      const idx = db.forms.findIndex((f) => f.projectId === projectId);
      const saved: ProjectForm = { ...form, projectId, userId };
      if (idx === -1) db.forms.push(saved);
      else db.forms[idx] = saved;
      this.writeDb(db);
      return saved;
    });
  }

  async getPublicForm(shareToken: string) {
    const db = this.readDb();
    const form = db.forms.find((f) => f.shareToken === shareToken);
    if (!form) return null;
    const project = db.projects.find((p) => p.id === form.projectId);
    if (!project) return null;
    return {
      form,
      projectTitle: project.title,
      clientName: project.clientName,
    };
  }

  async submitPublicForm(params: {
    shareToken: string;
    clientName: string;
    clientNote: string;
    answers: FormAnswer[];
  }) {
    return this.serialize(() => {
      const db = this.readDb();
      const form = db.forms.find((f) => f.shareToken === params.shareToken);
      if (!form) {
        throw new StoreError("Form link was not found or has been deleted.", 404, "FORM_NOT_FOUND");
      }
      if (form.expiresAt && Number.isFinite(Date.parse(form.expiresAt)) && Date.parse(form.expiresAt) <= Date.now()) {
        throw new StoreError(
          "This form link has expired. Please ask the project owner for a new link.",
          410,
          "FORM_EXPIRED",
        );
      }
      if (!form.isActive) {
        throw new StoreError("This form is currently closed to new responses.", 410, "FORM_CLOSED");
      }
      const pIdx = db.projects.findIndex((p) => p.id === form.projectId);
      if (pIdx === -1) {
        throw new StoreError("Associated project not found.", 404, "NOT_FOUND");
      }

      const submissionId = crypto.randomUUID();
      const submittedAt = new Date().toISOString();
      const applied = applyFormSubmissionToProject({
        project: db.projects[pIdx]!,
        form,
        clientName: params.clientName,
        clientNote: params.clientNote,
        answers: params.answers,
        submissionId,
        submittedAt,
      });

      const submission: FormSubmission = {
        id: submissionId,
        formId: form.id,
        projectId: form.projectId,
        clientName: applied.maskedClientName,
        clientNote: applied.maskedClientNote,
        answers: applied.maskedAnswers,
        appliedFields: applied.appliedFields,
        submittedAt,
      };
      const notification: NotificationItem = {
        id: crypto.randomUUID(),
        ...applied.notification,
      };

      db.projects[pIdx] = applied.updatedProject;
      db.submissions.push(submission);
      db.notifications.push(notification);
      this.writeDb(db);

      return {
        submission,
        appliedFields: applied.appliedFields,
        notification,
      };
    });
  }

  async listNotifications(userId: string): Promise<NotificationItem[]> {
    const db = this.readDb();
    return db.notifications
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async markNotificationRead(userId: string, notificationId: string): Promise<boolean> {
    return this.serialize(() => {
      const db = this.readDb();
      const item = db.notifications.find((n) => n.id === notificationId && n.userId === userId);
      if (!item) return false;
      item.isRead = true;
      this.writeDb(db);
      return true;
    });
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    await this.serialize(() => {
      const db = this.readDb();
      for (const n of db.notifications) {
        if (n.userId === userId) n.isRead = true;
      }
      this.writeDb(db);
    });
  }
}

// ============================================================================
// Supabase Postgres Store
// ============================================================================

function mapDbError(err: unknown): never {
  if (err instanceof StoreError) throw err;
  const record = (typeof err === "object" && err !== null ? err : {}) as Record<string, unknown>;
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message : "";
  if (code === "PGRST205" || code === "42P01" || /relation .* does not exist/i.test(message)) {
    throw new StoreError(
      "Supabase database tables are missing. Run supabase/schema.sql in your Supabase SQL Editor.",
      503,
      "SCHEMA_MISSING",
    );
  }
  throw new StoreError("Database operation failed. Please try again.", 500, "DB_ERROR");
}

function rowToProject(row: Record<string, unknown>): ProjectRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title ?? "Project brief"),
    clientName: String(row.client_name ?? ""),
    categories: (row.categories as ProjectRecord["categories"]) ?? [],
    sources: (row.sources as ProjectRecord["sources"]) ?? [],
    brief: (row.brief as ProjectRecord["brief"]) ?? [],
    briefEdits: (row.brief_edits as ProjectRecord["briefEdits"]) ?? {},
    checklist: (row.checklist as ProjectRecord["checklist"]) ?? [],
    checkedItems: (row.checked_items as ProjectRecord["checkedItems"]) ?? {},
    questions: (row.questions as ProjectRecord["questions"]) ?? [],
    questionEdits: (row.question_edits as ProjectRecord["questionEdits"]) ?? {},
    workflows: (row.workflows as ProjectRecord["workflows"]) ?? [],
    rejectedQuotes: (row.rejected_quotes as ProjectRecord["rejectedQuotes"]) ?? [],
    warnings: (row.warnings as ProjectRecord["warnings"]) ?? [],
    updatedFields: (row.updated_fields as ProjectRecord["updatedFields"]) ?? [],
    updateHistory: (row.update_history as ProjectRecord["updateHistory"]) ?? [],
    meta: (row.meta as ProjectRecord["meta"]) ?? undefined,
    partial: Boolean(row.partial),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function projectToRow(project: ProjectRecord) {
  return {
    id: project.id,
    user_id: project.userId,
    title: project.title,
    client_name: project.clientName,
    categories: project.categories,
    sources: project.sources,
    brief: project.brief,
    brief_edits: project.briefEdits,
    checklist: project.checklist,
    checked_items: project.checkedItems,
    questions: project.questions,
    question_edits: project.questionEdits,
    workflows: project.workflows,
    rejected_quotes: project.rejectedQuotes,
    warnings: project.warnings,
    updated_fields: project.updatedFields,
    update_history: project.updateHistory,
    meta: project.meta ?? null,
    partial: project.partial,
    created_at: project.createdAt,
    updated_at: project.updatedAt,
  };
}

function rowToForm(row: Record<string, unknown>): ProjectForm {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    userId: String(row.user_id),
    shareToken: String(row.share_token),
    title: String(row.title ?? ""),
    intro: String(row.intro ?? ""),
    questions: (row.questions as ProjectForm["questions"]) ?? [],
    isActive: Boolean(row.is_active),
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function rowToSubmission(row: Record<string, unknown>): FormSubmission {
  return {
    id: String(row.id),
    formId: String(row.form_id),
    projectId: String(row.project_id),
    clientName: String(row.client_name ?? ""),
    clientNote: String(row.client_note ?? ""),
    answers: (row.answers as FormSubmission["answers"]) ?? [],
    appliedFields: (row.applied_fields as FormSubmission["appliedFields"]) ?? [],
    submittedAt: String(row.submitted_at),
  };
}

function rowToNotification(row: Record<string, unknown>): NotificationItem {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    projectId: row.project_id ? String(row.project_id) : null,
    submissionId: row.submission_id ? String(row.submission_id) : null,
    type: (row.type as NotificationItem["type"]) ?? "form_submission",
    title: String(row.title ?? ""),
    message: String(row.message ?? ""),
    updatedFields: (row.updated_fields as string[]) ?? [],
    isRead: Boolean(row.is_read),
    createdAt: String(row.created_at),
  };
}

export class SupabaseStore implements BriefStore {
  private readonly url: string;
  private readonly anonKey: string;
  private readonly serviceKey: string;

  constructor(url: string, anonKey: string, serviceKey: string) {
    this.url = url;
    this.anonKey = anonKey;
    this.serviceKey = serviceKey;
  }

  private ownerClient(token: string): SupabaseClient {
    // Always authenticate signed-in user queries with anonKey + user Bearer JWT
    // so Supabase Row Level Security (auth.uid() = user_id) is enforced at the database layer.
    return createClient(this.url, this.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
  }

  private serviceClient(): SupabaseClient {
    if (!this.serviceKey) {
      throw new StoreError(
        "SUPABASE_SERVICE_ROLE_KEY is required on the server for public client form submissions.",
        503,
        "SERVICE_KEY_MISSING",
      );
    }
    return createClient(this.url, this.serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async listProjects(userId: string, token: string): Promise<ProjectSummary[]> {
    const db = this.ownerClient(token);
    const { data: projectRows, error } = await db
      .from("projects")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });
    if (error) mapDbError(error);

    const projects = (projectRows ?? []).map((r) => rowToProject(r as Record<string, unknown>));
    if (projects.length === 0) return [];

    const ids = projects.map((p) => p.id);
    const [{ data: formRows, error: formErr }, { data: subRows, error: subErr }] = await Promise.all([
      db.from("project_forms").select("*").in("project_id", ids),
      db.from("form_submissions").select("id, project_id").in("project_id", ids),
    ]);
    if (formErr) mapDbError(formErr);
    if (subErr) mapDbError(subErr);

    const formByProject = new Map(
      (formRows ?? []).map((r) => {
        const f = rowToForm(r as Record<string, unknown>);
        return [f.projectId, f];
      }),
    );
    const subCount = new Map<string, number>();
    for (const s of subRows ?? []) {
      const pid = String((s as Record<string, unknown>).project_id);
      subCount.set(pid, (subCount.get(pid) ?? 0) + 1);
    }

    return projects.map((p) =>
      toProjectSummary(p, formByProject.get(p.id) ?? null, subCount.get(p.id) ?? 0),
    );
  }

  async getProject(userId: string, projectId: string, token: string): Promise<ProjectDetail | null> {
    const db = this.ownerClient(token);
    const { data: row, error } = await db
      .from("projects")
      .select("*")
      .eq("id", projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) mapDbError(error);
    if (!row) return null;

    const [{ data: formRow, error: fErr }, { data: subRows, error: sErr }] = await Promise.all([
      db.from("project_forms").select("*").eq("project_id", projectId).maybeSingle(),
      db
        .from("form_submissions")
        .select("*")
        .eq("project_id", projectId)
        .order("submitted_at", { ascending: false }),
    ]);
    if (fErr) mapDbError(fErr);
    if (sErr) mapDbError(sErr);

    return {
      project: rowToProject(row as Record<string, unknown>),
      form: formRow ? rowToForm(formRow as Record<string, unknown>) : null,
      submissions: (subRows ?? []).map((r) => rowToSubmission(r as Record<string, unknown>)),
    };
  }

  async createProject(
    userId: string,
    project: ProjectRecord,
    token: string,
  ): Promise<ProjectRecord> {
    const db = this.ownerClient(token);
    const record: ProjectRecord = { ...project, userId };
    const { data, error } = await db
      .from("projects")
      .insert(projectToRow(record))
      .select("*")
      .single();
    if (error) mapDbError(error);
    return rowToProject(data as Record<string, unknown>);
  }

  async saveProject(
    userId: string,
    project: ProjectRecord,
    token: string,
  ): Promise<ProjectRecord> {
    const db = this.ownerClient(token);
    const record: ProjectRecord = { ...project, userId };
    const { data, error } = await db
      .from("projects")
      .update(projectToRow(record))
      .eq("id", project.id)
      .eq("user_id", userId)
      .select("*")
      .maybeSingle();
    if (error) mapDbError(error);
    if (!data) throw new StoreError("Project not found.", 404, "NOT_FOUND");
    return rowToProject(data as Record<string, unknown>);
  }

  async deleteProject(userId: string, projectId: string, token: string): Promise<boolean> {
    const db = this.ownerClient(token);
    const { data, error } = await db
      .from("projects")
      .delete()
      .eq("id", projectId)
      .eq("user_id", userId)
      .select("id");
    if (error) mapDbError(error);
    return (data ?? []).length > 0;
  }

  async upsertProjectForm(
    userId: string,
    projectId: string,
    form: ProjectForm,
    token: string,
  ): Promise<ProjectForm> {
    const db = this.ownerClient(token);
    const { data: project, error: pErr } = await db
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (pErr) mapDbError(pErr);
    if (!project) throw new StoreError("Project not found.", 404, "NOT_FOUND");

    const row = {
      id: form.id,
      project_id: projectId,
      user_id: userId,
      share_token: form.shareToken,
      title: form.title,
      intro: form.intro,
      questions: form.questions,
      is_active: form.isActive,
      expires_at: form.expiresAt ?? null,
      created_at: form.createdAt,
      updated_at: form.updatedAt,
    };

    const { data, error } = await db
      .from("project_forms")
      .upsert(row, { onConflict: "project_id" })
      .select("*")
      .single();
    if (error) mapDbError(error);
    return rowToForm(data as Record<string, unknown>);
  }

  async getPublicForm(shareToken: string) {
    const db = this.serviceClient();
    const { data: formRow, error: fErr } = await db
      .from("project_forms")
      .select("*")
      .eq("share_token", shareToken)
      .maybeSingle();
    if (fErr) mapDbError(fErr);
    if (!formRow) return null;

    const form = rowToForm(formRow as Record<string, unknown>);
    const { data: projectRow, error: pErr } = await db
      .from("projects")
      .select("title, client_name")
      .eq("id", form.projectId)
      .maybeSingle();
    if (pErr) mapDbError(pErr);
    if (!projectRow) return null;

    const p = projectRow as Record<string, unknown>;
    return {
      form,
      projectTitle: String(p.title ?? form.title),
      clientName: String(p.client_name ?? ""),
    };
  }

  async submitPublicForm(params: {
    shareToken: string;
    clientName: string;
    clientNote: string;
    answers: FormAnswer[];
  }) {
    const db = this.serviceClient();
    const { data: formRow, error: fErr } = await db
      .from("project_forms")
      .select("*")
      .eq("share_token", params.shareToken)
      .maybeSingle();
    if (fErr) mapDbError(fErr);
    if (!formRow) {
      throw new StoreError("Form link was not found or has been deleted.", 404, "FORM_NOT_FOUND");
    }
    const form = rowToForm(formRow as Record<string, unknown>);
    if (form.expiresAt && Number.isFinite(Date.parse(form.expiresAt)) && Date.parse(form.expiresAt) <= Date.now()) {
      throw new StoreError(
        "This form link has expired. Please ask the project owner for a new link.",
        410,
        "FORM_EXPIRED",
      );
    }
    if (!form.isActive) {
      throw new StoreError("This form is currently closed to new responses.", 410, "FORM_CLOSED");
    }

    const { data: projRow, error: pErr } = await db
      .from("projects")
      .select("*")
      .eq("id", form.projectId)
      .maybeSingle();
    if (pErr) mapDbError(pErr);
    if (!projRow) {
      throw new StoreError("Associated project not found.", 404, "NOT_FOUND");
    }

    const project = rowToProject(projRow as Record<string, unknown>);
    const submissionId = crypto.randomUUID();
    const submittedAt = new Date().toISOString();

    const applied = applyFormSubmissionToProject({
      project,
      form,
      clientName: params.clientName,
      clientNote: params.clientNote,
      answers: params.answers,
      submissionId,
      submittedAt,
    });

    const { data: subData, error: subErr } = await db
      .from("form_submissions")
      .insert({
        id: submissionId,
        form_id: form.id,
        project_id: project.id,
        client_name: applied.maskedClientName,
        client_note: applied.maskedClientNote,
        answers: applied.maskedAnswers,
        applied_fields: applied.appliedFields,
        submitted_at: submittedAt,
      })
      .select("*")
      .single();
    if (subErr) mapDbError(subErr);

    const { error: updErr } = await db
      .from("projects")
      .update(projectToRow(applied.updatedProject))
      .eq("id", project.id);
    if (updErr) mapDbError(updErr);

    const notificationId = crypto.randomUUID();
    const { data: notifData, error: notifErr } = await db
      .from("notifications")
      .insert({
        id: notificationId,
        user_id: applied.notification.userId,
        project_id: applied.notification.projectId,
        submission_id: applied.notification.submissionId,
        type: applied.notification.type,
        title: applied.notification.title,
        message: applied.notification.message,
        updated_fields: applied.notification.updatedFields,
        is_read: false,
        created_at: applied.notification.createdAt,
      })
      .select("*")
      .single();
    if (notifErr) mapDbError(notifErr);

    return {
      submission: rowToSubmission(subData as Record<string, unknown>),
      appliedFields: applied.appliedFields,
      notification: rowToNotification(notifData as Record<string, unknown>),
    };
  }

  async listNotifications(userId: string, token: string): Promise<NotificationItem[]> {
    const db = this.ownerClient(token);
    const { data, error } = await db
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) mapDbError(error);
    return (data ?? []).map((r) => rowToNotification(r as Record<string, unknown>));
  }

  async markNotificationRead(
    userId: string,
    notificationId: string,
    token: string,
  ): Promise<boolean> {
    const db = this.ownerClient(token);
    const { data, error } = await db
      .from("notifications")
      .update({ is_read: true })
      .eq("id", notificationId)
      .eq("user_id", userId)
      .select("id");
    if (error) mapDbError(error);
    return (data ?? []).length > 0;
  }

  async markAllNotificationsRead(userId: string, token: string): Promise<void> {
    const db = this.ownerClient(token);
    const { error } = await db
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false);
    if (error) mapDbError(error);
  }
}

export function createStore(localStorePath?: string): BriefStore {
  const config = getAuthConfig();
  if (config.authMode === "supabase" && !localStorePath) {
    return new SupabaseStore(config.supabaseUrl, config.supabaseAnonKey, config.supabaseServiceKey);
  }
  return new LocalJsonStore(localStorePath);
}
