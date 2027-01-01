import { createClient } from "@supabase/supabase-js";
import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { getAuthConfig, isProduction } from "./config.ts";
import type { AuthUser } from "./types.ts";

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
  accessToken?: string;
}

type LocalPayload = {
  sub: string;
  email: string;
  name?: string;
  exp: number;
};

function localSecret(): string {
  return process.env.SESSION_SECRET?.trim() || "briefready-local-dev-secret";
}

function signPayload(encoded: string): string {
  return crypto.createHmac("sha256", localSecret()).update(encoded).digest("base64url");
}

/**
 * Issues a signed local session token ONLY in non-production dev/test mode
 * when Supabase env vars are not configured. Never allowed in production.
 */
export function issueLocalSession(
  email: string,
  name?: string,
): { accessToken: string; user: AuthUser } {
  if (isProduction()) {
    throw new Error("Local demo login is disabled in production.");
  }

  const cleanEmail = email.trim().toLowerCase();
  const id = crypto
    .createHash("sha256")
    .update(`local-user:${cleanEmail}`)
    .digest("hex")
    .slice(0, 32);
  // Format as deterministic UUID-like string for consistency across stores
  const uuid = `${id.slice(0, 8)}-${id.slice(8, 12)}-4${id.slice(13, 16)}-8${id.slice(17, 20)}-${id.slice(20, 32)}`;
  const cleanName = name?.trim() || cleanEmail.split("@")[0] || "Account";

  const payload: LocalPayload = {
    sub: uuid,
    email: cleanEmail,
    name: cleanName,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signPayload(encoded);
  return {
    accessToken: `local.${encoded}.${signature}`,
    user: { id: uuid, email: cleanEmail, name: cleanName },
  };
}

function verifyLocalToken(token: string): AuthUser | null {
  if (isProduction()) return null;
  if (!token.startsWith("local.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, encoded = "", sig = ""] = parts;
  const expected = signPayload(encoded);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as LocalPayload;
    if (!parsed.sub || !parsed.email || typeof parsed.exp !== "number" || parsed.exp < Date.now()) {
      return null;
    }
    return { id: parsed.sub, email: parsed.email, name: parsed.name };
  } catch {
    return null;
  }
}

export async function verifyAccessToken(token: string): Promise<AuthUser | null> {
  const config = getAuthConfig();
  if (config.authMode === "local") {
    return isProduction() ? null : verifyLocalToken(token);
  }
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    return null;
  }

  try {
    const supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      return null;
    }
    const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
    return {
      id: data.user.id,
      email: data.user.email ?? "",
      name:
        (typeof meta.full_name === "string" && meta.full_name) ||
        (typeof meta.name === "string" && meta.name) ||
        undefined,
      avatarUrl: typeof meta.avatar_url === "string" ? meta.avatar_url : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Optionally verifies a Bearer token on public/Quick-mode endpoints so signed-in
 * users can receive higher rate limits without ever trusting client-supplied flags.
 */
export async function optionalAuthUser(req: Request): Promise<AuthUser | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  return verifyAccessToken(token);
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({
      error: "Please sign in to access saved projects and notifications.",
      code: "UNAUTHORIZED",
    });
    return;
  }
  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({
      error: "Missing access token. Please sign in again.",
      code: "UNAUTHORIZED",
    });
    return;
  }

  const user = await verifyAccessToken(token);
  if (!user) {
    res.status(401).json({
      error: "Your session expired or is invalid. Please sign in again.",
      code: "UNAUTHORIZED",
    });
    return;
  }

  req.authUser = user;
  req.accessToken = token;
  next();
}
