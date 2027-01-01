import test from "node:test";
import assert from "node:assert/strict";
import { analyzeBatches } from "../backend/batches.ts";
import { analyzeSources } from "../backend/engine.ts";
import { loadFrameworks } from "../backend/frameworks.ts";
import { maskSources } from "../backend/privacy.ts";
import { planWorkflows, workflowReport } from "../backend/workflows.ts";
import { buildAgentPrompt } from "../agent/ai.ts";

process.env.AI_PROVIDER = "fake";
const frameworks = loadFrameworks();

async function run(input: string[], selected?: string[]) {
  const sources = input.map((text,i) => ({ text, id: String(i), name: "File " + i }));
  const { maskedSources } = maskSources(sources);
  const batch = await analyzeBatches(maskedSources,frameworks,selected);
  const result = analyzeSources({ sources, frameworks: batch.plans.map(p => p.framework), aiOutput: batch.rawOutput });
  return { ...result, flows: workflowReport(batch.plans, result) };
}

const examples = [
  ["technology","A web app to book appointments. Integrate Stripe. Hosting: Azure", "hosting", "Azure"],
  ["creative-design","Design a logo in SVG with two revisions.", "revisions", "two revisions"],
  ["marketing","Promote our course on LinkedIn. Get 250 leads with weekly reports.","target","250 leads"],
  ["media-production","Edit three Instagram reels with English subtitles in SRT format.", "subtitle_format", "SRT"],
  ["writing-content","Write five SEO-friendly blog posts for our website. Use a conversational tone and 800 words per post.","length","800 words"],
] as const;

for (const [category, input, field, expected] of examples) {
  test(category + " collects evidence and orders applicable stages", async () => {
    const result = await run([input]);
    assert.deepEqual(result.categories,[category]);
    const [flow] = result.flows;
    assert.equal(flow!.via,"detected");
    assert.equal(flow!.next, result.questions[0]?.fieldKey);
    assert.deepEqual(flow!.stages.flatMap(s => s.fields),result.brief.map(f => f.fieldKey));
    assert.equal(flow!.blockers,result.questions.filter(q => q.priority === 1).length);
    const found = result.brief.find(f => f.field === field)!;
    assert.equal(found.displayValue,expected);
    assert.equal(found.status,"confirmed");
    assert.equal(found.quotes[0]?.sourceId,"0");
    assert.ok(!result.questions.some(q => q.field === field));
    assert.ok(flow!.stages.every(s => s.goal && s.fields.length > 0));
  });
}

test("routes separate dates in one sentence and prevents unrelated fields leaking between files", async () => {
  const result = await run(["A logo within 2 weeks and a website within 5 weeks.", "A video with subtitles within 4 weeks."]);
  const deadlines = Object.fromEntries(result.brief.filter(f => f.field === "deadline").map(f => [f.category,f.displayValue]));
  assert.deepEqual(deadlines, { "creative-design":"within 2 weeks", technology:"within 5 weeks", "media-production":"within 4 weeks" });
  assert.ok(!result.brief.some(f => f.field === "sizes"));
  assert.ok(result.brief.some(f => f.field === "subtitle_language"));
  assert.equal(result.flows.length,3);
});

test("unknown messages stay empty, user-selected categories override detection", async () => {
  assert.equal((await run(["How are you?"])).flows.length,0);
  const result = await run(["A website. Budget: 2000"],["marketing"]);
  assert.deepEqual(result.categories,["marketing"]);
  assert.equal(result.flows[0]!.via,"selected");
  assert.equal(result.brief.find(f => f.field === "budget")?.displayValue,"2000");
});

test("conditional paths honor exclusions and selected fields in the live extraction prompt", async () => {
  const result = await run(["Edit videos. No filming and no subtitles."]);
  assert.ok(!result.brief.some(f => ["location","subtitle_language","crew"].includes(f.field)));
  const writing = await run(["Write articles and publish them to WordPress. No SEO."]);
  assert.ok(writing.brief.some(f => f.field === "site_access"));
  assert.ok(!writing.brief.some(f => f.field === "seo_keywords"));
  const [plan] = planWorkflows([{id:"1",name:"private.txt",text:"Film a video on site",maskedCount:0}], frameworks);
  const prompt = buildAgentPrompt({maskedSources:plan!.sources, frameworks:[plan!.framework], requestedCategories:["media-production"]});
  assert.match(prompt,/shoot_dates/);
  assert.doesNotMatch(prompt,/subtitle_format|technology|private.txt/);
  assert.ok(prompt.indexOf("Footage —") < prompt.indexOf("Edit —"));
});

test("a follow-up slide inherits the document category and common project notes are shared", async () => {
  const make = (id:string,text:string) => ({id,text,name:"Slides",maskedCount:0});
  const plans = planWorkflows([
    make("12345678-1111-1111-1111-123456789abc-1","A logo"),
    make("12345678-1111-1111-1111-123456789abc-2","Sizes: A3"),
    make("video","Edit two videos"),
    make("summary","Overall budget 3000"),
  ],frameworks);
  assert.ok(plans.every(p => p.sources.some(s => s.id === "summary")));
  assert.ok(plans.find(p => p.framework.category === "creative-design")!.framework.fields.some(f => f.id === "sizes"));
  assert.ok(!plans.find(p => p.framework.category === "media-production")!.sources.some(s => s.text.includes("A3")));
});

test("video editing brief with owned logo detects only media-production and skips shoot logistics", async () => {
  const brief = `Client Brief: Video Editing Project
Client: Udaan College Fest Committee (fictional)
We have recorded footage from our college cultural festival and need an editor to turn it into a short highlights video. All filming has already been completed; this request is for editing only.
We will provide approximately 90 minutes of raw footage. We also have our fest logo and a short list of moments we would like included.
Please create one horizontal highlights video between two and three minutes long for YouTube and one vertical cut of approximately 30 seconds for Instagram Reels.
Some clips include spoken introductions; we are unsure whether subtitles are needed.
Our estimated budget is ₹8,000–₹12,000 and we want final videos by 20 February 2027.`;

  const result = await run([brief]);
  assert.deepEqual(result.categories, ["media-production"]);
  assert.ok(!result.brief.some(f => ["location", "shoot_dates", "crew"].includes(f.field)));
  assert.ok(result.brief.some(f => f.field === "duration"));
  assert.ok(result.brief.some(f => f.field === "platform"));
  assert.ok(result.brief.some(f => f.field === "subtitle_language"));
});

test("dominant single-service brief drops a lone passive incidental mention from another category", () => {
  const text = [
    "We need a full website redesign with a customer portal and booking dashboard.",
    "The web app should let users view schedules inside the dashboard.",
    "We already have a SaaS backend API and want this portal launched in May.",
    "Please send a PDF summary of our brochure later if helpful.",
  ].join(" ");
  const plans = planWorkflows([{ id: "1", name: "req", text, maskedCount: 0 }], frameworks);
  assert.deepEqual(plans.map(p => p.framework.category), ["technology"]);

  // Genuine short mixed request with action verbs keeps both categories
  const mixed = planWorkflows(
    [{ id: "2", name: "mix", text: "Design a logo and build a booking website.", maskedCount: 0 }],
    frameworks,
  );
  assert.deepEqual(mixed.map(p => p.framework.category).sort(), ["creative-design", "technology"]);
});
