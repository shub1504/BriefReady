import type { Draft } from "./draft.ts";
import type { Content } from "pdfmake/interfaces";

export async function createPDF(draft: Draft) {
  const [{ default: pdf }, { default: fonts }] = await Promise.all([
    import("pdfmake/build/pdfmake.js"), import("pdfmake/build/vfs_fonts.js"),
  ]);
  const content: Content[] = [
    { text: "BRIEFREADY     /     PROJECT BRIEF", characterSpacing: 1.5, color: "#387046", fontSize: 9, bold: true },
    { text: draft.title, fontSize: 27, bold: true, margin: [0, 12, 0, 4] },
    { text: draft.stamp, fontSize: 10, color: "#53635b" },
  ];
  for (const section of draft.sections) {
    content.push({ text: section.heading, style: "section" });
    for (const line of section.lines) content.push({ text: line, margin: [0, 3, 0, 3] });
  }
  const document = pdf.createPdf({
    pageSize: "A4", pageMargins: [48, 48, 48, 58],
    defaultStyle: { fontSize: 11, lineHeight: 1.28, color: "#192823" },
    styles: { section: { fontSize: 15, bold: true, color: "#31663e", margin: [0, 17, 0, 4] } },
    pageBreakBefore: (node, following) => node.style === "section" && following.length === 0,
    footer: (page, pages) => ({ text: "BriefReady     /     " + page + " of " + pages,
      alignment: "right", fontSize: 9, color: "#67736b", margin: [0, 18, 48, 0] }),
    content,
  }, undefined, undefined, fonts);
  return new Promise<Blob>(resolve => document.getBlob(resolve));
}

export async function createWord(draft: Draft) {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import("docx");
  const children = [
    new Paragraph({ children: [new TextRun({text: "BRIEFREADY    /    PROJECT BRIEF", color: "387046", bold: true, size: 19})] }),
    new Paragraph({ text: draft.title, heading: HeadingLevel.TITLE }),
    new Paragraph({ text: draft.stamp, spacing: { after: 220 } }),
  ];
  for (const section of draft.sections) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, keepNext: true,
      children: [new TextRun({ text: section.heading, bold: true, color: "31663E", size: 30 })] }));
    for (const line of section.lines) children.push(new Paragraph({ text: line, spacing: { after: 140 } }));
  }
  return Packer.toBlob(new Document({ title: draft.title, sections: [{ children }] }));
}

export async function download(draft: Draft, format: "pdf" | "docx") {
  const blob = await (format === "pdf" ? createPDF(draft) : createWord(draft));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = draft.title.replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 90) + " - Draft." + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
