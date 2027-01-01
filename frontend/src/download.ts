import type { Draft, SpecTable } from "./draft.ts";
import type { Content, TableCell } from "pdfmake/interfaces";

const COLORS = {
  cobalt: "#214BA6",
  navy: "#141F32",
  softInk: "#455266",
  muted: "#5C697C",
  border: "#D5DCE6",
  stageBg: "#EBF0FB",
  zebra: "#FAFBFD",
  successInk: "#176653",
  successBg: "#EFF9F5",
  amberInk: "#8E530E",
  amberBg: "#FFF8EC",
  missingInk: "#A93445",
  missingBg: "#FFF5F6",
};

function buildPdfSpecTable(table: SpecTable, showHeading: boolean): Content[] {
  const nodes: Content[] = [];
  if (showHeading) {
    nodes.push({ text: table.heading, style: "section" });
  }

  const body: TableCell[][] = [
    [
      { text: "Specification", style: "th" },
      { text: "Confirmed", style: "th" },
      { text: "To be confirmed", style: "th" },
      { text: "Missing", style: "th" },
    ],
  ];

  let lastStage = "";
  let rowIndex = 0;

  for (const row of table.rows) {
    if (row.stage && row.stage !== lastStage) {
      lastStage = row.stage;
      body.push([
        {
          text: row.stage.toUpperCase(),
          colSpan: 4,
          fillColor: COLORS.stageBg,
          color: COLORS.cobalt,
          bold: true,
          fontSize: 8.5,
          characterSpacing: 0.6,
          margin: [2, 3, 2, 3],
        },
        {},
        {},
        {},
      ]);
      rowIndex = 0;
    }

    const baseFill = rowIndex % 2 === 1 ? COLORS.zebra : "#FFFFFF";
    rowIndex += 1;

    body.push([
      {
        text: row.label,
        bold: true,
        fontSize: 9.5,
        color: COLORS.navy,
        fillColor: baseFill,
      },
      {
        text: row.confirmed || "—",
        fontSize: 9.5,
        color: row.confirmed ? COLORS.successInk : "#9AA5B4",
        fillColor: row.confirmed ? COLORS.successBg : baseFill,
      },
      {
        text: row.toBeConfirmed || "—",
        fontSize: 9.5,
        color: row.toBeConfirmed ? COLORS.amberInk : "#9AA5B4",
        fillColor: row.toBeConfirmed ? COLORS.amberBg : baseFill,
      },
      {
        text: row.missing || "—",
        fontSize: 9.5,
        color: row.missing ? COLORS.missingInk : "#9AA5B4",
        fillColor: row.missing ? COLORS.missingBg : baseFill,
      },
    ]);
  }

  nodes.push({
    margin: [0, showHeading ? 4 : 8, 0, 12],
    table: {
      headerRows: 1,
      widths: ["24%", "32%", "26%", "18%"],
      body,
    },
    layout: {
      hLineWidth: () => 0.6,
      vLineWidth: () => 0.6,
      hLineColor: () => COLORS.border,
      vLineColor: () => COLORS.border,
      paddingLeft: () => 7,
      paddingRight: () => 7,
      paddingTop: () => 6,
      paddingBottom: () => 6,
    },
  });

  return nodes;
}

