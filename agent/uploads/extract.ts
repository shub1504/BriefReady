import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { extname } from "node:path";
import { buffer } from "node:stream/consumers";
import yauzl from "yauzl";
import { SaxesParser } from "saxes";
import CFB from "cfb";

type Part = { label: string; text: string };
export type Upload = { id: string; name: string; parts: Part[]; warning?: string };
export type InputFile = { name: string; data: Uint8Array };
const MB = 1024 * 1024;

class FileIssue extends Error {}
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new FileIssue(message);
}

function safePath(name: string) {
  return name.length <= 300 && !/[\0-\x1f:\\]/.test(name) &&
    name.split("/").every(part => part && part !== "." && part !== "..");
}

// Read entries sequentially. Charge both container and Office expansion to one budget.
async function archive(data: Buffer, budget: { left: number }, office: boolean) {
  check(data.readUInt16LE(0) === 0x4b50, "Expected a ZIP or Office document.");
  const zip = await yauzl.fromBufferPromise(data, { strictFileNames: true });
  const files = new Map<string, Buffer>();
  try {
    check(zip.entryCount <= (office ? 1500 : 200), "Too many archive entries.");
    for await (const entry of zip.eachEntry()) {
      const name = entry.fileName;
      if (name.endsWith("/")) continue;
      check(safePath(name) && !files.has(name) && (entry.externalFileAttributes >>> 28) !== 10,
        "Unsafe or duplicate archive path.");
      check(!entry.isEncrypted(), "Unlock the archive before uploading.");
      if (office && !/^(word\/document|ppt\/slides\/slide\d+|ppt\/presentation)\.xml$|^ppt\/_rels\/presentation\.xml\.rels$/.test(name)) continue;
      check(entry.uncompressedSize <= 12 * MB && entry.uncompressedSize <= budget.left,
        "Archive exceeds the expansion limit. Split it into smaller files.");
      check(office || files.size < 20, "A ZIP can contain up to 20 files.");
      budget.left -= entry.uncompressedSize;
      const bytes = await buffer(await zip.openReadStreamPromise(entry));
      check(bytes.length === entry.uncompressedSize, "Incomplete archive entry.");
      files.set(name, bytes);
    }
  } finally {
    zip.close();
  }
  return files;
}

function xml(bytes: Buffer) {
  const parser = new SaxesParser();
  parser.on("doctype", () => { throw new FileIssue("Unsupported XML declaration."); });
  const paragraphs: string[] = [];
  const order: string[] = [];
  const links = new Map<string, string>();
  let text = "";
  let reading = false;
  parser.on("opentag", tag => {
    if (tag.name === "w:t" || tag.name === "a:t") reading = true;
    if (/^(w|a):(br|tab)$/.test(tag.name)) text += " ";
    if (tag.name === "p:sldId") order.push(String(tag.attributes["r:id"]));
    if (tag.name === "Relationship") links.set(String(tag.attributes.Id), String(tag.attributes.Target));
  });
  parser.on("text", value => { if (reading) text += value; });
  parser.on("closetag", tag => {
    if (tag.name === "w:t" || tag.name === "a:t") reading = false;
    if (tag.name === "w:p" || tag.name === "a:p") {
      if (text.trim()) paragraphs.push(text.trim());
      text = "";
    }
  });
  parser.write(bytes.toString("utf8")).close();
  return { paragraphs, order, links };
}

// Legacy PowerPoint stores Unicode and single-byte text atoms in nested records.
function legacySlides(data: Buffer) {
  const stream = CFB.find(CFB.read(data, { type: "buffer" }), "PowerPoint Document");
  check(stream, "Save this presentation as PPTX and try again.");
  const bytes = Buffer.from(stream.content);
  const lines = new Set<string>();
  function visit(start: number, end: number, depth: number) {
    check(depth < 40, "Unsupported presentation structure.");
    for (let pos = start; pos + 8 <= end;) {
      const container = (bytes[pos]! & 15) === 15;
      const type = bytes.readUInt16LE(pos + 2);
      const size = bytes.readUInt32LE(pos + 4);
      pos += 8;
      check(pos + size <= end, "Damaged slide data. Save as PPTX and retry.");
      if (container) visit(pos, pos + size, depth + 1);
      else if (type === 4000 || type === 4008) {
        lines.add(bytes.toString(type === 4000 ? "utf16le" : "latin1", pos, pos + size).trim());
      }
      pos += size;
    }
  }
  visit(0, bytes.length, 0);
  return [...lines].join("\n");
}

