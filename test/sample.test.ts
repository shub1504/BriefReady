import { test } from "node:test";
import assert from "node:assert/strict";
import { sampleAnalysis } from "../agent/sample.ts";
import { analyzeSources } from "../backend/engine.ts";
import { loadFrameworks } from "../backend/frameworks.ts";
import { maskSources } from "../backend/privacy.ts";

const frameworks = loadFrameworks();
const tech = frameworks.filter((f) => f.category === "technology");

export const GYM_FIXTURE_REQUEST =
  "We run FitZone Gym and want members to book classes online. We need a booking website with a class timetable, member login and online payment through Razorpay. It should look modern and simple. We need it within 6 weeks. Our budget is around 60000 rupees. We do not need a mobile app right now. Neha Kapoor will approve the work.";

function runFake(text: string) {
  const sources = [{ id: "s1", name: "Pasted text", text }];
  const { maskedSources } = maskSources(sources);
  const aiOutput = sampleAnalysis(maskedSources[0]!.text, tech, ["technology"]);
  return analyzeSources({
    sources,
    aiOutput,
    frameworks: tech,
    selectedCategories: ["technology"],
  });
}

test("fake AI skips negated items like 'we do not need a mobile app'", () => {
  const result = runFake("We need a booking website. We do not need a mobile app right now.");
  const goal = result.brief.find((b) => b.fieldKey === "technology:goal")!;
  const quotes = goal.quotes.map((q) => q.text.toLowerCase());
  assert.ok(quotes.includes("booking website"), `Expected booking website, got ${quotes.join(", ")}`);
  assert.equal(
    quotes.some((q) => q.includes("mobile app")),
    false,
    `Negated mobile app should NOT be extracted, got ${quotes.join(", ")}`,
  );
});

test("fake AI marks approximate budgets as unclear", () => {
  const result = runFake("We need a website. Our budget is around 60000 rupees.");
  const budget = result.brief.find((b) => b.fieldKey === "technology:budget")!;
  assert.equal(budget.status, "unclear", `Expected unclear budget, got ${budget.status}`);
  assert.ok(
    budget.quotes.some((q) => /around 60000/i.test(q.text)),
    `Expected quote with 'around 60000', got ${JSON.stringify(budget.quotes)}`,
  );
});

test("fake AI extracts full approver name from '<Name> will approve the work'", () => {
  const result = runFake("We need a website. Priya Nair will approve the work.");
  const approver = result.brief.find((b) => b.fieldKey === "technology:approver")!;
  assert.equal(approver.status, "confirmed", `Expected confirmed approver, got ${approver.status}`);
  assert.ok(
    approver.quotes.some((q) => /Priya Nair/i.test(q.text)),
    `Expected approver quote containing 'Priya Nair', got ${JSON.stringify(approver.quotes)}`,
  );
});

test("invented gym fixture works end-to-end with fake AI", () => {
  const result = runFake(GYM_FIXTURE_REQUEST);
  const byField = (f: string) => result.brief.find((b) => b.fieldKey === `technology:${f}`)!;

  assert.equal(byField("goal").status, "confirmed");
  assert.equal(
    byField("goal").quotes.some((q) => /mobile app/i.test(q.text)),
    false,
  );
  assert.equal(byField("users").status, "unclear");
  assert.ok(byField("users").quotes.some((q) => /^members$/i.test(q.text)));
  assert.equal(byField("integrations").status, "confirmed");
  assert.equal(byField("deadline").status, "confirmed");
  assert.equal(byField("budget").status, "unclear");
  assert.equal(byField("approver").status, "confirmed");
  assert.ok(byField("approver").quotes.some((q) => /Neha Kapoor/i.test(q.text)));
  assert.equal(byField("style").status, "unclear");
  assert.ok(result.questions.some((q) => q.fieldKey === "technology:security" && q.priority === 1));
});
