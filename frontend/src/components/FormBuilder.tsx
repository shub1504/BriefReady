import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Eye,
  GripVertical,
  Link2,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { saveProjectForm } from "../api.ts";
import { formTitle } from "../../../shared/titles.ts";
import type {
  BriefItem,
  FormQuestion,
  FormQuestionType,
  FormSubmission,
  ProjectForm,
  ProjectRecord,
} from "../types.ts";

type Props = {
  project: ProjectRecord;
  existingForm: ProjectForm | null;
  submissions: FormSubmission[];
  onSaved: (form: ProjectForm) => void;
  onBack: () => void;
};

const TYPE_LABELS: Record<FormQuestionType, string> = {
  short_text: "Short text",
  long_text: "Long text",
  date: "Date",
  choice: "Multiple choice",
};

function makeInitialQuestions(project: ProjectRecord): FormQuestion[] {
  const briefMap = new Map(project.brief.map((b) => [b.fieldKey, b]));
  return project.questions.map((q) => {
    const prompt = (project.questionEdits[q.fieldKey] ?? q.text).trim();
    const b = briefMap.get(q.fieldKey);
    const label = b?.label ?? (q.field === "security" ? "Access & data protection" : q.field);
    const dateField = ["deadline", "dates", "shoot_dates", "schedule"].includes(q.field);
    const longField = [
      "features",
      "deliverables",
      "constraints",
      "done",
      "style",
      "references",
      "content",
      "integrations",
      "maintenance",
      "audience",
      "users",
    ].includes(q.field);
    return {
      id: crypto.randomUUID(),
      fieldKey: q.fieldKey,
      category: q.category,
      field: q.field,
      label,
      prompt,
      type: dateField ? "date" : longField ? "long_text" : "short_text",
      required: q.priority === 1,
      placeholder: dateField ? "Select target date" : "Type your answer...",
      priority: q.priority,
    };
  });
}

