import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import CFB from "cfb";
import { Document, Packer, Paragraph } from "docx";
import { createApp } from "../backend/index.ts";
import { extract, type Upload } from "../agent/uploads/extract.ts";
import { batches } from "../backend/batches.ts";
import { buildAgentPrompt } from "../agent/ai.ts";
import { createPDF, createWord } from "../frontend/src/download.ts";
import { buildDraft } from "../frontend/src/draft.ts";
import type { AnalysisResult } from "../frontend/src/types.ts";

process.env.AI_PROVIDER = "fake";

function archive(entries: Record<string, string | Buffer>, type: "zip" | "cfb" = "zip"): Buffer {
  const container = CFB.utils.cfb_new();
  for (const [name, value] of Object.entries(entries)) {
    CFB.utils.cfb_add(container, name, Buffer.from(value));
  }
  return CFB.write(container, { type: "buffer", fileType: type });
}

test("Word paragraphs, ZIP paths, slide order and incomplete reads", async () => {
  const doc = await Packer.toBuffer(new Document({sections: [{children: [
    new Paragraph("A mobile app"), new Paragraph("We need it within 3 weeks"),
  ]}]}));
  const ppt = archive({
    "ppt/slides/slide1.xml": "<a:p><a:t>Second</a:t></a:p>",
    "ppt/slides/slide2.xml": "<a:p><a:t>First &amp; best</a:t></a:p>",
    "ppt/presentation.xml": '<p:presentation><p:sldId r:id="b"/><p:sldId r:id="a"/></p:presentation>',
    "ppt/_rels/presentation.xml.rels": '<Relationships><Relationship Id="a" Target="slides/slide1.xml"/><Relationship Id="b" Target="slides/slide2.xml"/></Relationships>',
  });
  const documents = await extract([{name: "project.zip", data: archive({
    "first/request.docx": doc, "second/request.docx": doc,
    "slides.pptx": ppt, "nested.zip": ppt, "bad.pdf": "invalid", "one.txt": "Keep me",
  })}]);
  assert.equal(documents.length, 6);
  const word = documents.find(f => f.name === "project.zip/first/request.docx")!;
  assert.equal(word.parts[1]?.label, "Paragraph 2");
  assert.match(word.parts[1]!.text, /3 weeks/);
  assert.equal(new Set(documents.map(f => f.id)).size, documents.length);
  assert.deepEqual(documents.find(f => f.name.endsWith(".pptx"))?.parts, [
    {label: "Slide 1", text: "First & best"}, {label: "Slide 2", text: "Second"},
  ]);
  assert.equal(documents.filter(f => f.warning).length, 2);
});

test("legacy presentation text atoms are decoded and marked for review", async () => {
  const text = Buffer.from("Create a landing page", "utf16le");
  const header = Buffer.alloc(8);
  header.writeUInt16LE(4000,2);
  header.writeUInt32LE(text.length,4);
  const [ppt] = await extract([{name: "slides.ppt", data: archive({
    "PowerPoint Document": Buffer.concat([header,text]),
  }, "cfb")}]);
  assert.equal(ppt?.parts[0]?.text, "Create a landing page");
  assert.match(ppt?.warning ?? "", /Legacy/);
});

test("unsupported, invalid, and unsafe entries are reported without content", async () => {
  const files = ["../unsafe.txt","bad.doc","test.exe","locked.pdf","bad.pptx","empty.txt"];
  const items = await extract(files.map(name => ({name,data: Buffer.from(" ")})));
  assert.equal(items.length, files.length);
  assert.ok(items.every(item => item.warning && !item.parts.length));
});

test("long batches retain all characters, without sending paths to the agent", () => {
  const input = { name: "private/email@example.test.txt", id: "1", text: "a long text ".repeat(2500), maskedCount: 0 };
  const groups = batches([input], false);
  assert.ok(groups.length > 1);
  assert.equal(groups.flat().map(s => s.text).join(""), input.text);
  for (const group of groups) {
    assert.ok(group.reduce((n,s) => n + s.text.length,0) <= 10000);
    assert.doesNotMatch(buildAgentPrompt({maskedSources:group,frameworks:[]}), /private|email@example/);
  }
});

