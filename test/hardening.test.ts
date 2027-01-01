import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { createApp } from "../backend/index.ts";
import { LocalJsonStore } from "../backend/store.ts";

process.env.AI_PROVIDER = "fake";

async function withServer(
  run: (baseUrl: string) => Promise<void>,
  envOverrides: Record<string, string | undefined> = {},
) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "briefready-harden-"));
  const store = new LocalJsonStore(path.join(dir, "store.json"));
  const previous = new Map<string, string | undefined>();
  for (const [k, v] of Object.entries(envOverrides)) {
    previous.set(k, process.env[k]);
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }

  const app = createApp({ store });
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
    rmSync(dir, { recursive: true, force: true });
  }
}

function rawGet(port: number, rawPath: string) {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>(
    (resolve, reject) => {
      const req = http.request({ host: "127.0.0.1", port, path: rawPath, method: "GET" }, (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: data }));
      });
      req.on("error", reject);
      req.end();
    },
  );
}

test("/api/frameworks strips detection, security, confirmed, unclear, and condition regexes", async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/frameworks`);
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      aiMode: string;
      frameworks: Array<{
        category: string;
        label: string;
        fields: Array<Record<string, unknown>>;
        detection?: unknown;
        security?: unknown;
        workflow?: unknown;
      }>;
    };
    assert.ok(json.frameworks.length >= 1);
    for (const fw of json.frameworks) {
      assert.equal(fw.detection, undefined, `${fw.category} leaked detection regex`);
      assert.equal(fw.security, undefined, `${fw.category} leaked security regex`);
      for (const f of fw.fields) {
        assert.deepEqual(
          Object.keys(f).sort(),
          ["id", "label", "priority", "question", "stage"],
          `Unexpected internal field keys exposed on ${fw.category}:${String(f.id)}`,
        );
      }
    }
  });
});

test("/api/config returns only the 4 expected public fields", async () => {
  await withServer(
    async (base) => {
      const res = await fetch(`${base}/api/config`);
      assert.equal(res.status, 200);
      const json = (await res.json()) as Record<string, unknown>;
      assert.deepEqual(Object.keys(json).sort(), [
        "aiMode",
        "authMode",
        "supabaseAnonKey",
        "supabaseUrl",
      ]);
    },
    { SUPABASE_URL: undefined, SUPABASE_ANON_KEY: undefined },
  );
});

test("sensitive paths, dotfiles, source maps, and traversal return 404 without file contents", async () => {
  await withServer(async (base) => {
    const port = Number(new URL(base).port);
    const blockedPaths = [
      "/.env",
      "/.env.example",
      "/.git/config",
      "/data/briefready-store.json",
      "/package.json",
      "/package-lock.json",
      "/server",
      "/backend",
      "/backend/index.ts",
      "/supabase/schema.sql",
      "/assets/index.js.map",
      "/..%2fpackage.json",
      "/../.env",
      "/%2e%2e/.env",
      "/api/nonexistent-route",
    ];
    for (const p of blockedPaths) {
      const res = await rawGet(port, p);
      assert.equal(res.status, 404, `Expected 404 for ${p}, got ${res.status}`);
      assert.equal(res.body.includes("FOUNDRY_PROJECT_ENDPOINT"), false);
      assert.equal(res.body.includes('"dependencies"'), false);
      assert.equal(res.body.includes("create table"), false);
      assert.equal(res.body.includes("[core]"), false);
    }
  });
});

test("production headers include HSTS, CSP, Permissions-Policy, COOP, and no open CORS", async () => {
  await withServer(
    async (base) => {
      const res = await fetch(`${base}/api/health`);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
      assert.equal(res.headers.get("x-frame-options"), "DENY");
      assert.equal(res.headers.get("referrer-policy"), "no-referrer");
      assert.match(res.headers.get("strict-transport-security") ?? "", /max-age=31536000/);
      assert.ok(res.headers.get("permissions-policy"));
      assert.equal(res.headers.get("cross-origin-opener-policy"), "same-origin");
      assert.ok(res.headers.get("content-security-policy"));
      assert.equal(res.headers.get("access-control-allow-origin"), null);
    },
    {
      NODE_ENV: "production",
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_ANON_KEY: "public-anon-example",
    },
  );
});

test("malformed JSON returns clean JSON 400 with no stack trace or HTML", async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    assert.equal(res.status, 400);
    assert.match(res.headers.get("content-type") ?? "", /application\/json/);
    const body = await res.text();
    assert.equal(body.includes("SyntaxError"), false);
    assert.equal(body.includes("at "), false);
    assert.equal(body.includes("<html"), false);
  });
});

test("public form tokens are >= 43 chars (256-bit), not listable, and leak only form fields", async () => {
  await withServer(
    async (base) => {
      const authRes = await fetch(`${base}/api/auth/local`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "owner@example.com", name: "Owner" }),
      });
      const { accessToken } = (await authRes.json()) as { accessToken: string };
      const auth = { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };

      const createRes = await fetch(`${base}/api/projects`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({
          title: "Private Project",
          clientName: "Client X",
          categories: ["technology"],
          sources: [{ id: "s1", name: "Secret source", text: "TOP SECRET SOURCE TEXT" }],
          brief: [
            {
              fieldKey: "technology:budget",
              category: "technology",
              field: "budget",
              stage: "Requirement analysis",
              label: "Budget",
              priority: 2,
              status: "missing",
              displayValue: "To be confirmed",
              quotes: [],
            },
          ],
          questions: [
            {
              fieldKey: "technology:budget",
              category: "technology",
              field: "budget",
              priority: 2,
              text: "What is your budget?",
            },
          ],
        }),
      });
      const { project } = (await createRes.json()) as { project: { id: string } };

      const formRes = await fetch(`${base}/api/projects/${project.id}/forms`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({}),
      });
      const { form } = (await formRes.json()) as { form: { shareToken: string } };
      assert.ok(
        form.shareToken.length >= 43,
        `Expected >= 256-bit base64url token (>=43 chars), got ${form.shareToken.length}`,
      );

      // Forms cannot be listed publicly
      const listRes = await fetch(`${base}/api/public/forms`);
      assert.equal(listRes.status, 404);

      // Public form response exposes ONLY form metadata, projectTitle, clientName
      const pubRes = await fetch(`${base}/api/public/forms/${form.shareToken}`);
      assert.equal(pubRes.status, 200);
      const raw = await pubRes.text();
      assert.equal(raw.includes("TOP SECRET SOURCE TEXT"), false);
      assert.equal(raw.includes("Secret source"), false);
      const pub = JSON.parse(raw) as Record<string, unknown>;
      assert.deepEqual(Object.keys(pub).sort(), ["clientName", "form", "projectTitle"]);
      assert.deepEqual(Object.keys(pub.form as Record<string, unknown>).sort(), [
        "id",
        "intro",
        "isActive",
        "questions",
        "title",
      ]);

      // Regenerating token revokes the old link immediately
      const oldToken = form.shareToken;
      await fetch(`${base}/api/projects/${project.id}/forms`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ regenerateLink: true }),
      });
      const oldRes = await fetch(`${base}/api/public/forms/${oldToken}`);
      assert.equal(oldRes.status, 404);
    },
    { SUPABASE_URL: undefined, SUPABASE_ANON_KEY: undefined },
  );
});

test("XSS payload in user input stays plain text in analyze response and draft export", async () => {
  await withServer(async (base) => {
    const xss = 'Build a website <script>alert("xss")</script> within 3 weeks.';
    const res = await fetch(`${base}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sources: [{ id: "1", name: "Pasted", text: xss }] }),
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /application\/json/);

    // Ensure no frontend file uses unsafe HTML rendering
    const exportSrc = readFileSync(
      new URL("../frontend/src/components/ExportBrief.tsx", import.meta.url),
      "utf8",
    );
    assert.equal(/dangerouslySetInnerHTML|innerHTML|document\.write/.test(exportSrc), false);
  });
});