export function FormBuilder({ project, existingForm, submissions, onSaved, onBack }: Props) {
  const [editedTitle, setTitle] = useState<string | undefined>();
  const defaultTitle = existingForm?.title ?? formTitle(project);
  const title = editedTitle ?? defaultTitle;
  const displayTitle = title.trim() || defaultTitle;
  const [intro, setIntro] = useState(
    existingForm?.intro ??
      "Please share the missing details below so we can finalize the project brief, timeline, and deliverables.",
  );
  const [questions, setQuestions] = useState<FormQuestion[]>(() =>
    existingForm ? existingForm.questions : makeInitialQuestions(project),
  );
  const [isActive, setIsActive] = useState(existingForm?.isActive ?? true);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [briefFieldToAdd, setBriefFieldToAdd] = useState("");

  useEffect(() => {
    if (existingForm) {
      setTitle(existingForm.title);
      setIntro(existingForm.intro);
      setQuestions(existingForm.questions);
      setIsActive(existingForm.isActive);
    }
  }, [existingForm?.id, existingForm?.updatedAt]);

  const shareUrl = existingForm
    ? `${window.location.origin}/form/${existingForm.shareToken}`
    : null;

  function moveQuestion(from: number, to: number) {
    if (to < 0 || to >= questions.length || from === to) return;
    setQuestions((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(from, 1);
      if (moved) copy.splice(to, 0, moved);
      return copy;
    });
  }

  function updateQuestion(id: string, patch: Partial<FormQuestion>) {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }

  function removeQuestion(id: string) {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  }

  function addCustomQuestion() {
    const briefMatch: BriefItem | undefined = briefFieldToAdd
      ? project.brief.find((b) => b.fieldKey === briefFieldToAdd)
      : undefined;

    const newQ: FormQuestion = {
      id: crypto.randomUUID(),
      fieldKey: briefMatch ? briefMatch.fieldKey : null,
      category: briefMatch ? briefMatch.category : null,
      field: briefMatch ? briefMatch.field : null,
      label: briefMatch ? briefMatch.label : "New question",
      prompt: briefMatch
        ? project.questionEdits[briefMatch.fieldKey] ??
          project.questions.find((q) => q.fieldKey === briefMatch.fieldKey)?.text ??
          `Please clarify ${briefMatch.label.toLowerCase()}.`
        : "What else should we know about this project?",
      type: "short_text",
      required: false,
      placeholder: "Type your answer...",
    };

    setQuestions((prev) => [...prev, newQ]);
    setBriefFieldToAdd("");
  }

  function syncOpenQuestions() {
    const existingKeys = new Set(questions.map((q) => q.fieldKey).filter(Boolean));
    const missing = makeInitialQuestions(project).filter(
      (q) => q.fieldKey && !existingKeys.has(q.fieldKey),
    );
    if (missing.length === 0) {
      setNotice("All current open questions are already in this form.");
      return;
    }
    setQuestions((prev) => [...prev, ...missing]);
    setNotice(`Added ${missing.length} open question${missing.length === 1 ? "" : "s"} to the form.`);
  }

  async function handleSave(regenerateLink = false) {
    if (questions.length === 0) {
      setError("Add at least one question before publishing your client form.");
      return;
    }
    if (questions.some((q) => !q.prompt.trim())) {
      setError("Every question must have prompt text.");
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await saveProjectForm(project.id, {
        title: displayTitle,
        intro: intro.trim(),
        questions,
        isActive,
        regenerateLink,
      });
      onSaved(saved);
      setNotice(
        regenerateLink
          ? "Generated a brand new share link for your client."
          : existingForm
            ? "Client form updated."
            : "Client form published! Share the link below with your client.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save form.");
    } finally {
      setSaving(false);
    }
  }

  async function copyLink() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <section className="form-builder" aria-labelledby="form-builder-heading">
      <div className="builder-topbar">
        <button type="button" className="btn-secondary btn-sm" onClick={onBack}>
          <ArrowLeft size={15} />
          <span>Back to Questions</span>
        </button>
        <div className="builder-topbar-actions">
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setPreview(!preview)}
          >
            {preview ? <Pencil size={15} /> : <Eye size={15} />}
            <span>{preview ? "Edit questions" : "Preview client view"}</span>
          </button>
          <button
            type="button"
            className="btn-primary btn-sm"
            disabled={saving}
            onClick={() => void handleSave(false)}
          >
            {saving ? <LoaderCircle className="spin" size={15} /> : <Link2 size={15} />}
            <span>{existingForm ? "Save form" : "Publish & generate link"}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="banner-error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="banner-success" role="status">
          {notice}
        </div>
      )}

      {shareUrl && (
        <div className="share-box">
          <div className="share-box-head">
            <div>
              <div className="share-title-row">
                <strong>Shareable client form link</strong>
                <span className={isActive ? "live-status-pill on" : "live-status-pill off"}>
                  <span className="status-dot" />
                  {isActive ? "Live" : "Paused"}
                </span>
              </div>
              <p className="muted-copy">
                When your client submits this form, BriefReady updates your project brief automatically and notifies you.
              </p>
            </div>
            <label className="toggle-inline">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Accepting responses</span>
            </label>
          </div>
          <div className="share-url-row">
            <input type="text" readOnly value={shareUrl} aria-label="Client form link" />
            <button type="button" className="btn-primary btn-sm" onClick={() => void copyLink()}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              <span>{copied ? "Copied!" : "Copy link"}</span>
            </button>
            <a
              href={shareUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary btn-sm"
            >
              <span>Open</span>
              <ExternalLink size={14} />
            </a>
            <button
              type="button"
              className="btn-secondary btn-sm"
              title="Generate a new link and invalidate the old one"
              disabled={saving}
              onClick={() => {
                if (window.confirm("Generate a new form link? The previous link will stop working.")) {
                  void handleSave(true);
                }
              }}
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>
      )}

      {preview ? (
        <div className="form-preview-card">
          <span className="eyebrow-pill">Client preview</span>
            <h2 id="form-builder-heading">{displayTitle}</h2>
          {intro && <p className="muted-copy">{intro}</p>}
          <div className="preview-questions">
            <div className="preview-field">
              <label>Your name (optional)</label>
              <input type="text" disabled placeholder="Client name" />
            </div>
            {questions.map((q, idx) => (
              <div key={q.id} className="preview-field">
                <label>
                  {idx + 1}. {q.prompt} {q.required && <span className="req-star">*</span>}
                </label>
                {q.type === "long_text" ? (
                  <textarea rows={3} disabled placeholder={q.placeholder || "Type your answer..."} />
                ) : q.type === "date" ? (
                  <input type="date" disabled />
                ) : q.type === "choice" ? (
                  <div className="choice-pills-preview">
                    {(q.options?.length ? q.options : ["Option 1", "Option 2"]).map((opt) => (
                      <span key={opt} className="tag-pill">
                        {opt}
                      </span>
                    ))}
                  </div>
                ) : (
                  <input type="text" disabled placeholder={q.placeholder || "Type your answer..."} />
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="builder-editor">
          <div className="builder-meta-grid">
            <label className="field-stack">
              <span>Form title</span>
              <input
                type="text"
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="field-stack">
              <span>Welcome note for your client</span>
              <textarea
                rows={2}
                maxLength={600}
                value={intro}
                onChange={(e) => setIntro(e.target.value)}
              />
            </label>
          </div>

          <div className="builder-list-header">
            <div>
              <h2 id="form-builder-heading">Form questions ({questions.length})</h2>
              <p className="muted-copy">
                Modify wording, change input types, reorder, delete, or add new questions.
              </p>
            </div>
            <button type="button" className="btn-secondary btn-sm" onClick={syncOpenQuestions}>
              <Plus size={14} />
              <span>Pull missing brief questions</span>
            </button>
          </div>

          <div className="builder-questions">
            {questions.map((q, index) => (
              <div
                key={q.id}
                className={dragIdx === index ? "builder-q-card dragging" : "builder-q-card"}
                draggable
                onDragStart={() => setDragIdx(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null) moveQuestion(dragIdx, index);
                  setDragIdx(null);
                }}
                onDragEnd={() => setDragIdx(null)}
              >
                <div className="builder-q-head">
                  <span className="drag-handle" title="Drag to reorder">
                    <GripVertical size={16} />
                    <strong>#{index + 1}</strong>
                  </span>

                  {q.fieldKey ? (
                    <span className="mapped-badge">
                      Updates brief: {q.label}
                    </span>
                  ) : (
                    <span className="tag-pill">Custom question</span>
                  )}

                  <div className="builder-q-controls">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Move up"
                      disabled={index === 0}
                      onClick={() => moveQuestion(index, index - 1)}
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Move down"
                      disabled={index === questions.length - 1}
                      onClick={() => moveQuestion(index, index + 1)}
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      aria-label="Delete question"
                      onClick={() => removeQuestion(q.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div className="builder-q-fields">
                  <label className="field-stack">
                    <span>Question prompt</span>
                    <textarea
                      rows={2}
                      value={q.prompt}
                      onChange={(e) => updateQuestion(q.id, { prompt: e.target.value })}
                    />
                  </label>

                  <div className="builder-q-row">
                    <label className="field-stack">
                      <span>Short label</span>
                      <input
                        type="text"
                        value={q.label}
                        onChange={(e) => updateQuestion(q.id, { label: e.target.value })}
                      />
                    </label>

                    <label className="field-stack">
                      <span>Answer type</span>
                      <select
                        value={q.type}
                        onChange={(e) =>
                          updateQuestion(q.id, {
                            type: e.target.value as FormQuestionType,
                            options:
                              e.target.value === "choice" && !q.options?.length
                                ? ["Yes", "No", "Not decided yet"]
                                : q.options,
                          })
                        }
                      >
                        {Object.entries(TYPE_LABELS).map(([val, lbl]) => (
                          <option key={val} value={val}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="toggle-inline req-toggle">
                      <input
                        type="checkbox"
                        checked={q.required}
                        onChange={(e) => updateQuestion(q.id, { required: e.target.checked })}
                      />
                      <span>Required</span>
                    </label>
                  </div>

                  {q.type === "choice" && (
                    <label className="field-stack">
                      <span>Choices (comma-separated)</span>
                      <input
                        type="text"
                        value={(q.options ?? []).join(", ")}
                        placeholder="Option A, Option B, Not decided yet"
                        onChange={(e) =>
                          updateQuestion(q.id, {
                            options: e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                      />
                    </label>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="add-question-bar">
            <select
              value={briefFieldToAdd}
              onChange={(e) => setBriefFieldToAdd(e.target.value)}
              aria-label="Optionally link new question to a brief field"
            >
              <option value="">Custom question (not mapped to a brief field)</option>
              {project.brief.map((b) => (
                <option key={b.fieldKey} value={b.fieldKey}>
                  Link to brief field: {b.label} ({b.status})
                </option>
              ))}
            </select>
            <button type="button" className="btn-secondary" onClick={addCustomQuestion}>
              <Plus size={16} />
              <span>Add question</span>
            </button>
          </div>
        </div>
      )}

      {submissions.length > 0 && (
        <section className="submissions-section" aria-label="Submitted client responses">
          <h3>Client responses received ({submissions.length})</h3>
          <div className="submissions-list">
            {submissions.map((sub) => (
              <article key={sub.id} className="submission-card">
                <div className="submission-head">
                  <strong>{sub.clientName || "Client response"}</strong>
                  <span className="muted-copy">
                    {new Date(sub.submittedAt).toLocaleString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                {sub.appliedFields.length > 0 && (
                  <p className="submission-applied">
                    Automatically updated {sub.appliedFields.length} brief{" "}
                    {sub.appliedFields.length === 1 ? "field" : "fields"}.
                  </p>
                )}
                <dl className="submission-qa">
                  {sub.answers
                    .filter((a) => a.answer)
                    .map((a) => (
                      <div key={a.questionId}>
                        <dt>{a.label}</dt>
                        <dd>{a.answer}</dd>
                      </div>
                    ))}
                </dl>
                {sub.clientNote && (
                  <p className="submission-note">
                    <strong>Client note:</strong> {sub.clientNote}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