async function readParts(name: string, data: Buffer, budget: { left: number }): Promise<Part[]> {
  const extension = extname(name).toLowerCase();
  if (extension === ".txt") {
    check(!data.includes(0), "Save this text file in UTF-8.");
    return [{ label: "", text: new TextDecoder("utf-8", { fatal: true }).decode(data) }];
  }
  if (extension === ".pdf") {
    check(data.subarray(0, 1024).includes("%PDF-"), "Invalid PDF header.");
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = getDocument({ data: Uint8Array.from(data), useSystemFonts: false, verbosity: 0 });
    try {
      const pdf = await task.promise;
      check(pdf.numPages <= 250, "Split PDFs longer than 250 pages.");
      const parts: Part[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const text = content.items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("");
        parts.push({ label: "Page " + i, text });
        page.cleanup();
      }
      return parts;
    } catch (error) {
      if (error instanceof Error && error.name === "PasswordException") throw new FileIssue("Unlock the PDF before uploading.");
      throw error;
    } finally { await task.destroy(); }
  }
  if (extension === ".docx" || extension === ".pptx") {
    const files = await archive(data, budget, true);
    if (extension === ".docx") {
      const body = files.get("word/document.xml");
      check(body, "This file is not a Word document.");
      const paragraphs = xml(body).paragraphs;
      return paragraphs.map((text, i) => ({ label: "Paragraph " + (i + 1), text }));
    }
    const slides = [...files.keys()].filter(path => path.startsWith("ppt/slides/"));
    slides.sort((a,b) => a.localeCompare(b, "en", { numeric: true }));
    const presentation = files.get("ppt/presentation.xml");
    const rels = files.get("ppt/_rels/presentation.xml.rels");
    if (presentation && rels) {
      const { links } = xml(rels);
      const sorted = xml(presentation).order.map(id => {
        const target = links.get(id) ?? "";
        return target.startsWith("/") ? target.slice(1) : "ppt/" + target;
      });
      if (sorted.length && sorted.every(path => files.has(path))) slides.splice(0, slides.length, ...sorted);
    }
    return slides.map((path, i) => ({ label: "Slide " + (i + 1), text: xml(files.get(path)!).paragraphs.join("\n") }));
  }
  if (extension === ".doc" || extension === ".ppt") {
    check(data.subarray(0, 8).toString("hex") === "d0cf11e0a1b11ae1", "Save as DOCX or PPTX and upload again.");
    if (extension === ".ppt") return [{ label: "Slide text", text: legacySlides(data) }];
    const WordExtractor = createRequire(import.meta.url)("word-extractor");
    const doc = await new WordExtractor().extract(data);
    return [{ label: "Document", text: doc.getBody() }];
  }
  throw new FileIssue(extension === ".zip" ? "Nested ZIP files are not supported." : "Unsupported file type.");
}

export async function extract(files: InputFile[]) {
  const result: Upload[] = [];
  const budget = { left: 40 * MB };
  let characters = 0;
  async function processFile({name, data}: InputFile, nested: boolean) {
    const item: Upload = { name, id: randomUUID(), parts: [] };
    try {
      check(safePath(name), "Invalid file path.");
      const bytes = Buffer.from(data);
      if (!nested && /\.zip$/i.test(name)) {
        const entries = await archive(bytes, budget, false);
        check(entries.size, "This archive is empty.");
        for (const [path, entry] of entries) await processFile({ name: name + "/" + path, data: entry }, true);
        return;
      }
      const parts = await readParts(name, bytes, budget);
      for (const part of parts) part.text = part.text.trim();
      const readable = parts.filter(p => p.text);
      check(readable.length, "No readable text. For scanned pages, run OCR first.");
      const size = readable.reduce((n, part) => n + part.text.length, 0);
      check(size + characters <= 500_000 && readable.length <= 3000, "Too much text to preview. Split the document.");
      characters += size;
      item.parts = readable;
      if (readable.length !== parts.length) {
        item.warning = "No readable text in " + parts.filter(p => !p.text).map(p => p.label).join(", ") + ". Scans may need OCR.";
      }
      if (/\.ppt$/i.test(name)) item.warning = "Legacy slide text may include notes or older edits. Review before using.";
    } catch (error) {
      item.warning = error instanceof FileIssue ? error.message : "Cannot read this file. Check the format, password or file integrity.";
    }
    result.push(item);
  }
  for (const file of files) await processFile(file, false);
  return result;
}
