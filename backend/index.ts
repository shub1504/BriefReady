import "./env.ts";
import { createUploadRouter } from "./routes/upload.ts";
import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAiMode } from "../agent/ai.ts";
import { loadFrameworks } from "./frameworks.ts";
import { createAnalyzeRouter } from "./routes/analyze.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  const frameworks = loadFrameworks();

  app.disable("x-powered-by");

  // Basic security headers (expanded further in Stage 6/10)
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'",
    );
    next();
  });

  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // NOTE: Stage 6 gates /api/frameworks and /api/analyze behind session auth + CSRF.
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

  app.use("/api", createUploadRouter());
  app.use("/api", createAnalyzeRouter(frameworks));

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
  const port = Number(process.env.PORT ?? 3001);
  const app = createApp();
  app.listen(port, () => {
    console.log(`BriefReady server listening on http://localhost:${port}`);
  });
}
