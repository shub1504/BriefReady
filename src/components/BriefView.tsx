import { useState } from "react";
import type { BriefItem, VerifiedQuote } from "../types.ts";

type Props = {
  brief: BriefItem[];
  edits: Record<string, string>;
  onEdit: (fieldKey: string, value: string) => void;
  onSelectQuote: (quote: VerifiedQuote) => void;
};

const STATUS_LABELS: Record<BriefItem["status"], string> = {
  confirmed: "Confirmed",
  unclear: "Unclear — To be confirmed",
  missing: "Missing — To be confirmed",
};

function formatBriefText(brief: BriefItem[], edits: Record<string, string>): string {
  const byStage = new Map<string, BriefItem[]>();
  for (const item of brief) {
    const list = byStage.get(item.stage) ?? [];
    list.push(item);
    byStage.set(item.stage, list);
  }

  const lines: string[] = ["BriefReady Draft Brief", ""];
  for (const [stage, items] of byStage.entries()) {
    lines.push(`## ${stage}`);
    for (const item of items) {
      const val = edits[item.fieldKey] ?? item.displayValue;
      const editedTag = edits[item.fieldKey] !== undefined ? " [Edited]" : "";
      lines.push(`- ${item.label}: ${val} (${STATUS_LABELS[item.status]})${editedTag}`);
    }
    lines.push("");
  }
  return lines.join("\n").trim();
}

export function BriefView({ brief, edits, onEdit, onSelectQuote }: Props) {
  const [copied, setCopied] = useState(false);

  const stageOrder: string[] = [];
  const grouped = new Map<string, BriefItem[]>();
  for (const item of brief) {
    if (!grouped.has(item.stage)) {
      stageOrder.push(item.stage);
      grouped.set(item.stage, []);
    }
    grouped.get(item.stage)!.push(item);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(formatBriefText(brief, edits));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="brief-heading">
      <div className="panel-header">
        <h2 id="brief-heading">Draft Brief</h2>
        <button type="button" className="btn-secondary btn-sm" onClick={handleCopy}>
          {copied ? "Copied!" : "Copy Brief"}
        </button>
      </div>

      {stageOrder.map((stage) => (
        <div key={stage} className="stage-group">
          <h3 className="stage-title">{stage}</h3>
          <div className="brief-list">
            {grouped.get(stage)!.map((item) => {
              const isEdited = edits[item.fieldKey] !== undefined;
              const value = edits[item.fieldKey] ?? item.displayValue;
              const confirmedQuotes = item.quotes.filter((q) => q.status !== "unclear");
              const unclearQuotes = item.quotes.filter((q) => q.status === "unclear");

              return (
                <article key={item.fieldKey} className={`brief-card status-${item.status}`}>
                  <div className="brief-card-top">
                    <div className="brief-label-row">
                      <label htmlFor={`brief-${item.fieldKey}`} className="brief-label">
                        {item.label}
                      </label>
                      <span className="priority-pill">P{item.priority}</span>
                    </div>
                    <div className="badge-row">
                      {isEdited && <span className="badge badge-edited">Edited</span>}
                      <span className={`badge badge-${item.status}`}>{STATUS_LABELS[item.status]}</span>
                    </div>
                  </div>

                  <input
                    id={`brief-${item.fieldKey}`}
                    type="text"
                    className="editable-input"
                    value={value}
                    onChange={(e) => onEdit(item.fieldKey, e.target.value)}
                  />

                  {confirmedQuotes.length > 0 && (
                    <div className="quote-section">
                      <div className="quote-group-label">Confirmed quote(s):</div>
                      <ul className="quote-list">
                        {confirmedQuotes.map((q, i) => (
                          <li key={`${item.fieldKey}-c-${i}`}>
                            <button
                              type="button"
                              className="quote-chip quote-chip-confirmed"
                              onClick={() => onSelectQuote(q)}
                            >
                              “{q.text}” <span className="quote-source">· {q.sourceName}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {unclearQuotes.length > 0 && (
                    <div className="quote-section">
                      <div className="quote-group-label">Unclear — To be confirmed:</div>
                      <ul className="quote-list">
                        {unclearQuotes.map((q, i) => (
                          <li key={`${item.fieldKey}-u-${i}`}>
                            <button
                              type="button"
                              className="quote-chip quote-chip-unclear"
                              onClick={() => onSelectQuote(q)}
                            >
                              “{q.text}” <span className="quote-source">· {q.sourceName}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
