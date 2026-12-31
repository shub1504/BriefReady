import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildAgentPrompt, estimateTokens, runFakeAnalysisAgent } from "../agent/ai.ts";
import { analyzeSources } from "../backend/engine.ts";
import { loadFrameworks } from "../backend/frameworks.ts";
import { maskSources } from "../backend/privacy.ts";

const frameworks = loadFrameworks();

async function runExample(text: string, requestedCategories?: string[]) {
  const sources = [{ id: "s1", name: "Pasted text", text }];
  const { maskedSources } = maskSources(sources);
  const agent = await runFakeAnalysisAgent({ maskedSources, frameworks, requestedCategories });
  const analysis = analyzeSources({
    sources,
    aiOutput: agent.rawOutput,
    frameworks,
    selectedCategories: requestedCategories,
    preRejectedPoints: agent.rejectedPoints,
  });
  return { agent, analysis };
}

test("all 5 category frameworks load cleanly", () => {
  const cats = frameworks.map((f) => f.category).sort();
  assert.deepEqual(cats, [
    "creative-design",
    "marketing",
    "media-production",
    "technology",
    "writing-content",
  ]);
});

test("no bakery-specific logic exists in backend/ or agent/", () => {
  const backendDir = new URL("../backend/", import.meta.url);
  function scan(dirPath: string) {
    for (const entry of readdirSync(dirPath, { withFileTypes: true })) {
      const full = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        scan(full);
      } else if (entry.name.endsWith(".ts")) {
        const content = readFileSync(full, "utf8");
        assert.equal(
          /bakery/i.test(content),
          false,
          `Found bakery-specific logic in ${entry.name}`,
        );
      }
    }
  }
  scan(fileURLToPath(backendDir));
  scan(fileURLToPath(new URL("../agent/", import.meta.url)));
});

test("video editing request detects media-production and includes conditional subtitle fields only", async () => {
  const { analysis } = await runExample(
    "Edit three short Instagram reels with subtitles. We'll send the footage.",
  );
  assert.deepEqual(analysis.categories, ["media-production"]);
  assert.equal(analysis.rejectedQuotes.length, 0);

  const hasField = (id: string) =>
    analysis.brief.some((b) => b.fieldKey === `media-production:${id}`);
  assert.equal(hasField("subtitle_language"), true);
  assert.equal(hasField("subtitle_format"), true);
  // Filming was NOT requested
  assert.equal(hasField("filming_location"), false);
  assert.equal(hasField("location"), false);
  assert.equal(hasField("shoot_dates"), false);
  assert.equal(hasField("crew"), false);

  const stages = new Set(analysis.brief.map((b) => b.stage));
  assert.ok(stages.has("Requirements"));
  assert.ok(stages.has("Footage"));
  assert.ok(stages.has("Edit"));
  assert.ok(stages.has("Subtitles"));
  assert.ok(stages.has("Review"));
  assert.ok(stages.has("Delivery"));

  assert.equal(
    analysis.brief.find((b) => b.fieldKey === "media-production:duration")!.status,
    "unclear",
  );
  assert.equal(
    analysis.brief.find((b) => b.fieldKey === "media-production:footage")!.status,
    "confirmed",
  );
});

test("blog writing request detects writing-content and includes conditional SEO fields only", async () => {
  const { analysis } = await runExample(
    "Write five SEO-friendly blog posts about AI for our website. We need them ASAP.",
  );
  assert.deepEqual(analysis.categories, ["writing-content"]);
  assert.equal(analysis.rejectedQuotes.length, 0);

  const hasField = (id: string) =>
    analysis.brief.some((b) => b.fieldKey === `writing-content:${id}`);
  assert.equal(hasField("seo_keywords"), true);
  // Publishing/CMS was NOT requested
  assert.equal(hasField("site_access"), false);
  assert.equal(hasField("schedule"), false);
  assert.equal(hasField("publishing_owner"), false);

  assert.equal(
    analysis.brief.find((b) => b.fieldKey === "writing-content:deadline")!.status,
    "unclear",
  );
  assert.equal(
    analysis.brief.find((b) => b.fieldKey === "writing-content:count")!.status,
    "confirmed",
  );
});

