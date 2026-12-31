import type { AiMode, AnalysisResult, FrameworkSummary, SourceInput } from "./types.ts";

let csrfToken: string | null = null;

// Hook used starting in Stage 6 when login & session CSRF protection are enabled.
export function setCsrfToken(token: string | null) {
  csrfToken = token;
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
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (csrfToken) {
    headers["X-CSRF-Token"] = csrfToken;
  }

  const res = await fetch("/api/analyze", {
    method: "POST",
    credentials: "same-origin",
    headers,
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
  const response = await fetch("/api/upload", { method: "POST", body: data,
    headers: csrfToken ? { "X-CSRF-Token": csrfToken } : {} });
  if (!response.ok) throw new Error(await parseError(response));
  return (await response.json()).documents;
}