test("expired public form links return 410 FORM_EXPIRED on GET and submit", async () => {
  await withServer(
    async (base) => {
      const authRes = await fetch(`${base}/api/auth/local`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "owner2@example.com", name: "Owner 2" }),
      });
      const { accessToken } = (await authRes.json()) as { accessToken: string };
      const auth = { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };

      const createRes = await fetch(`${base}/api/projects`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({
          title: "Expiry Test Project",
          clientName: "Client Y",
          categories: ["technology"],
          sources: [],
          brief: [],
          questions: [],
        }),
      });
      const { project } = (await createRes.json()) as { project: { id: string } };

      // Default form gets a future 30-day expiresAt
      const genRes = await fetch(`${base}/api/projects/${project.id}/forms`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({}),
      });
      const { form } = (await genRes.json()) as {
        form: { shareToken: string; expiresAt?: string | null };
      };
      assert.ok(form.expiresAt, "Expected default expiresAt on newly created form");
      assert.ok(Date.parse(form.expiresAt!) > Date.now() + 25 * 24 * 60 * 60 * 1000);

      // Set expiry in the past
      const expiredRes = await fetch(`${base}/api/projects/${project.id}/forms`, {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ expiresAt: "2020-01-01T00:00:00.000Z" }),
      });
      assert.equal(expiredRes.status, 200);

      const getRes = await fetch(`${base}/api/public/forms/${form.shareToken}`);
      assert.equal(getRes.status, 410);
      const getJson = (await getRes.json()) as { code?: string };
      assert.equal(getJson.code, "FORM_EXPIRED");

      const subRes = await fetch(`${base}/api/public/forms/${form.shareToken}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientName: "Late", clientNote: "Hello", answers: {} }),
      });
      assert.equal(subRes.status, 410);
      const subJson = (await subRes.json()) as { code?: string };
      assert.equal(subJson.code, "FORM_EXPIRED");
    },
    { SUPABASE_URL: undefined, SUPABASE_ANON_KEY: undefined },
  );
});