test("logo design request detects creative-design", async () => {
  const { analysis } = await runExample(
    "I need a logo and packaging design for our new café. It should look modern and use warm colours before opening next month.",
  );
  assert.deepEqual(analysis.categories, ["creative-design"]);
  assert.equal(
    analysis.brief.find((b) => b.fieldKey === "creative-design:deliverables")!.status,
    "confirmed",
  );
  assert.equal(
    analysis.brief.find((b) => b.fieldKey === "creative-design:style")!.status,
    "unclear",
  );
  assert.equal(
    analysis.brief.find((b) => b.fieldKey === "creative-design:deadline")!.status,
    "unclear",
  );
});

test("marketing campaign request detects marketing and quotes only audience noun", async () => {
  const { analysis } = await runExample(
    "I want to promote our online fitness course on social media to get more leads from students. Keep the budget low.",
  );
  assert.deepEqual(analysis.categories, ["marketing"]);
  const audience = analysis.brief.find((b) => b.fieldKey === "marketing:audience")!;
  assert.deepEqual(
    audience.quotes.map((q) => q.text),
    ["students"],
  );
  assert.equal(
    analysis.brief.find((b) => b.fieldKey === "marketing:budget")!.status,
    "unclear",
  );
  assert.equal(
    analysis.brief.find((b) => b.fieldKey === "marketing:platforms")!.status,
    "unclear",
  );
});

test("mixed multi-category request detects multiple categories with no field collisions", async () => {
  const { analysis } = await runExample(
    "We need a booking website where customers can book appointments, a logo design for the brand, and a short YouTube video within 3 weeks.",
  );
  assert.ok(analysis.categories.includes("technology"));
  assert.ok(analysis.categories.includes("creative-design"));
  assert.ok(analysis.categories.includes("media-production"));

  // Shared field id "deadline" exists independently under each category:field key
  assert.equal(
    analysis.brief.find((b) => b.fieldKey === "technology:deadline")!.status,
    "confirmed",
  );
  assert.equal(
    analysis.brief.find((b) => b.fieldKey === "creative-design:deadline")!.status,
    "confirmed",
  );
  assert.equal(
    analysis.brief.find((b) => b.fieldKey === "media-production:deadline")!.status,
    "confirmed",
  );

  // Target users quote names ONLY the users
  const users = analysis.brief.find((b) => b.fieldKey === "technology:users")!;
  assert.deepEqual(
    users.quotes.map((q) => q.text),
    ["customers"],
  );
});

test("unrelated message returns empty categories and zero invented requirements", async () => {
  const { analysis } = await runExample("Hi, what is the weather forecast for tomorrow evening?");
  assert.deepEqual(analysis.categories, []);
  assert.equal(analysis.brief.length, 0);
  assert.equal(analysis.checklist.length, 0);
  assert.equal(analysis.questions.length, 0);
});

test("auto-detect prompt with all 5 categories stays compact for 20K TPM quota", () => {
  const { maskedSources } = maskSources([
    {
      id: "s1",
      name: "Pasted text",
      text: "We need a booking website, logo design, and 3 Instagram reels with subtitles within 3 weeks.",
    },
  ]);
  const allPrompt = buildAgentPrompt({ maskedSources, frameworks });
  const techOnlyPrompt = buildAgentPrompt({
    maskedSources,
    frameworks,
    requestedCategories: ["technology"],
  });
  const allTokens = estimateTokens(allPrompt);
  const techTokens = estimateTokens(techOnlyPrompt);
  // Keep prompt compact well below 20K TPM
  assert.ok(allTokens < 400, `Expected compact all-category prompt (<400 tokens), got ${allTokens}`);
  assert.ok(techTokens < allTokens, "Selected-category prompt should be smaller than all-category prompt");
});