export async function createPDF(draft: Draft) {
  const [{ default: pdf }, { default: fonts }] = await Promise.all([
    import("pdfmake/build/pdfmake.js"),
    import("pdfmake/build/vfs_fonts.js"),
  ]);

  const content: Content[] = [
    {
      text: "BRIEFREADY     /     PROJECT SPECIFICATION",
      characterSpacing: 1.4,
      color: COLORS.cobalt,
      fontSize: 8.5,
      bold: true,
    },
    { text: draft.title, fontSize: 24, bold: true, color: COLORS.navy, margin: [0, 10, 0, 4] },
    { text: draft.stamp, fontSize: 9.5, color: COLORS.muted, margin: [0, 0, 0, 2] },
  ];

  if (draft.categories?.length) {
    content.push({
      text: `Categories: ${draft.categories.join("  ·  ")}`,
      fontSize: 9.5,
      color: COLORS.softInk,
      margin: [0, 2, 0, 10],
    });
  }

  if (draft.summary) {
    const s = draft.summary;
    content.push({
      margin: [0, 6, 0, 14],
      table: {
        widths: ["*", "*", "*", "*", "*"],
        body: [
          [
            { text: [{ text: `${s.total}\n`, fontSize: 15, bold: true, color: COLORS.navy }, { text: "Total items", fontSize: 8, color: COLORS.muted }], fillColor: COLORS.zebra, alignment: "center" },
            { text: [{ text: `${s.confirmed}\n`, fontSize: 15, bold: true, color: COLORS.successInk }, { text: "Confirmed", fontSize: 8, color: COLORS.successInk }], fillColor: COLORS.successBg, alignment: "center" },
            { text: [{ text: `${s.toBeConfirmed}\n`, fontSize: 15, bold: true, color: COLORS.amberInk }, { text: "To be confirmed", fontSize: 8, color: COLORS.amberInk }], fillColor: COLORS.amberBg, alignment: "center" },
            { text: [{ text: `${s.missing}\n`, fontSize: 15, bold: true, color: COLORS.missingInk }, { text: "Missing", fontSize: 8, color: COLORS.missingInk }], fillColor: COLORS.missingBg, alignment: "center" },
            { text: [{ text: `${s.readinessPct}%\n`, fontSize: 15, bold: true, color: COLORS.cobalt }, { text: "Readiness", fontSize: 8, color: COLORS.cobalt }], fillColor: COLORS.stageBg, alignment: "center" },
          ],
        ],
      },
      layout: {
        hLineWidth: () => 0.6,
        vLineWidth: () => 0.6,
        hLineColor: () => COLORS.border,
        vLineColor: () => COLORS.border,
        paddingTop: () => 8,
        paddingBottom: () => 8,
      },
    });
  }

  if (draft.specTables?.length) {
    content.push({ text: "Specification", style: "section", margin: [0, 4, 0, 2] });
    for (const table of draft.specTables) {
      content.push(...buildPdfSpecTable(table, draft.specTables.length > 1));
    }

    if (draft.questionGroups?.length) {
      content.push({ text: "Open questions for confirmation", style: "section" });
      for (const group of draft.questionGroups) {
        content.push({
          text: group.heading,
          bold: true,
          fontSize: 10.5,
          color: COLORS.navy,
          margin: [0, 8, 0, 4],
        });
        content.push({
          table: {
            widths: [24, "*"],
            body: group.items.map((item, idx) => [
              {
                text: String(item.number),
                alignment: "center",
                bold: true,
                fontSize: 9.5,
                color: COLORS.cobalt,
                fillColor: idx % 2 === 1 ? COLORS.zebra : "#FFFFFF",
              },
              {
                text: item.text,
                fontSize: 9.5,
                color: COLORS.navy,
                fillColor: idx % 2 === 1 ? COLORS.zebra : "#FFFFFF",
              },
            ]),
          },
          layout: {
            hLineWidth: () => 0.5,
            vLineWidth: () => 0.5,
            hLineColor: () => COLORS.border,
            vLineColor: () => COLORS.border,
            paddingLeft: () => 7,
            paddingRight: () => 7,
            paddingTop: () => 6,
            paddingBottom: () => 6,
          },
          margin: [0, 0, 0, 6],
        });
      }
    }

    content.push({
      margin: [0, 18, 0, 0],
      table: {
        widths: ["*", "*"],
        body: [
          [
            {
              text: [
                { text: "Prepared by\n\n", fontSize: 8.5, color: COLORS.muted, bold: true },
                { text: "______________________________\n", color: COLORS.border },
                { text: "Name & Date", fontSize: 8, color: COLORS.muted },
              ],
            },
            {
              text: [
                { text: "Client sign-off\n\n", fontSize: 8.5, color: COLORS.muted, bold: true },
                { text: "______________________________\n", color: COLORS.border },
                { text: "Name & Date", fontSize: 8, color: COLORS.muted },
              ],
            },
          ],
        ],
      },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
        hLineColor: () => COLORS.border,
        vLineColor: () => COLORS.border,
        paddingLeft: () => 10,
        paddingRight: () => 10,
        paddingTop: () => 8,
        paddingBottom: () => 8,
      },
    });
  } else {
    // Fallback for narrative-only draft objects (e.g. unit tests passing plain sections)
    for (const section of draft.sections) {
      content.push({ text: section.heading, style: "section" });
      for (const line of section.lines) content.push({ text: line, margin: [0, 3, 0, 3] });
    }
  }

  const document = pdf.createPdf(
    {
      pageSize: "A4",
      pageMargins: [40, 42, 40, 52],
      defaultStyle: { fontSize: 10.5, lineHeight: 1.28, color: COLORS.navy },
      styles: {
        section: { fontSize: 13.5, bold: true, color: COLORS.cobalt, margin: [0, 14, 0, 4] },
        th: { fontSize: 9, bold: true, color: "#FFFFFF", fillColor: COLORS.cobalt },
      },
      pageBreakBefore: (node, following) => node.style === "section" && following.length === 0,
      footer: (page, pages) => ({
        text: "BriefReady  ·  Project Specification     /     Page " + page + " of " + pages,
        alignment: "right",
        fontSize: 8.5,
        color: COLORS.muted,
        margin: [0, 16, 40, 0],
      }),
      content,
    },
    undefined,
    undefined,
    fonts,
  );
  return new Promise<Blob>((resolve) => document.getBlob(resolve));
}

