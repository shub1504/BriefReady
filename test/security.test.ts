import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { assertProductionConfig } from "../backend/config.ts";
import { createApp } from "../backend/index.ts";

process.env.AI_PROVIDER = "fake";

async function withServer(
  run: (baseUrl: string) => Promise<void>,
  envOverrides: Record<string, string | undefined> = {},
) {
  const previous = new Map<string, string | undefined>();
  for (const [k, v] of Object.entries(envOverrides)) {
    previous.set(k, process.env[k]);
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }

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
    for (const [k, v] of previous.entries()) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

function postJson(url: string, body: unknown, headers: Record<string, string> = {}) {
  const payload = JSON.stringify(body);
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>(
    (resolve, reject) => {
      const req = http.request(
        url,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(payload),
            ...headers,
          },
        },
        (res) => {
          let data = "";
          res.on("data", (chunk) => (data += chunk));
          res.on("end", () =>
            resolve({ status: res.statusCode ?? 0, headers: res.headers, body: data }),
          );
        },
      );
      req.on("error", reject);
      req.write(payload);
      req.end();
    },
  );
}

test("Quick mode /api/analyze works without sign-in and writes nothing to data/", async () => {
  await withServer(
    async (base) => {
      const storePath = path.resolve(process.cwd(), "data/briefready-store.json");
      const existedBefore = existsSync(storePath);

      const res = await fetch(`${base}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sources: [{ id: "q1", name: "Pasted text", text: "Build a booking website within 3 weeks." }],
        }),
      });
      assert.equal(res.status, 200);
      if (!existedBefore) {
        assert.equal(existsSync(storePath), false);
      }
    },
    { SUPABASE_URL: undefined, SUPABASE_ANON_KEY: undefined },
  );
});

test("per-IP rate limit blocks /api/analyze abuse and ignores spoofed leftmost X-Forwarded-For", async () => {
  await withServer(
    async (base) => {
      const payload = {
        sources: [{ id: "q1", name: "Pasted text", text: "Build a booking website within 3 weeks." }],
      };

      // First 2 requests from same real proxy IP (203.0.113.10) succeed even with spoofed leftmost IPs
      for (let i = 0; i < 2; i += 1) {
        const res = await postJson(`${base}/api/analyze`, payload, {
          "X-Forwarded-For": `198.51.100.${i}, 203.0.113.10`,
        });
        assert.equal(res.status, 200, `Request ${i + 1} should succeed`);
      }

      // 3rd request changes spoofed leftmost IP, keeps real proxy hop 203.0.113.10 -> MUST be 429
      const blocked = await postJson(`${base}/api/analyze`, payload, {
        "X-Forwarded-For": "198.51.100.99, 203.0.113.10",
      });
      assert.equal(blocked.status, 429);
      assert.ok(blocked.headers["retry-after"], "Expected Retry-After header on 429");
      const json = JSON.parse(blocked.body) as { code?: string; error?: string };
      assert.equal(json.code, "RATE_LIMITED");
      assert.ok(json.error && json.error.length > 10);

      // Fake Bearer token must NOT bypass anonymous limit
      const spoofedAuth = await postJson(`${base}/api/analyze`, payload, {
        "X-Forwarded-For": "198.51.100.123, 203.0.113.10",
        Authorization: "Bearer totally-fake-token",
      });
      assert.equal(spoofedAuth.status, 429);
    },
    { ANALYZE_ANON_PER_MIN: "2", AI_DAILY_CAP: "100" },
  );
});

test("global daily AI cap stops /api/analyze with clear message", async () => {
  await withServer(
    async (base) => {
      const payload = {
        sources: [{ id: "q1", name: "Pasted text", text: "Build a website within 2 weeks." }],
      };
      const first = await postJson(`${base}/api/analyze`, payload, {
        "X-Forwarded-For": "203.0.113.1",
      });
      assert.equal(first.status, 200);

      // Different IP still hits the GLOBAL daily cap
      const second = await postJson(`${base}/api/analyze`, payload, {
        "X-Forwarded-For": "203.0.113.2",
      });
      assert.equal(second.status, 429);
      const json = JSON.parse(second.body) as { code?: string; error?: string };
      assert.equal(json.code, "DAILY_CAP_REACHED");
      assert.match(json.error ?? "", /daily/i);
    },
    { AI_DAILY_CAP: "1", ANALYZE_ANON_PER_MIN: "10" },
  );
});

test("production refuses to start without Supabase config and disables /api/auth/local", async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevUrl = process.env.SUPABASE_URL;
  const prevAnon = process.env.SUPABASE_ANON_KEY;
  try {
    process.env.NODE_ENV = "production";
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_ANON_KEY;

    assert.throws(() => assertProductionConfig(), /SUPABASE_URL|SUPABASE_ANON_KEY|Supabase/i);

    await withServer(async (base) => {
      const res = await fetch(`${base}/api/auth/local`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "attacker@example.com" }),
      });
      assert.equal(res.status, 404);
    });
  } finally {
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevAnon === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = prevAnon;
  }
});

test("/api/config never exposes SUPABASE_SERVICE_ROLE_KEY", async () => {
  await withServer(
    async (base) => {
      const res = await fetch(`${base}/api/config`);
      assert.equal(res.status, 200);
      const text = await res.text();
      assert.equal(text.includes("super-secret-service-role-key"), false);
      assert.equal(text.includes("serviceKey"), false);
      assert.equal(text.includes("SERVICE_ROLE"), false);
    },
    {
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_ANON_KEY: "anon-key-example",
      SUPABASE_SERVICE_ROLE_KEY: "super-secret-service-role-key",
    },
  );
});

test("SupabaseStore ownerClient enforces RLS (never bypasses with service role key)", () => {
  const storeSource = readFileSync(new URL("../backend/store.ts", import.meta.url), "utf8");
  const ownerMatch = /private ownerClient\([\s\S]*?\n  \}/.exec(storeSource);
  assert.ok(ownerMatch, "Could not locate ownerClient method in backend/store.ts");
  assert.equal(
    ownerMatch[0].includes("serviceKey"),
    false,
    "ownerClient must use anonKey + user Bearer JWT so Supabase RLS is enforced",
  );
  assert.ok(ownerMatch[0].includes("this.anonKey"));
  assert.ok(ownerMatch[0].includes("Authorization: `Bearer ${token}`"));

  const schema = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
  for (const table of ["projects", "project_forms", "form_submissions", "notifications"]) {
    assert.match(schema, new RegExp(`alter table public\\.${table} enable row level security`, "i"));
  }
  assert.match(schema, /auth\.uid\(\)\s*=\s*user_id/i);
});

test("frontend/src/draft.ts performs zero browser storage", () => {
  const draftSource = readFileSync(new URL("../frontend/src/draft.ts", import.meta.url), "utf8");
  assert.equal(/localStorage|sessionStorage|indexedDB/i.test(draftSource), false);
});
