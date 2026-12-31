import { useState } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import type { BriefItem, VerifiedQuote } from "../types.ts";

type Props = {
  brief: BriefItem[];
  filter: BriefItem["status"] | "all";
  setFilter: (value: BriefItem["status"] | "all") => void;
  categoryLabels: Record<string, string>;
  edits: Record<string, string>;
  updatedFields?: string[];
  onEdit: (fieldKey: string, value: string) => void;
  onSelectQuote: (quote: VerifiedQuote) => void;
};

const STATUS_LABELS: Record<BriefItem["status"], string> = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
};

function formatBriefText(
  brief: BriefItem[],
  categoryLabels: Record<string, string>,
  edits: Record<string, string>,
): string {
  const byGroup = new Map<string, BriefItem[]>();
  const multiCat = new Set(brief.map((b) => b.category)).size > 1;
  for (const item of brief) {
    const groupTitle = multiCat
      ? `${categoryLabels[item.category] ?? item.category} — ${item.stage}`
      : item.stage;
    const list = byGroup.get(groupTitle) ?? [];
    list.push(item);
    byGroup.set(groupTitle, list);
  }

  const lines: string[] = ["BriefReady Draft Brief", ""];
  for (const [groupTitle, items] of byGroup.entries()) {
    lines.push(`## ${groupTitle}`);
    for (const item of items) {
      const val = edits[item.fieldKey] ?? item.displayValue;
      const editedTag = edits[item.fieldKey] !== undefined ? " [Edited]" : "";
      lines.push(`- ${item.label}: ${val} (${STATUS_LABELS[item.status]})${editedTag}`);
    }
    lines.push("");
  }
  return lines.join("\n").trim();
}

export function BriefView({
  filter,
  setFilter,
  brief,
  categoryLabels,
  edits,
  updatedFields = [],
  onEdit,
  onSelectQuote,
}: Props) {
  const [copied, setCopied] = useState(false);
  const counts = { confirmed: 0, unclear: 0, missing: 0 };
  for (const item of brief) counts[item.status]++;
  const statuses = Object.keys(counts) as BriefItem["status"][];
  const updatedSet = new Set(updatedFields);

  const multiCat = new Set(brief.map((b) => b.category)).size > 1;
  const stageOrder: string[] = [];
  const grouped = new Map<string, BriefItem[]>();
  for (const item of brief) {
    if (filter !== "all" && item.status !== filter) continue;
    const groupTitle = multiCat
      ? `${categoryLabels[item.category] ?? item.category} — ${item.stage}`
      : item.stage;
    if (!grouped.has(groupTitle)) {
      stageOrder.push(groupTitle);
      grouped.set(groupTitle, []);
    }
    grouped.get(groupTitle)!.push(item);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(formatBriefText(brief, categoryLabels, edits));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="brief-heading">
      <div className="panel-header">
        <h2 id="brief-heading">Draft brief</h2>
        <button type="button" className="btn-secondary btn-sm" onClick={handleCopy}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
          <span>{copied ? "Copied!" : "Copy brief"}</span>
        </button>
      </div>

      <div className="summary" role="group" aria-label="Brief status">
        <div className="summary-bar" aria-hidden="true">
          {statuses
            .filter((status) => counts[status] > 0)
            .map((status) => (
              <span key={status} className={`badge-${status}`} style={{ flex: counts[status] }} />
            ))}
        </div>
        <div className="summary-labels">
          <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
            All {brief.length}
          </button>
          {statuses.map((status) => (
            <button
              type="button"
              key={status}
              aria-pressed={filter === status}
              onClick={() => setFilter(status)}
            >
              <span className={`badge-${status}`}>
                {counts[status]} {STATUS_LABELS[status]}
              </span>
            </button>
          ))}
        </div>
      </div>
      {!stageOrder.length && <p className="muted-copy">No fields match this filter.</p>}
      {stageOrder.map((stage) => (
        <details open key={stage} className="stage-group">
          <summary className="stage-title">
            {stage} · {grouped.get(stage)!.length}
          </summary>
          <div className="brief-list">
            {grouped.get(stage)!.map((item) => {
              const isEdited = edits[item.fieldKey] !== undefined;
              const isAutoUpdated = updatedSet.has(item.fieldKey);
              const value = edits[item.fieldKey] ?? item.displayValue;
              const confirmedQuotes = item.quotes.filter((q) => q.status !== "unclear");
              const unclearQuotes = item.quotes.filter((q) => q.status === "unclear");

              return (
                <article
                  key={item.fieldKey}
                  className={`brief-card status-${item.status}${isAutoUpdated ? " is-updated" : ""}`}
                >
                  <div className="brief-card-top">
                    <div className="brief-label-row">
                      <label htmlFor={`brief-${item.fieldKey}`} className="brief-label">
                        {item.label}
                      </label>
                      <span className="priority-pill">P{item.priority}</span>
                    </div>
                    <div className="badge-row">
                      {isAutoUpdated && (
                        <span className="badge badge-updated">
                          <Sparkles size={11} /> Updated from client
                        </span>
                      )}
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
                      <div className="quote-group-label">Source evidence</div>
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
                      <div className="quote-group-label">Needs clarification</div>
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
        </details>
      ))}
    </section>
  );
}
