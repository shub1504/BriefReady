import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Framework } from "./types.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Works from both backend/ (source TS) and dist-server/backend/ (compiled JS).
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

  const categories = new Set<string>();
  return files.map((file) => {
    const raw = readFileSync(path.join(dir, file), "utf8");
    const fw = JSON.parse(raw) as Framework;
    if (!fw.category || categories.has(fw.category) || !fw.fields?.length) {
      throw new Error("Missing fields or invalid category in " + file);
    }
    categories.add(fw.category);
    const ids = new Set<string>();
    const steps = fw.workflow ?? [...new Set(fw.fields.map(f => f.stage))].map(stage => ({stage, goal: stage}));
    const order = steps.map(step => step.stage);
    if (new Set(order).size !== order.length || steps.some(step => !step.goal || !fw.fields.some(f => f.stage === step.stage))) {
      throw new Error("Invalid workflow stages in " + file);
    }
    const patterns = [fw.detection?.pattern, fw.detection?.ignore, fw.security?.pattern];
    for (const field of fw.fields) {
      if (!field.id || ids.has(field.id) || !field.label || !field.question || !order.includes(field.stage) || ![1,2,3].includes(field.priority)) {
        throw new Error("Invalid workflow field " + field.id + " in " + file);
      }
      ids.add(field.id);
      patterns.push(field.confirmed, field.unclear, field.condition?.pattern, field.condition?.exclude);
    }
    for (const pattern of patterns) if (pattern) new RegExp(pattern, "i");
    fw.fields.sort((a,b) => order.indexOf(a.stage) - order.indexOf(b.stage));
    return { ...fw, workflow: steps };
  });
}
