import test from "node:test";
import assert from "node:assert/strict";
import { runFoundryAgent } from "../agent/ai.ts";
import { analyzeBatches } from "../backend/batches.ts";
import { analyzeSources } from "../backend/engine.ts";
import { loadFrameworks } from "../backend/frameworks.ts";
import { maskSources } from "../backend/privacy.ts";
import { formTitle, groundedTitle, projectTitle } from "../shared/titles.ts";

const frameworks = loadFrameworks();
process.env.AI_PROVIDER = "fake";

async function sample(text: string) {
  const { maskedSources: sources } = maskSources([{ id: "1", name: "Request", text }]);
  const batch = await analyzeBatches(sources, frameworks);
  const analysis = analyzeSources({
    sources, frameworks: batch.plans.map(p => p.framework), aiOutput: batch.rawOutput,
  });
  const title = projectTitle({ ...analysis, sources }, batch.titles);
  return { ...analysis, sources, title };
}

test("sample names cover all five workflows and mixed work", async () => {
  for (const [text, expected] of [
    ["Build a bakery booking website within 3 weeks.", "Bakery Booking Website"],
    ["I need a logo and packaging design for our new store.", "Logo & Packaging Design"],
    ["Promote our online course on social media.", "Online Course Campaign"],
    ["Edit three short Instagram reels with subtitles.", "Three Instagram Reels"],
    ["Write five SEO-friendly blog posts about AI for our website.", "AI Blog Posts"],
    ["Design a logo and build a booking website.", "Logo & Booking Website"],
  ] as const) {
    const project = await sample(text);
    assert.equal(project.title, expected);
    assert.equal(formTitle(project), expected + " Questions");
  }
});

test("form names keep the client or purpose after the word Questions", async () => {
  const project = await sample("We need a website for FreshBake Bakery.");
  assert.equal(project.title, "Website for FreshBake Bakery");
  assert.equal(formTitle(project), "Website Questions for FreshBake Bakery");
});

test("Foundry suggests a title in the extraction call and the name stays separate from quotes", async () => {
  const project = await sample("Build a booking website for FreshBake.");
  const result = await runFoundryAgent({
    maskedSources: project.sources,
    frameworks: frameworks.filter(f => f.category === "technology"),
    requestedCategories: ["technology"],
    invoke: async ({ prompt }) => {
      assert.match(prompt, /projectTitle/);
      return JSON.stringify({
        categories: ["technology"],
        projectTitle: "FreshBake Booking Website",
        points: [{ category: "technology", field: "goal", status: "confirmed", quote: "booking website" }],
      });
    },
  });
  const candidate = groundedTitle(result.rawOutput.projectTitle, project.sources);
  assert.equal(candidate, "FreshBake Booking Website");
  assert.equal(projectTitle(project, new Map([["technology", candidate]])), candidate);
  assert.equal(result.rawOutput.points.length, 1);
});

test("skip unsafe, missing or unsupported suggestions and keep form defaults brief", async () => {
  const project = await sample("Build a booking website. Contact client@example.com.");
  for (const name of [undefined, "[EMAIL_REDACTED] Website", "client@example.com", "Invented Bakery Website",
    "A very long title that should never reach the form", "New Project"]) {
    assert.equal(groundedTitle(name, project.sources), undefined);
  }
  assert.equal(formTitle({ ...project, title: "FreshBake Questions" }), "FreshBake Questions");
  assert.equal(formTitle({ ...project, title: "We need a booking website for customers in the next three weeks" }),
    "Booking Website Questions");
  assert.equal(formTitle({ title: "Project brief", categories: [], brief: [] }), "Project Questions");
});
