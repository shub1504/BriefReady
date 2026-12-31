import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Framework } from "./types.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Works from both server/ (source TS) and dist-server/server/ (compiled JS).
const candidateDirs = [
  path.resolve(__dirname, "../frameworks"),
  path.resolve(__dirname, "../../frameworks"),
];

export function resolveFrameworksDir(): string {
  for (const dir of candidateDirs) {
    try {
      const files = readdirSync(dir);
      if (files.some((f) => f.endsWith(".json"))) {
        return dir;
      }
    } catch {
      // Try next candidate
    }
  }
  throw new Error("Could not locate the frameworks directory.");
}

export function loadFrameworks(dir = resolveFrameworksDir()): Framework[] {
  const files = readdirSync(dir)
    .filter((file) => file.endsWith(".json"))
    .sort();

  return files.map((file) => {
    const raw = readFileSync(path.join(dir, file), "utf8");
    return JSON.parse(raw) as Framework;
  });
}
