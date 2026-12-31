import type {
  AiMode,
  AnalysisResult,
  AppConfig,
  AuthUser,
  FormQuestion,
  FrameworkSummary,
  NotificationItem,
  ProjectDetail,
  ProjectForm,
  ProjectRecord,
  ProjectSummary,
  SourceInput,
} from "./types.ts";

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  return headers;
}

async function parseError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (data.error) return data.error;
  } catch {
    // Fall back to generic message
  }
  return `Request failed (${res.status}). Please try again.`;
}

export async function fetchConfig(): Promise<AppConfig> {
  const res = await fetch("/api/config", { credentials: "same-origin" });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as AppConfig;
}

export async function fetchFrameworks(): Promise<{
  frameworks: FrameworkSummary[];
  aiMode: AiMode;
}> {
  const res = await fetch("/api/frameworks", { credentials: "same-origin" });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  const data = (await res.json()) as { frameworks: FrameworkSummary[]; aiMode?: AiMode };
  return {
    frameworks: data.frameworks,
    aiMode: data.aiMode === "foundry" ? "foundry" : "fake-sample",
  };
}

export async function analyzeRequest(params: {
  sources: SourceInput[];
  documents?: boolean;
  categories?: string[];
}): Promise<AnalysisResult> {
  const res = await fetch("/api/analyze", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    throw new Error(await parseError(res));
  }

  return (await res.json()) as AnalysisResult;
}

export type Attachment = {
  id: string;
  name: string;
  parts: { label: string; text: string }[];
  warning?: string;
  excluded?: number[];
};

export async function upload(files: { file: File; path: string }[]): Promise<Attachment[]> {
  const data = new FormData();
  for (const item of files) data.append("files", item.file, item.path);
  const response = await fetch("/api/upload", { method: "POST", body: data });
  if (!response.ok) throw new Error(await parseError(response));
  return (await response.json()).documents;
}

export async function loginLocalDemo(params: {
  email?: string;
  name?: string;
}): Promise<{ user: AuthUser; accessToken: string }> {
  const res = await fetch("/api/auth/local", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as { user: AuthUser; accessToken: string };
}

export async function fetchMe(): Promise<{ user: AuthUser }> {
  const res = await fetch("/api/auth/me", {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as { user: AuthUser };
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const res = await fetch("/api/projects", {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const data = (await res.json()) as { projects: ProjectSummary[] };
  return data.projects;
}

export async function createProject(payload: {
  title: string;
  clientName?: string;
  categories: string[];
  sources: SourceInput[];
  brief: ProjectRecord["brief"];
  briefEdits: Record<string, string>;
  checklist: ProjectRecord["checklist"];
  checkedItems: Record<string, boolean>;
  questions: ProjectRecord["questions"];
  questionEdits: Record<string, string>;
  workflows: ProjectRecord["workflows"];
  rejectedQuotes: ProjectRecord["rejectedQuotes"];
  warnings: string[];
  meta?: ProjectRecord["meta"];
  partial: boolean;
}): Promise<ProjectRecord> {
  const res = await fetch("/api/projects", {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const data = (await res.json()) as { project: ProjectRecord };
  return data.project;
}

export async function getProject(id: string): Promise<ProjectDetail> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as ProjectDetail;
}

export async function updateProject(
  id: string,
  patch: {
    title?: string;
    clientName?: string;
    briefEdits?: Record<string, string>;
    checkedItems?: Record<string, boolean>;
    questionEdits?: Record<string, string>;
    clearUpdatedFields?: boolean;
  },
): Promise<ProjectRecord> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const data = (await res.json()) as { project: ProjectRecord };
  return data.project;
}

export async function deleteProject(id: string): Promise<void> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
}

export async function updateProjectWithClientInfo(
  id: string,
  payload: { text?: string; name?: string; sources?: SourceInput[] },
): Promise<{ project: ProjectRecord; newlyUpdatedFields: string[] }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}/update-info`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as { project: ProjectRecord; newlyUpdatedFields: string[] };
}

export async function saveProjectForm(
  projectId: string,
  payload: {
    title?: string;
    intro?: string;
    questions?: FormQuestion[];
    isActive?: boolean;
    regenerateLink?: boolean;
  },
): Promise<ProjectForm> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/forms`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  const data = (await res.json()) as { form: ProjectForm };
  return data.form;
}

export async function fetchPublicForm(token: string): Promise<{
  form: Pick<ProjectForm, "id" | "title" | "intro" | "questions" | "isActive">;
  projectTitle: string;
  clientName: string;
}> {
  const res = await fetch(`/api/public/forms/${encodeURIComponent(token)}`);
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as {
    form: Pick<ProjectForm, "id" | "title" | "intro" | "questions" | "isActive">;
    projectTitle: string;
    clientName: string;
  };
}

export async function submitPublicForm(
  token: string,
  payload: {
    clientName: string;
    clientNote: string;
    answers: Record<string, string>;
  },
): Promise<{ ok: true; submissionId: string; appliedCount: number; submittedAt: string }> {
  const res = await fetch(`/api/public/forms/${encodeURIComponent(token)}/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as {
    ok: true;
    submissionId: string;
    appliedCount: number;
    submittedAt: string;
  };
}

export async function listNotifications(): Promise<{
  notifications: NotificationItem[];
  unreadCount: number;
}> {
  const res = await fetch("/api/notifications", {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as {
    notifications: NotificationItem[];
    unreadCount: number;
  };
}

export async function markNotificationRead(id: string): Promise<void> {
  const res = await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: "PATCH",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
}

export async function markAllNotificationsRead(): Promise<void> {
  const res = await fetch("/api/notifications/read-all", {
    method: "POST",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
}