export async function createWord(draft: Draft) {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    HeadingLevel,
    Packer,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import("docx");

  const border = { style: BorderStyle.SINGLE, size: 4, color: "D5DCE6" };
  const borders = { top: border, bottom: border, left: border, right: border };
  const cellPad = { top: 100, bottom: 100, left: 120, right: 120 };

  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [
    new Paragraph({
      children: [
        new TextRun({
          text: "BRIEFREADY    /    PROJECT SPECIFICATION",
          color: "214BA6",
          bold: true,
          size: 18,
        }),
      ],
    }),
    new Paragraph({ text: draft.title, heading: HeadingLevel.TITLE }),
    new Paragraph({
      children: [new TextRun({ text: draft.stamp, color: "5C697C", size: 20 })],
      spacing: { after: draft.categories?.length ? 60 : 180 },
    }),
  ];

  if (draft.categories?.length) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `Categories: ${draft.categories.join("  ·  ")}`,
            color: "455266",
            size: 20,
          }),
        ],
        spacing: { after: 180 },
      }),
    );
  }

  if (draft.summary) {
    const s = draft.summary;
    const kpi = (value: string, label: string, color: string, fill: string) =>
      new TableCell({
        width: { size: 20, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.CLEAR, color: "auto", fill },
        borders,
        margins: cellPad,
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: value, bold: true, color, size: 30 })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: label, color, size: 16 })],
          }),
        ],
      });

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              kpi(String(s.total), "Total items", "141F32", "FAFBFD"),
              kpi(String(s.confirmed), "Confirmed", "176653", "EFF9F5"),
              kpi(String(s.toBeConfirmed), "To be confirmed", "8E530E", "FFF8EC"),
              kpi(String(s.missing), "Missing", "A93445", "FFF5F6"),
              kpi(`${s.readinessPct}%`, "Readiness", "214BA6", "EBF0FB"),
            ],
          }),
        ],
      }),
    );
    children.push(new Paragraph({ text: "", spacing: { after: 140 } }));
  }

  if (draft.specTables?.length) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        keepNext: true,
        children: [new TextRun({ text: "Specification", bold: true, color: "214BA6", size: 28 })],
        spacing: { after: 100 },
      }),
    );

    const headerCell = (label: string, widthPct: number) =>
      new TableCell({
        width: { size: widthPct, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.CLEAR, color: "auto", fill: "214BA6" },
        borders,
        margins: cellPad,
        children: [
          new Paragraph({
            children: [new TextRun({ text: label, bold: true, color: "FFFFFF", size: 19 })],
          }),
        ],
      });

    for (const specTable of draft.specTables) {
      if (draft.specTables.length > 1) {
        children.push(
          new Paragraph({
            keepNext: true,
            spacing: { before: 140, after: 80 },
            children: [
              new TextRun({ text: specTable.heading, bold: true, color: "141F32", size: 23 }),
            ],
          }),
        );
      }

      const rows: InstanceType<typeof TableRow>[] = [
        new TableRow({
          tableHeader: true,
          children: [
            headerCell("Specification", 24),
            headerCell("Confirmed", 32),
            headerCell("To be confirmed", 26),
            headerCell("Missing", 18),
          ],
        }),
      ];

      let lastStage = "";
      let idx = 0;

      for (const row of specTable.rows) {
        if (row.stage && row.stage !== lastStage) {
          lastStage = row.stage;
          rows.push(
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 4,
                  shading: { type: ShadingType.CLEAR, color: "auto", fill: "EBF0FB" },
                  borders,
                  margins: { top: 70, bottom: 70, left: 120, right: 120 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: row.stage.toUpperCase(),
                          bold: true,
                          color: "214BA6",
                          size: 17,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          );
          idx = 0;
        }

        const baseFill = idx % 2 === 1 ? "FAFBFD" : "FFFFFF";
        idx += 1;

        rows.push(
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                width: { size: 24, type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, color: "auto", fill: baseFill },
                borders,
                margins: cellPad,
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: row.label, bold: true, color: "141F32", size: 19 })],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 32, type: WidthType.PERCENTAGE },
                shading: {
                  type: ShadingType.CLEAR,
                  color: "auto",
                  fill: row.confirmed ? "EFF9F5" : baseFill,
                },
                borders,
                margins: cellPad,
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: row.confirmed || "—",
                        color: row.confirmed ? "176653" : "9AA5B4",
                        size: 19,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 26, type: WidthType.PERCENTAGE },
                shading: {
                  type: ShadingType.CLEAR,
                  color: "auto",
                  fill: row.toBeConfirmed ? "FFF8EC" : baseFill,
                },
                borders,
                margins: cellPad,
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: row.toBeConfirmed || "—",
                        color: row.toBeConfirmed ? "8E530E" : "9AA5B4",
                        size: 19,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 18, type: WidthType.PERCENTAGE },
                shading: {
                  type: ShadingType.CLEAR,
                  color: "auto",
                  fill: row.missing ? "FFF5F6" : baseFill,
                },
                borders,
                margins: cellPad,
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: row.missing || "—",
                        color: row.missing ? "A93445" : "9AA5B4",
                        size: 19,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        );
      }

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows,
        }),
      );
      children.push(new Paragraph({ text: "", spacing: { after: 140 } }));
    }

    if (draft.questionGroups?.length) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          keepNext: true,
          children: [
            new TextRun({
              text: "Open questions for confirmation",
              bold: true,
              color: "214BA6",
              size: 28,
            }),
          ],
          spacing: { before: 160, after: 80 },
        }),
      );

      for (const group of draft.questionGroups) {
        children.push(
          new Paragraph({
            keepNext: true,
            spacing: { before: 100, after: 60 },
            children: [new TextRun({ text: group.heading, bold: true, color: "141F32", size: 22 })],
          }),
        );
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: group.items.map(
              (item, i) =>
                new TableRow({
                  cantSplit: true,
                  children: [
                    new TableCell({
                      width: { size: 8, type: WidthType.PERCENTAGE },
                      shading: {
                        type: ShadingType.CLEAR,
                        color: "auto",
                        fill: i % 2 === 1 ? "FAFBFD" : "FFFFFF",
                      },
                      borders,
                      margins: cellPad,
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          children: [
                            new TextRun({
                              text: String(item.number),
                              bold: true,
                              color: "214BA6",
                              size: 19,
                            }),
                          ],
                        }),
                      ],
                    }),
                    new TableCell({
                      width: { size: 92, type: WidthType.PERCENTAGE },
                      shading: {
                        type: ShadingType.CLEAR,
                        color: "auto",
                        fill: i % 2 === 1 ? "FAFBFD" : "FFFFFF",
                      },
                      borders,
                      margins: cellPad,
                      children: [
                        new Paragraph({
                          children: [new TextRun({ text: item.text, color: "141F32", size: 19 })],
                        }),
                      ],
                    }),
                  ],
                }),
            ),
          }),
        );
      }
    }

    children.push(new Paragraph({ text: "", spacing: { after: 220 } }));
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders,
                margins: cellPad,
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: "Prepared by", bold: true, color: "5C697C", size: 17 })],
                    spacing: { after: 260 },
                  }),
                  new Paragraph({
                    children: [new TextRun({ text: "Name & Date", color: "5C697C", size: 16 })],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                borders,
                margins: cellPad,
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: "Client sign-off", bold: true, color: "5C697C", size: 17 })],
                    spacing: { after: 260 },
                  }),
                  new Paragraph({
                    children: [new TextRun({ text: "Name & Date", color: "5C697C", size: 16 })],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    );
  } else {
    for (const section of draft.sections) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          keepNext: true,
          children: [
            new TextRun({ text: section.heading, bold: true, color: "214BA6", size: 30 }),
          ],
        }),
      );
      for (const line of section.lines) {
        children.push(new Paragraph({ text: line, spacing: { after: 140 } }));
      }
    }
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
