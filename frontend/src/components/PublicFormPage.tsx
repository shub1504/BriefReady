import { useEffect, useState } from "react";
import { CheckCircle2, LoaderCircle, Send, ShieldCheck } from "lucide-react";
import { fetchPublicForm, submitPublicForm } from "../api.ts";
import type { FormQuestion } from "../types.ts";

type PublicFormState = {
  form: {
    id: string;
    title: string;
    intro: string;
    questions: FormQuestion[];
    isActive: boolean;
  };
  projectTitle: string;
  clientName: string;
};

export function PublicFormPage({ token }: { token: string }) {
  const [data, setData] = useState<PublicFormState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [clientName, setClientName] = useState("");
  const [clientNote, setClientNote] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    appliedCount: number;
    submittedAt: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPublicForm(token)
      .then((res) => {
        if (!active) return;
        setData(res);
        if (res.clientName) setClientName(res.clientName);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "Could not load form.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await submitPublicForm(token, {
        clientName,
        clientNote,
        answers,
      });
      setSubmitted({ appliedCount: res.appliedCount, submittedAt: res.submittedAt });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not submit form.");
    } finally {
      setSubmitting(false);
    }
  }

  const answeredRequired = data
    ? data.form.questions.filter((q) => q.required && (answers[q.id] ?? "").trim().length > 0).length
    : 0;
  const totalRequired = data ? data.form.questions.filter((q) => q.required).length : 0;
  const progressPct =
    totalRequired > 0
      ? Math.round((answeredRequired / totalRequired) * 100)
      : data && data.form.questions.length > 0
        ? Math.round(
            (Object.values(answers).filter((v) => v.trim().length > 0).length /
              data.form.questions.length) *
              100,
          )
        : 0;

  return (
    <div className="public-form-shell">
      <div className="public-top-accent" aria-hidden="true" />
      <header className="public-form-header">
        <div className="brand">
          <img src="/mark.svg" alt="" width="30" height="30" />
          <span>BriefReady</span>
        </div>
        <span className="eyebrow-pill">Client Questionnaire</span>
      </header>

      <main className="public-form-main">
        {loading ? (
          <div className="surface-card empty-state">
            <LoaderCircle className="spin" size={26} />
            <h1>Loading questionnaire…</h1>
          </div>
        ) : loadError || !data ? (
          <div className="surface-card empty-state">
            <h1>Form unavailable</h1>
            <p>{loadError || "This link may be invalid or no longer active."}</p>
          </div>
        ) : submitted ? (
          <div className="surface-card public-success">
            <CheckCircle2 size={42} className="success-icon" />
            <h1>Thank you! Your responses have been received.</h1>
            <p>
              The project brief for <strong>{data.projectTitle}</strong> has been updated automatically, and the project team has been notified.
            </p>
            <p className="muted-copy">You can safely close this page.</p>
          </div>
        ) : (
          <form className="surface-card public-form-card" onSubmit={(e) => void handleSubmit(e)}>
            <span className="eyebrow-pill">{data.projectTitle}</span>
            <h1>{data.form.title}</h1>
            {data.form.intro && <p className="public-intro">{data.form.intro}</p>}

            <div className="public-progress-wrap">
              <div className="public-progress-meta mono">
                <span>
                  {totalRequired > 0
                    ? `${answeredRequired} of ${totalRequired} required answered`
                    : `${progressPct}% completed`}
                </span>
                <span>{progressPct}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
            </div>

            <div className="public-questions">
              <label className="field-stack">
                <span>Your name (optional)</span>
                <input
                  type="text"
                  maxLength={120}
                  value={clientName}
                  placeholder="Enter your name"
                  onChange={(e) => setClientName(e.target.value)}
                />
              </label>

              {data.form.questions.map((q, index) => {
                const value = answers[q.id] ?? "";
                const setVal = (v: string) => setAnswers((prev) => ({ ...prev, [q.id]: v }));

                return (
                  <div key={q.id} className="public-question-block">
                    <label htmlFor={`pub-q-${q.id}`} className="public-q-label">
                      <span className="q-num">{index + 1}.</span>
                      <span>
                        {q.prompt}
                        {q.required && <span className="req-star"> *</span>}
                      </span>
                    </label>

                    {q.type === "long_text" ? (
                      <textarea
                        id={`pub-q-${q.id}`}
                        rows={4}
                        required={q.required}
                        value={value}
                        placeholder={q.placeholder || "Type your answer..."}
                        onChange={(e) => setVal(e.target.value)}
                      />
                    ) : q.type === "date" ? (
                      <input
                        id={`pub-q-${q.id}`}
                        type="date"
                        required={q.required}
                        value={value}
                        onChange={(e) => setVal(e.target.value)}
                      />
                    ) : q.type === "choice" ? (
                      <div className="choice-grid" role="radiogroup" aria-label={q.label}>
                        {(q.options ?? []).map((option) => (
                          <label
                            key={option}
                            className={value === option ? "choice-option active" : "choice-option"}
                          >
                            <input
                              type="radio"
                              name={`pub-q-${q.id}`}
                              value={option}
                              checked={value === option}
                              required={q.required}
                              onChange={() => setVal(option)}
                            />
                            <span>{option}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <input
                        id={`pub-q-${q.id}`}
                        type="text"
                        required={q.required}
                        value={value}
                        placeholder={q.placeholder || "Type your answer..."}
                        onChange={(e) => setVal(e.target.value)}
                      />
                    )}
                  </div>
                );
              })}

              <label className="field-stack">
                <span>Anything else you’d like to add? (optional)</span>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={clientNote}
                  placeholder="Share any links, preferences, or context..."
                  onChange={(e) => setClientNote(e.target.value)}
                />
              </label>
            </div>

            {submitError && (
              <div className="banner-error" role="alert">
                {submitError}
              </div>
            )}

            <div className="public-form-footer">
              <p className="privacy-line">
                <ShieldCheck size={15} />
                <span>Your answers go directly to the project owner’s brief.</span>
              </p>
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? <LoaderCircle className="spin" size={17} /> : <Send size={16} />}
                <span>{submitting ? "Submitting…" : "Submit responses"}</span>
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
