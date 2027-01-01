import "./env.ts";
import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAiMode } from "../agent/ai.ts";
import { assertProductionConfig, getAuthConfig } from "./config.ts";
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
    const connectSources = ["'self'", supabaseOrigin, supabaseWsOrigin].filter(Boolean).join(" ");
    res.setHeader(
      "Content-Security-Policy",
      `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src ${connectSources}; frame-ancestors 'none'; base-uri 'self'`,
    );
    next();
  });

  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/frameworks", (_req, res) => {
    res.json({
      aiMode: getAiMode(),
      frameworks: frameworks.map((fw) => ({
        category: fw.category,
        label: fw.label ?? fw.category,
        fields: fw.fields,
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

  if (distDir) {
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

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
