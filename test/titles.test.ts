import test from "node:test";
import assert from "node:assert/strict";
import { runFoundryAgent } from "../agent/ai.ts";
import { analyzeBatches } from "../backend/batches.ts";
import { analyzeSources } from "../backend/engine.ts";
import { loadFrameworks } from "../backend/frameworks.ts";
import { maskSources } from "../backend/privacy.ts";
import {
  ensureUniqueProjectTitle,
  extractExplicitTitle,
  formTitle,
  groundedTitle,
  projectTitle,
} from "../shared/titles.ts";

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

test("multi-category titles stay specific, stems pass grounding, and generic titles are rejected", async () => {
  // 3-category request should combine deliverable names rather than "Design & Technology & Writing"
  const mixed = await sample(
    "Design a logo in SVG. Build a booking website where customers pay online. Write five SEO blog posts about AI.",
  );
  assert.doesNotMatch(mixed.title, /^Design & Technology & Writing$/i);
  assert.ok(mixed.title.includes("Logo") || mixed.title.includes("Booking"));

  // Singular/plural & stem match for live Foundry titles
  const src = [{ text: "Customers can book appointments and place orders online." }];
  assert.equal(groundedTitle("Appointment Booking Website", src), "Appointment Booking Website");
  assert.equal(groundedTitle("Online Ordering System", src), "Online Ordering System");

  // Generic category names are rejected so they never override specific deliverables
  for (const generic of ["Technology Project", "Creative Design", "Design & Technology & Writing", "Video"]) {
    assert.equal(groundedTitle(generic, src), undefined);
  }
});

test("explicit titles inside documents or pasted briefs take priority", async () => {
  assert.equal(
    extractExplicitTitle([{ text: "Project Name: Harbor Cafe Relaunch\nWe need a site and logo." }]),
    "Harbor Cafe Relaunch",
  );
  assert.equal(
    extractExplicitTitle([{ text: "Subject: Re: Q2 Dental Clinic Launch\nHi team, please help." }]),
    "Q2 Dental Clinic Launch",
  );
  assert.equal(
    extractExplicitTitle([{ text: "# Meadow Bakery Website\nNeed online orders by June." }]),
    "Meadow Bakery Website",
  );
  assert.equal(
    extractExplicitTitle([{ text: "Sunrise Studio Brand & Store\nWe are opening next month." }]),
    "Sunrise Studio Brand & Store",
  );
  // Generic headers and contact-info headings must be skipped
  assert.equal(
    extractExplicitTitle([{ text: "Project Brief\nWe need a website for FreshBake." }]),
    undefined,
  );
  assert.equal(
    extractExplicitTitle([{ text: "Title: [EMAIL_REDACTED] website" }]),
    undefined,
  );

  const titled = await sample("Project Name: Harbor Cafe Relaunch\nDesign a logo, build a website, and write blog posts.");
  assert.equal(titled.title, "Harbor Cafe Relaunch");
});

test("multi-category brief without explicit title generates smart work name, never category labels", () => {
  const title = projectTitle({
    categories: ["creative-design", "technology", "writing-content"],
    brief: [],
    sources: [
      {
        text: "Our yoga studio wants a fresh visual identity, a class booking site, and weekly newsletters.",
      },
    ],
  });
  assert.doesNotMatch(title, /Creative Design|Technology Project|Content Writing/i);
  assert.match(title, /Yoga Studio/i);
  assert.match(title, /Booking Site|Branding|Newsletters/i);
});

test("ensureUniqueProjectTitle prevents duplicate project names", () => {
  assert.equal(ensureUniqueProjectTitle("Booking Website", []), "Booking Website");
  assert.equal(
    ensureUniqueProjectTitle("Booking Website", ["Booking Website"], "FreshBake"),
    "Booking Website — FreshBake",
  );
  assert.equal(
    ensureUniqueProjectTitle("Booking Website", ["booking website"]),
    "Booking Website (2)",
  );
  assert.equal(
    ensureUniqueProjectTitle("Booking Website", ["Booking Website", "Booking Website (2)"]),
    "Booking Website (3)",
  );
});
