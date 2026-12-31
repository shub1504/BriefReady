import { useState } from "react";
import type { ChecklistItem, QuestionItem, RejectedQuote } from "../types.ts";

const VISIBLE_QUESTION_LIMIT = 7;

const PRIORITY_HELP: Record<1 | 2 | 3, string> = {
  1: "P1 — Work cannot start",
  2: "P2 — Affects time or cost",
  3: "P3 — Decide later",
};

type Props = {
  checklist: ChecklistItem[];
  questions: QuestionItem[];
  rejectedQuotes: RejectedQuote[];
  briefEdits: Record<string, string>;
  checkedItems: Record<string, boolean>;
  onToggleCheck: (fieldKey: string) => void;
  questionEdits: Record<string, string>;
  onEditQuestion: (fieldKey: string, value: string) => void;
};

export function ChecklistAndQuestions({
  checklist,
  questions,
  rejectedQuotes,
  briefEdits,
  checkedItems,
  onToggleCheck,
  questionEdits,
  onEditQuestion,
}: Props) {
  const [showMore, setShowMore] = useState(false);
  const [copiedChecklist, setCopiedChecklist] = useState(false);
  const [copiedQuestions, setCopiedQuestions] = useState(false);

  const visibleQuestions = questions.slice(0, VISIBLE_QUESTION_LIMIT);
  const moreQuestions = questions.slice(VISIBLE_QUESTION_LIMIT);

  async function copyChecklist() {
    const lines = checklist.map((item) => {
      const done = checkedItems[item.fieldKey] ? "x" : " ";
      const text = briefEdits[item.fieldKey] ?? item.text;
      return `[${done}] ${item.label}: ${text}`;
    });
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedChecklist(true);
      setTimeout(() => setCopiedChecklist(false), 2000);
    } catch {
      setCopiedChecklist(false);
    }
  }

  async function copyQuestions() {
    const lines = questions.map((q, i) => {
      const text = questionEdits[q.fieldKey] ?? q.text;
      return `${i + 1}. [P${q.priority}] ${text}`;
    });
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedQuestions(true);
      setTimeout(() => setCopiedQuestions(false), 2000);
    } catch {
      setCopiedQuestions(false);
    }
  }

  function renderQuestion(q: QuestionItem) {
    const value = questionEdits[q.fieldKey] ?? q.text;
    const isEdited = questionEdits[q.fieldKey] !== undefined;

    return (
      <li key={q.fieldKey} className={`question-item priority-border-${q.priority}`}>
        <div className="question-top">
          <span className={`badge priority-badge-${q.priority}`}>{PRIORITY_HELP[q.priority]}</span>
          {isEdited && <span className="badge badge-edited">Edited</span>}
        </div>
        <label htmlFor={`q-${q.fieldKey}`} className="sr-only">
          Question for {q.fieldKey}
        </label>
        <input
          id={`q-${q.fieldKey}`}
          type="text"
          className="editable-input"
          value={value}
          onChange={(e) => onEditQuestion(q.fieldKey, e.target.value)}
        />
      </li>
    );
  }

  return (
    <>
      <section className="panel" aria-labelledby="questions-heading">
        <div className="panel-header">
          <h2 id="questions-heading">Questions for the Client ({questions.length})</h2>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={copyQuestions}
            disabled={questions.length === 0}
          >
            {copiedQuestions ? "Copied!" : "Copy Questions"}
          </button>
        </div>

        {questions.length === 0 ? (
          <p className="empty-inline">All fields are confirmed — no follow-up questions left.</p>
        ) : (
          <>
            <ol className="question-list">
              {visibleQuestions.map(renderQuestion)}
            </ol>

            {moreQuestions.length > 0 && (
              <div className="more-section">
                <button
                  type="button"
                  className="btn-secondary"
                  aria-expanded={showMore}
                  onClick={() => setShowMore((prev) => !prev)}
                >
                  {showMore ? "Hide extra questions" : `More (${moreQuestions.length})`}
                </button>
                {showMore && (
                  <ol className="question-list" start={VISIBLE_QUESTION_LIMIT + 1}>
                    {moreQuestions.map(renderQuestion)}
                  </ol>
                )}
              </div>
            )}
          </>
        )}
      </section>

      <section className="panel" aria-labelledby="checklist-heading">
        <div className="panel-header">
          <h2 id="checklist-heading">Deliverables Checklist</h2>
          <button type="button" className="btn-secondary btn-sm" onClick={copyChecklist}>
            {copiedChecklist ? "Copied!" : "Copy Checklist"}
          </button>
        </div>

        <ul className="checklist">
          {checklist.map((item) => {
            const text = briefEdits[item.fieldKey] ?? item.text;
            const checked = Boolean(checkedItems[item.fieldKey]);
            return (
              <li key={item.fieldKey} className="checklist-item">
                <label className="checklist-label">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleCheck(item.fieldKey)}
                  />
                  <span className={checked ? "checked-text" : ""}>
                    <strong>{item.label}:</strong> {text}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </section>

      {rejectedQuotes.length > 0 && (
        <section className="panel rejected-panel" aria-labelledby="rejected-heading">
          <h2 id="rejected-heading">Rejected Quotes ({rejectedQuotes.length})</h2>
          <p className="muted-label">
            These quotes could not be verified as whole words inside the masked source text, so they
            were not marked Confirmed.
          </p>
          <ul className="rejected-list">
            {rejectedQuotes.map((rq, idx) => (
              <li key={`${rq.fieldKey}-${idx}`}>
                <strong>{rq.fieldKey}:</strong> “{rq.quote}” ({rq.reason})
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
