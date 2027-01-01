import { Router } from "express";
import { getAiMode } from "../../agent/ai.ts";
import { issueLocalSession, requireAuth, type AuthenticatedRequest } from "../auth.ts";
import { getAuthConfig, isProduction } from "../config.ts";

export function createAuthRouter() {
  const router = Router();

  router.get("/config", (_req, res) => {
    const config = getAuthConfig();
    res.setHeader("Cache-Control", "no-store");
    res.json({
      aiMode: getAiMode(),
      authMode: config.authMode,
      supabaseUrl: config.supabaseUrl || null,
      supabaseAnonKey: config.supabaseAnonKey || null,
    });
  });

  router.get("/auth/me", requireAuth, (req: AuthenticatedRequest, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ user: req.authUser });
  });

  router.post("/auth/local", (req, res) => {
    const config = getAuthConfig();
    if (isProduction() || config.authMode !== "local") {
      res.status(404).json({
        error: "Local demo login is disabled in this environment.",
        code: "LOCAL_AUTH_DISABLED",
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const email =
      typeof body.email === "string" && body.email.trim().includes("@")
        ? body.email.trim()
        : "demo@briefready.local";
    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : undefined;

    const session = issueLocalSession(email, name);
    res.setHeader("Cache-Control", "no-store");
    res.json(session);
  });

  return router;
}