test("folder upload to multi-source analysis to client draft", async () => {
  const server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const url = "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api/";
    const form = new FormData();
    form.append("files",new Blob(["I need a booking system within 3 weeks. user@example.com"]), "One/file.txt");
    form.append("files",new Blob(["Background. ".repeat(1000) + "Delivery within 5 weeks."]), "Two/file.txt");
    const response = await fetch(url + "upload", {method:"POST",body:form});
    assert.equal(response.status,200);
    const {documents} = await response.json() as {documents: Upload[]};
    assert.deepEqual(documents.map(d => d.name), ["One/file.txt","Two/file.txt"]);
    const sources = documents.map(d => ({id:d.id,name:d.name,text:d.parts[0]!.text}));
    const analysis = await fetch(url+"analyze",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({sources,documents:true})});
    assert.equal(analysis.status,200);
    const data = await analysis.json() as AnalysisResult;
    assert.doesNotMatch(JSON.stringify(data),/user@example/);
    const deadline = data.brief.find(b => b.field==="deadline")!;
    assert.equal(deadline.status,"unclear");
    assert.equal(deadline.quotes.length,2);
    assert.equal(deadline.quotes[1]?.sourceName,"Two/file.txt");
    const draft = buildDraft(data,"My website",{},{"technology:goal":"Book online"},{"technology:users":"Who will book?"},true);
    const text = JSON.stringify(draft);
    assert.match(text,/Book online/);
    assert.match(text,/Who will book/);
    assert.match(text,/Sample data/);
    assert.match(text,/Selected sources only/);
    assert.doesNotMatch(text,/technology:|file.txt|P1|maskedSources/);
  } finally {server.close();}
});

test("multi-page PDF and Word downloads retain the first and last edited lines", async () => {
  const draft = {
    title: "Booking portal",
    stamp: "Draft for review",
    sections: [{ heading: "What we will deliver", lines: Array.from({length: 90},(_,i) => "Edited deliverable number " + (i+1)) }],
  };
  const pdf = await createPDF(draft);
  const docx = await createWord(draft);
  const docs = await extract([
    { name: "project.pdf", data: new Uint8Array(await pdf.arrayBuffer()) },
    { name: "project.docx", data: new Uint8Array(await docx.arrayBuffer()) },
  ]);
  assert.ok(docs[0]!.parts.length > 1);
  for (const doc of docs) {
    const text = doc.parts.map(p => p.text).join(" ").replace(/\s+/g," ");
    assert.match(text,/Booking portal/);
    assert.match(text,/Edited deliverable number 1\b/);
    assert.match(text,/Edited deliverable number 90/);
  }
});

test("tabular specification PDF and Word exports include summary and status columns", async () => {
  const analysis: AnalysisResult = {
    workflows: [],
    maskedSources: [{ id: "s1", name: "Email", text: "Need a booking site", maskedCount: 0 }],
    warnings: [],
    categories: ["technology"],
    brief: [
      {
        fieldKey: "technology:goal",
        category: "technology",
        field: "goal",
        stage: "Communication",
        label: "Goal",
        priority: 1,
        status: "confirmed",
        displayValue: "booking site",
        quotes: [{ text: "booking site", sourceId: "s1", sourceName: "Email", status: "confirmed" }],
      },
      {
        fieldKey: "technology:deadline",
        category: "technology",
        field: "deadline",
        stage: "Requirement analysis",
        label: "Deadline",
        priority: 2,
        status: "unclear",
        displayValue: "ASAP (To be confirmed)",
        quotes: [{ text: "ASAP", sourceId: "s1", sourceName: "Email", status: "unclear" }],
      },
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
    checklist: [],
    questions: [
      {
        fieldKey: "technology:budget",
        category: "technology",
        field: "budget",
        priority: 2,
        text: "What is your budget?",
      },
    ],
    rejectedQuotes: [],
    updatedFields: [],
  };

  const draft = buildDraft(analysis, "Client Spec", { technology: "Technology" }, {}, {}, false);
  assert.deepEqual(draft.summary, {
    total: 3,
    confirmed: 1,
    toBeConfirmed: 1,
    missing: 1,
    readinessPct: 33,
  });
  assert.equal(draft.specTables?.[0]?.rows.length, 3);
  assert.equal(draft.specTables?.[0]?.rows[0]?.confirmed, "booking site");
  assert.equal(draft.specTables?.[0]?.rows[1]?.toBeConfirmed, "ASAP");
  assert.equal(draft.specTables?.[0]?.rows[2]?.missing, "Not provided yet");

  const [pdfBlob, docxBlob] = await Promise.all([createPDF(draft), createWord(draft)]);
  const docs = await extract([
    { name: "spec.pdf", data: new Uint8Array(await pdfBlob.arrayBuffer()) },
    { name: "spec.docx", data: new Uint8Array(await docxBlob.arrayBuffer()) },
  ]);
  for (const doc of docs) {
    const text = doc.parts.map((p) => p.text).join(" ").replace(/\s+/g, " ");
    assert.match(text, /Specification/);
    assert.match(text, /Confirmed/);
    assert.match(text, /To be confirmed/);
    assert.match(text, /Missing/);
    assert.match(text, /booking site/);
    assert.match(text, /ASAP/);
    assert.match(text, /Not provided yet/);
    assert.match(text, /What is your budget\?/);
  }
});
