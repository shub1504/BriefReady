import { Router } from "express";
import multer from "multer";
import { Worker } from "node:worker_threads";
import type { InputFile, Upload } from "../../agent/uploads/extract.ts";

const MB = 1024 * 1024;
const receive = multer({
  storage: multer.memoryStorage(),
  preservePath: true,
  limits: { files: 20, fileSize: 12 * MB, fields: 0, parts: 21 },
}).array("files", 20);

function read(files: InputFile[]) {
  const suffix = import.meta.url.endsWith(".ts") ? "ts" : "js";
  const worker = new Worker(new URL("../../agent/uploads/worker." + suffix, import.meta.url), {
    workerData: files,
    execArgv: [],
    env: {},
    resourceLimits: { maxOldGenerationSizeMb: 192 },
    stdout: true, stderr: true,
  });
  worker.stdout.resume();
  worker.stderr.resume();
  return new Promise<Upload[]>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timeout")), 30000);
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", () => {
      clearTimeout(timer);
      reject(new Error("Reader stopped"));
    });
  }).finally(() => worker.terminate());
}

export function createUploadRouter() {
  const router = Router();
  let pending = 0;
  router.post("/upload", (req, res) => {
    const bytes = Number(req.headers["content-length"]);
    if (!bytes || bytes > 21 * MB) {
      res.status(413).json({ error: "Choose up to 20 MB at once." });
      return;
    }
    if (pending >= 2) {
      res.status(429).json({ error: "Document readers are busy. Try again shortly." });
      return;
    }
    pending++;
    receive(req, res, async (error) => {
      try {
        const files = req.files;
        if (error || !Array.isArray(files) || !files.length ||
            files.reduce((n, f) => n + f.size, 0) > 20 * MB) {
          res.status(400).json({ error: "Select 1–20 files, up to 12 MB each and 20 MB total." });
          return;
        }
        const documents = await read(files.map(file => ({
          name: Buffer.from(file.originalname, "latin1").toString("utf8"),
          data: file.buffer,
        })));
        res.setHeader("Cache-Control", "no-store");
        res.json({ documents });
      } catch {
        res.status(422).json({ error: "Document reading failed or timed out. Try smaller files." });
      } finally {
        pending--;
      }
    });
  });
  return router;
}
