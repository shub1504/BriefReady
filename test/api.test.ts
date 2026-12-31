import { test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp } from "../backend/index.ts";

// Always force fake AI in automated tests even when a local .env exists.
process.env.AI_PROVIDER = "fake";

async function withServer(run: (baseUrl: string) => Promise<void>) {
  const app = createApp();
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

test("GET /api/health and /api/frameworks return expected payloads with security headers", async () => {
  await withServer(async (base) => {
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get("x-content-type-options"), "nosniff");
    assert.equal(health.headers.get("x-frame-options"), "DENY");
    assert.deepEqual(await health.json(), { ok: true });

    const fwRes = await fetch(`${base}/api/frameworks`);
    assert.equal(fwRes.status, 200);
    const fwJson = (await fwRes.json()) as { frameworks: Array<{ category: string }> };
    assert.ok(fwJson.frameworks.some((f) => f.category === "technology"));
  });
});

test("POST /api/analyze masks PII on the server, marks fake AI sample data, and preserves confirmed info", async () => {
  await withServer(async (base) => {
    const text =
      "I want to build a bakery system for my bakery where users can see menu order from it delivery allowed as well as delievery tracking within i want to build it within 3 weeks. Call +91 98765 43210 or email owner@freshbake.in";

    const res = await fetch(`${base}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sources: [{ id: "pasted-1", name: "Pasted text", text }],
        categories: ["technology"],
      }),
    });
    assert.equal(res.status, 200);
    const data = (await res.json()) as {
      meta: { provider: string; isSampleData: boolean };
      maskedSources: Array<{ text: string; maskedCount: number }>;
      warnings: string[];
      brief: Array<{
        fieldKey: string;
        status: string;
        displayValue: string;
        quotes: Array<{ text: string; status?: string; sourceName: string }>;
      }>;
      questions: Array<{ fieldKey: string; priority: number }>;
    };

    assert.equal(data.meta.provider, "fake-sample");
    assert.equal(data.meta.isSampleData, true);
    assert.equal(data.maskedSources[0]!.maskedCount, 2);
    assert.equal(data.maskedSources[0]!.text.includes("owner@freshbake.in"), false);
    assert.equal(data.warnings.length, 2);

    const features = data.brief.find((b) => b.fieldKey === "technology:features")!;
    assert.equal(features.status, "unclear");
    assert.ok(features.displayValue.includes("see menu"));
    assert.ok(features.displayValue.includes("To be confirmed"));
    assert.ok(features.quotes.some((q) => q.text === "see menu" && q.status === "confirmed"));
    assert.ok(features.quotes.some((q) => q.text === "delievery tracking" && q.status === "unclear"));

    assert.ok(data.questions.some((q) => q.fieldKey === "technology:security" && q.priority === 1));
  });
});

test("POST /api/analyze rejects empty and oversized inputs safely", async () => {
  await withServer(async (base) => {
    const emptyRes = await fetch(`${base}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sources: [{ id: "1", name: "Pasted text", text: "   " }] }),
    });
    assert.equal(emptyRes.status, 400);

    const bigRes = await fetch(`${base}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sources: [{ id: "1", name: "Pasted text", text: "a".repeat(10_001) }],
      }),
    });
    assert.equal(bigRes.status, 413);
  });
});
