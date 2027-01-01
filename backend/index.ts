import "./env.ts";
import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAiMode } from "../agent/ai.ts";
import { assertProductionConfig, getAuthConfig, isProduction } from "./config.ts";
import { loadFrameworks } from "./frameworks.ts";
import { createAnalyzeRouter } from "./routes/analyze.ts";
import { createAuthRouter } from "./routes/auth.ts";
import { createNotificationsRouter } from "./routes/notifications.ts";
import { createProjectsRouter } from "./routes/projects.ts";
import { createPublicFormsRouter } from "./routes/publicForms.ts";
import { createUploadRouter } from "./routes/upload.ts";
import { createStore, type BriefStore } from "./store.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp(options?: { store?: BriefStore }) {
  const app = express();
  const frameworks = loadFrameworks();
  const store = options?.store ?? createStore();
  const authConfig = getAuthConfig();

  let supabaseOrigin = "";
  let supabaseWsOrigin = "";
  if (authConfig.supabaseUrl) {
    try {
      const u = new URL(authConfig.supabaseUrl);
      supabaseOrigin = u.origin;
      supabaseWsOrigin = u.origin.replace(/^http/, "ws");
    } catch {
      // Ignore malformed URL during CSP setup
    }
  }

  app.disable("x-powered-by");
  // Trust exactly Render's single reverse proxy hop so req.ip cannot be spoofed
  // via client-supplied leftmost X-Forwarded-For headers.
  app.set("trust proxy", 1);

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    if (isProduction()) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    const connectSources = ["'self'", supabaseOrigin, supabaseWsOrigin].filter(Boolean).join(" ");
    res.setHeader(
      "Content-Security-Policy",
      `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src ${connectSources}; frame-ancestors 'none'; base-uri 'self'`,
    );
    next();
  });

  app.use(express.json({ limit: "2mb" }));

  // Clean JSON error response for malformed JSON / oversized bodies (no HTML or stack traces).
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    const rec = (typeof err === "object" && err !== null ? err : {}) as Record<string, unknown>;
    if (rec.type === "entity.parse.failed" || rec.status === 400) {
      res.status(400).json({ error: "Invalid JSON request body.", code: "INVALID_JSON" });
      return;
    }
    if (rec.type === "entity.too.large" || rec.status === 413) {
      res.status(413).json({ error: "Request body is too large.", code: "PAYLOAD_TOO_LARGE" });
      return;
    }
    next(err);
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/frameworks", (_req, res) => {
    res.json({
      aiMode: getAiMode(),
      frameworks: frameworks.map((fw) => ({
        category: fw.category,
        label: fw.label ?? fw.category,
        fields: fw.fields.map((f) => ({
          id: f.id,
          stage: f.stage,
          label: f.label,
          priority: f.priority,
          question: f.question,
        })),
      })),
    });
  });

  app.use("/api", createAuthRouter());
  app.use("/api", createUploadRouter());
  app.use("/api", createAnalyzeRouter(frameworks));
  app.use("/api", createProjectsRouter(store, frameworks));
  app.use("/api", createPublicFormsRouter(store));
  app.use("/api", createNotificationsRouter(store));

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found.", code: "NOT_FOUND" });
  });

  // Serve built React frontend in production.
  const distCandidates = [
    path.resolve(__dirname, "../dist"),
    path.resolve(__dirname, "../../dist"),
  ];
  const distDir = distCandidates.find((dir) => existsSync(path.join(dir, "index.html")));

  // Never serve dotfiles, source maps, traversal segments, or backend/repo paths via static or SPA fallback.
  const blockedPrefixes = [
    "/server",
    "/backend",
    "/agent",
    "/shared",
    "/data",
    "/supabase",
    "/frameworks",
    "/node_modules",
    "/test",
    "/package.json",
    "/package-lock.json",
    "/tsconfig.json",
    "/BUILD_LOG.md",
    "/PLAN.md",
    "/README.md",
  ];
  app.use((req, res, next) => {
    const raw = req.originalUrl.split("?")[0] ?? "/";
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      res.status(400).json({ error: "Malformed request path.", code: "BAD_PATH" });
      return;
    }
    const lower = decoded.toLowerCase();
    const hasDotSegment = lower.split("/").some((seg) => seg.startsWith(".") && seg.length > 1);
    const hasTraversal = lower.includes("..");
    const isSourceMap = lower.endsWith(".map");
    const isBlockedPrefix = blockedPrefixes.some(
      (prefix) => lower === prefix || lower.startsWith(`${prefix}/`),
    );

    if (hasDotSegment || hasTraversal || isSourceMap || isBlockedPrefix) {
      res.status(404).json({ error: "Not found.", code: "NOT_FOUND" });
      return;
    }
    next();
  });

  if (distDir) {
    app.use(express.static(distDir, { dotfiles: "deny", index: "index.html" }));
    app.get("/{*splat}", (req, res) => {
      // Only serve the SPA shell for clean navigation paths without file extensions.
      const lastSegment = (req.path.split("/").pop() ?? "").trim();
      if (lastSegment.includes(".")) {
        res.status(404).json({ error: "Not found.", code: "NOT_FOUND" });
        return;
      }
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  // Final error handler: never leak stack traces or internal details to clients.
  app.use((_err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({
      error: "An unexpected error occurred. Please try again.",
      code: "INTERNAL_ERROR",
    });
  });

  return app;
}

// Start listening only when executed directly (not when imported by tests).
const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  assertProductionConfig();
  const port = Number(process.env.PORT ?? 3001);
  const app = createApp();
  app.listen(port, () => {
    console.log(`BriefReady server listening on http://localhost:${port}`);
  });
}
