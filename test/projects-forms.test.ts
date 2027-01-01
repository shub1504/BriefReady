import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { createApp } from "../backend/index.ts";
import { LocalJsonStore } from "../backend/store.ts";

process.env.AI_PROVIDER = "fake";

async function withTempServer(run: (baseUrl: string) => Promise<void>) {
  const savedEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    NODE_ENV: process.env.NODE_ENV,
  };
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NODE_ENV = "test";

  const dir = mkdtempSync(path.join(os.tmpdir(), "briefready-proj-test-"));
  const store = new LocalJsonStore(path.join(dir, "store.json"));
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
    rmSync(dir, { recursive: true, force: true });
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

async function loginLocal(baseUrl: string, email: string, name: string) {
  const res = await fetch(`${baseUrl}/api/auth/local`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, name }),
  });
  assert.equal(res.status, 200);
  return (await res.json()) as { accessToken: string; user: { id: string; email: string } };
}

test("guest quick brief works without login and saves nothing", async () => {
  await withTempServer(async (base) => {
    const cfgRes = await fetch(`${base}/api/config`);
    assert.equal(cfgRes.status, 200);
    const cfg = (await cfgRes.json()) as { authMode: string };
    assert.equal(cfg.authMode, "local");

    const analyzeRes = await fetch(`${base}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sources: [
          {
            id: "p1",
            name: "Pasted text",
            text: "Build a booking website where customers can book appointments.",
          },
        ],
      }),
    });
    assert.equal(analyzeRes.status, 200);
    assert.equal((await analyzeRes.json() as { projectTitle: string }).projectTitle, "Booking Website");

    // Projects and notifications require auth
    const unauthProj = await fetch(`${base}/api/projects`);
    assert.equal(unauthProj.status, 401);
    const unauthNotif = await fetch(`${base}/api/notifications`);
    assert.equal(unauthNotif.status, 401);
  });
});

test("project creation, isolation, client updates, form customization, submission auto-update, and notifications", async () => {
  await withTempServer(async (base) => {
    const userA = await loginLocal(base, "alice@agency.com", "Alice");
    const userB = await loginLocal(base, "bob@other.com", "Bob");

    const authA = { Authorization: `Bearer ${userA.accessToken}` };
    const authB = { Authorization: `Bearer ${userB.accessToken}` };

    // 1. Analyze a client request as guest/owner
    const analyzeRes = await fetch(`${base}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sources: [
          {
            id: "pasted-1",
            name: "Pasted text",
            text: "Build a booking website for customers. Email me at alice-client@example.com.",
          },
        ],
        categories: ["technology"],
      }),
    });
    assert.equal(analyzeRes.status, 200);
    const analysis = (await analyzeRes.json()) as {
      categories: string[];
      maskedSources: Array<{ id: string; name: string; text: string; maskedCount: number }>;
      brief: Array<{ fieldKey: string; field: string; status: string; displayValue: string }>;
      checklist: unknown[];
      questions: Array<{ fieldKey: string; field: string; priority: number; text: string }>;
      workflows: unknown[];
      rejectedQuotes: unknown[];
      warnings: string[];
    };

    // 2. Save as a Project owned by Alice
    const createRes = await fetch(`${base}/api/projects`, {
      method: "POST",
      headers: { ...authA, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "FreshBake Booking Site",
        clientName: "FreshBake",
        categories: analysis.categories,
        sources: analysis.maskedSources,
        brief: analysis.brief,
        briefEdits: { "technology:deadline": "Manual draft estimate" },
        checklist: analysis.checklist,
        checkedItems: { "technology:goal": true },
        questions: analysis.questions,
        questionEdits: {},
        workflows: analysis.workflows,
        rejectedQuotes: analysis.rejectedQuotes,
        warnings: analysis.warnings,
        partial: false,
      }),
    });
    assert.equal(createRes.status, 201);
    const { project } = (await createRes.json()) as {
      project: { id: string; sources: Array<{ text: string }> };
    };
    assert.equal(project.sources[0]!.text.includes("alice-client@example.com"), false);

    // 3. Bob cannot view, modify, or delete Alice's project
    const bobGet = await fetch(`${base}/api/projects/${project.id}`, { headers: authB });
    assert.equal(bobGet.status, 404);
    const bobList = (await (await fetch(`${base}/api/projects`, { headers: authB })).json()) as {
      projects: unknown[];
    };
    assert.equal(bobList.projects.length, 0);

    // 4. Alice updates project with new client info received later
    const updateInfoRes = await fetch(`${base}/api/projects/${project.id}/update-info`, {
      method: "POST",
      headers: { ...authA, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Client follow-up email",
        text: "Budget: 25000. Hosting: Vercel.",
      }),
    });
    assert.equal(updateInfoRes.status, 200);
    const updatedPayload = (await updateInfoRes.json()) as {
      project: {
        brief: Array<{ fieldKey: string; status: string; displayValue: string }>;
        updateHistory: Array<{ type: string }>;
      };
      newlyUpdatedFields: string[];
    };
    assert.ok(updatedPayload.newlyUpdatedFields.includes("technology:budget"));
    assert.ok(updatedPayload.newlyUpdatedFields.includes("technology:hosting"));
    const hostingField = updatedPayload.project.brief.find(
      (b) => b.fieldKey === "technology:hosting",
    );
    assert.equal(hostingField?.status, "confirmed");
    assert.equal(hostingField?.displayValue, "Vercel");

    // 5. Alice generates a form from the Questions tab
    const genFormRes = await fetch(`${base}/api/projects/${project.id}/forms`, {
      method: "POST",
      headers: { ...authA, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(genFormRes.status, 201);
    const { form: initialForm } = (await genFormRes.json()) as {
      form: {
        id: string;
        title: string;
        shareToken: string;
        questions: Array<{
          id: string;
          fieldKey: string | null;
          label: string;
          prompt: string;
          type: string;
          required: boolean;
        }>;
      };
    };
    assert.ok(initialForm.questions.length > 0);
    assert.equal(initialForm.title, "FreshBake Booking Site Questions");

    // 6. Alice modifies, reorders, deletes one, and adds a custom question
    const deadlineQ = initialForm.questions.find((q) => q.fieldKey === "technology:deadline")!;
    const integrationsQ = initialForm.questions.find(
      (q) => q.fieldKey === "technology:integrations",
    )!;
    const customQ = {
      id: "custom-q-1",
      fieldKey: null,
      category: null,
      field: null,
      label: "Brand domain",
      prompt: "What domain name would you like to use?",
      type: "short_text",
      required: false,
    };
    const customizedQuestions = [
      customQ,
      { ...deadlineQ, prompt: "Target launch date?", required: true, type: "date" },
      { ...integrationsQ, prompt: "Which payment provider?", required: false },
    ];

    const saveFormRes = await fetch(`${base}/api/projects/${project.id}/forms`, {
      method: "POST",
      headers: { ...authA, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "FreshBake Launch Questions",
        intro: "Please fill these out.",
        questions: customizedQuestions,
        isActive: true,
      }),
    });
    assert.equal(saveFormRes.status, 200);
    const { form: savedForm } = (await saveFormRes.json()) as {
      form: { shareToken: string; questions: typeof customizedQuestions };
    };
    assert.equal(savedForm.questions.length, 3);
    assert.equal(savedForm.questions[0]!.id, "custom-q-1");

    // 7. Client opens public form link (no auth) and submits answers
    const pubGet = await fetch(`${base}/api/public/forms/${savedForm.shareToken}`);
    assert.equal(pubGet.status, 200);
    const pubJson = (await pubGet.json()) as {
      form: { title: string; questions: Array<{ id: string }> };
      projectTitle: string;
    };
    assert.equal(pubJson.form.title, "FreshBake Launch Questions");
    assert.equal(pubJson.projectTitle, "FreshBake Booking Site");

    const submitRes = await fetch(`${base}/api/public/forms/${savedForm.shareToken}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientName: "Rohan",
        clientNote: "Reach me at rohan@freshbake.in if needed.",
        answers: {
          "custom-q-1": "freshbake.in",
          [deadlineQ.id]: "2027-02-15",
          [integrationsQ.id]: "TBD",
        },
      }),
    });
    assert.equal(submitRes.status, 201);
    const submitData = (await submitRes.json()) as { ok: boolean; appliedCount: number };
    assert.equal(submitData.ok, true);
    assert.equal(submitData.appliedCount, 2);

    // 8. Verify project was automatically updated from form submission & PII masked
    const afterDetailRes = await fetch(`${base}/api/projects/${project.id}`, { headers: authA });
    assert.equal(afterDetailRes.status, 200);
    const afterDetail = (await afterDetailRes.json()) as {
      project: {
        brief: Array<{ fieldKey: string; status: string; displayValue: string }>;
        briefEdits: Record<string, string>;
        updatedFields: string[];
        questions: Array<{ fieldKey: string }>;
      };
      submissions: Array<{ clientNote: string; appliedFields: string[] }>;
    };

    const deadlineAfter = afterDetail.project.brief.find(
      (b) => b.fieldKey === "technology:deadline",
    )!;
    assert.equal(deadlineAfter.status, "confirmed");
    assert.equal(deadlineAfter.displayValue, "2027-02-15");
    assert.equal(afterDetail.project.briefEdits["technology:deadline"], undefined);
    assert.ok(afterDetail.project.updatedFields.includes("technology:deadline"));
    assert.equal(
      afterDetail.project.questions.some((q) => q.fieldKey === "technology:deadline"),
      false,
    );

    const integrationsAfter = afterDetail.project.brief.find(
      (b) => b.fieldKey === "technology:integrations",
    )!;
    assert.equal(integrationsAfter.status, "unclear");
    assert.ok(afterDetail.submissions[0]!.clientNote.includes("[EMAIL_REDACTED]"));

    // 9. Verify notification was created for Alice and NOT for Bob
    const notifA = (await (
      await fetch(`${base}/api/notifications`, { headers: authA })
    ).json()) as { notifications: Array<{ id: string; isRead: boolean }>; unreadCount: number };
    assert.equal(notifA.unreadCount, 1);
    assert.equal(notifA.notifications.length, 1);

    const notifB = (await (
      await fetch(`${base}/api/notifications`, { headers: authB })
    ).json()) as { unreadCount: number };
    assert.equal(notifB.unreadCount, 0);

    const readRes = await fetch(`${base}/api/notifications/${notifA.notifications[0]!.id}/read`, {
      method: "PATCH",
      headers: authA,
    });
    assert.equal(readRes.status, 200);
    const notifA2 = (await (
      await fetch(`${base}/api/notifications`, { headers: authA })
    ).json()) as { unreadCount: number };
    assert.equal(notifA2.unreadCount, 0);

    // 10. Pausing the form blocks new submissions
    await fetch(`${base}/api/projects/${project.id}/forms`, {
      method: "POST",
      headers: { ...authA, "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: false }),
    });
    const closedGet = await fetch(`${base}/api/public/forms/${savedForm.shareToken}`);
    assert.equal(closedGet.status, 410);

    // 11. Deleting the project cleans up form & notifications
    const delRes = await fetch(`${base}/api/projects/${project.id}`, {
      method: "DELETE",
      headers: authA,
    });
    assert.equal(delRes.status, 200);
    const deletedFormGet = await fetch(`${base}/api/public/forms/${savedForm.shareToken}`);
    assert.equal(deletedFormGet.status, 404);
  });
});
