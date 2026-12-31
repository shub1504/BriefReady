import { useState } from "react";
import { Check, ClipboardList, Copy, FileSpreadsheet, Lock } from "lucide-react";
import type { ChecklistItem, QuestionItem, RejectedQuote } from "../types.ts";

const VISIBLE_QUESTION_LIMIT = 7;

const PRIORITY_HELP: Record<1 | 2 | 3, string> = {
  1: "Before work starts",
  2: "Time and cost",
  3: "Can be decided later",
};

type Props = {
  view: "overview" | "brief" | "questions" | "checklist";
  categoryLabels: Record<string, string>;
  checklist: ChecklistItem[];
  questions: QuestionItem[];
  rejectedQuotes: RejectedQuote[];
  briefEdits: Record<string, string>;
  checkedItems: Record<string, boolean>;
  onToggleCheck: (fieldKey: string) => void;
  questionEdits: Record<string, string>;
  onEditQuestion: (fieldKey: string, value: string) => void;
  isSavedProject: boolean;
  hasForm: boolean;
  onOpenFormBuilder: () => void;
};

export function ChecklistAndQuestions({
  view,
  categoryLabels,
  checklist,
  questions,
  rejectedQuotes,
  briefEdits,
  checkedItems,
  onToggleCheck,
  questionEdits,
  onEditQuestion,
  isSavedProject,
  hasForm,
  onOpenFormBuilder,
}: Props) {
  const [showMore, setShowMore] = useState(false);
  const [copiedChecklist, setCopiedChecklist] = useState(false);
  const [copiedQuestions, setCopiedQuestions] = useState(false);

  const mixed = new Set(checklist.map((item) => item.category)).size > 1;
  const categoryPrefix = (category: string) =>
    mixed ? (categoryLabels[category] ?? category) + " · " : "";
  const doneCount = checklist.filter((i) => checkedItems[i.fieldKey]).length;
  const visibleQuestions = questions.slice(0, VISIBLE_QUESTION_LIMIT);
  const moreQuestions = questions.slice(VISIBLE_QUESTION_LIMIT);

  async function copyChecklist() {
    const lines = checklist.map((item) => {
      const done = checkedItems[item.fieldKey] ? "x" : " ";
      const text = briefEdits[item.fieldKey] ?? item.text;
      return `[${done}] ${categoryPrefix(item.category)}${item.label}: ${text}`;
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
      return `${i + 1}. [P${q.priority}] ${categoryPrefix(q.category)}${text}`;
    });
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedQuestions(true);
      setTimeout(() => setCopiedQuestions(false), 2000);
    } catch {
      setCopiedQuestions(false);
    }
  }

  function renderQuestion(q: QuestionItem, i: number, group: QuestionItem[]) {
    const value = questionEdits[q.fieldKey] ?? q.text;
    const isEdited = questionEdits[q.fieldKey] !== undefined;

    return (
      <li key={q.fieldKey} className={`question-item priority-border-${q.priority}`}>
        {q.priority !== group[i - 1]?.priority && (
          <h3 className="question-heading">{PRIORITY_HELP[q.priority]}</h3>
        )}
        <div className="question-top">
          <span className={`badge priority-badge-${q.priority}`}>P{q.priority}</span>
          {mixed && <span className="muted-label">{categoryLabels[q.category] ?? q.category}</span>}
          {isEdited && <span className="badge badge-edited">Edited</span>}
        </div>
        <label htmlFor={`q-${q.fieldKey}`} className="sr-only">
          Question for {q.fieldKey}
        </label>
        <textarea
          rows={2}
          id={`q-${q.fieldKey}`}
          className="editable-input"
          value={value}
          onChange={(e) => onEditQuestion(q.fieldKey, e.target.value)}
        />
      </li>
    );
  }

  return (
    <>
      <section hidden={view !== "questions"} aria-labelledby="questions-heading">
        <div className="panel-header questions-header">
          <div>
            <h2 id="questions-heading">Questions ({questions.length})</h2>
            <p className="muted-copy">
              Edit questions below, copy them into an email, or turn them into a live client form link.
            </p>
          </div>
          <div className="header-btn-group">
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={copyQuestions}
              disabled={questions.length === 0}
            >
              {copiedQuestions ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedQuestions ? "Copied!" : "Copy questions"}</span>
            </button>
            <button type="button" className="btn-primary btn-sm" onClick={onOpenFormBuilder}>
              {isSavedProject ? <FileSpreadsheet size={15} /> : <Lock size={14} />}
              <span>{hasForm ? "Edit & share form" : "Generate form"}</span>
            </button>
          </div>
        </div>

        {!isSavedProject && (
          <div className="banner-info compact">
            <ClipboardList size={15} />
            <span>
              <strong>Want a shareable form link?</strong> Clicking <em>Generate form</em> saves this brief as a Project so client replies can automatically update your brief and notify you.
            </span>
          </div>
        )}

        {questions.length === 0 ? (
          <p className="empty-inline">
            All framework fields are confirmed! You can still generate a form to add custom client questions.
          </p>
        ) : (
          <>
            <ol className="question-list">{visibleQuestions.map(renderQuestion)}</ol>

            {moreQuestions.length > 0 && (
              <div className="more-section">
                <button
                  type="button"
                  className="btn-secondary"
                  aria-expanded={showMore}
                  onClick={() => setShowMore((prev) => !prev)}
                >
                  {showMore ? "Hide extra questions" : `Show ${moreQuestions.length} more`}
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

      <section hidden={view !== "checklist"} aria-labelledby="checklist-heading">
        <div className="panel-header">
          <h2 id="checklist-heading">
            Checklist · {doneCount} of {checklist.length} complete
          </h2>
          <button type="button" className="btn-secondary btn-sm" onClick={copyChecklist}>
            {copiedChecklist ? <Check size={14} /> : <Copy size={14} />}
            <span>{copiedChecklist ? "Copied!" : "Copy checklist"}</span>
          </button>
        </div>

        <progress value={doneCount} max={checklist.length || 1} aria-label="Checklist progress" />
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
                    <strong>
                      {categoryPrefix(item.category)}
                      {item.label}:
                    </strong>{" "}
                    {text}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </section>

      {view === "brief" && rejectedQuotes.length > 0 && (
        <section className="panel rejected-panel" aria-labelledby="rejected-heading">
          <h2 id="rejected-heading">Unverified mentions ({rejectedQuotes.length})</h2>
          <p className="muted-label">
            These snippets couldn’t be matched verbatim in the masked source text, so they weren’t marked Confirmed.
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
