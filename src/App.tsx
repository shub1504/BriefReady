import { useEffect, useState } from "react";
import { analyzeRequest, fetchFrameworks } from "./api.ts";
import { BriefView } from "./components/BriefView.tsx";
import { ChecklistAndQuestions } from "./components/ChecklistAndQuestions.tsx";
import { SourcePanel } from "./components/SourcePanel.tsx";
import type { AiMode, AnalysisResult, FrameworkSummary, VerifiedQuote } from "./types.ts";

export function App() {
  const [frameworks, setFrameworks] = useState<FrameworkSummary[]>([]);
  const [aiMode, setAiMode] = useState<AiMode>("fake-sample");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [requestText, setRequestText] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeQuote, setActiveQuote] = useState<{ text: string; sourceId: string } | null>(null);
  const [briefEdits, setBriefEdits] = useState<Record<string, string>>({});
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [questionEdits, setQuestionEdits] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    fetchFrameworks()
      .then(({ frameworks: list, aiMode: mode }) => {
        if (!active) return;
        setFrameworks(list);
        setAiMode(mode);
      })
      .catch(() => {
        if (!active) return;
        setError("Could not load frameworks from the server. Check that the backend is running.");
      });
    return () => {
      active = false;
    };
  }, []);

  async function runAnalysis(categoriesOverride?: string[]) {
    if (requestText.trim().length === 0) return;
    setLoading(true);
    setError(null);
    setActiveQuote(null);
    try {
      const requested = categoriesOverride ?? selectedCategories;
      const data = await analyzeRequest({
        sources: [{ id: "pasted-1", name: "Pasted text", text: requestText }],
        categories: requested.length > 0 ? requested : undefined,
      });
      setResult(data);
      setSelectedCategories(data.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyze request.");
    } finally {
      setLoading(false);
    }
  }

  function toggleCategory(category: string) {
    const exists = selectedCategories.includes(category);
    const next = exists
      ? selectedCategories.filter((c) => c !== category)
      : [...selectedCategories, category];
    setSelectedCategories(next);
    if (result && requestText.trim().length > 0 && next.length > 0) {
      void runAnalysis(next);
    }
  }

  function handleClear() {
    setRequestText("");
    setSelectedCategories([]);
    setResult(null);
    setError(null);
    setActiveQuote(null);
    setBriefEdits({});
    setCheckedItems({});
    setQuestionEdits({});
  }

  const categoryLabels = Object.fromEntries(frameworks.map((fw) => [fw.category, fw.label]));

  function handleSelectQuote(quote: VerifiedQuote) {
    setActiveQuote({ text: quote.text, sourceId: quote.sourceId });
  }

  const showSampleBanner = result ? Boolean(result.meta?.isSampleData) : aiMode === "fake-sample";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1 className="brand-title">BriefReady</h1>
          <p className="brand-subtitle">
            Turn vague client requests into clear draft briefs, checklists, and priority questions.
          </p>
          <p className="refresh-note">
            Note: Briefs are not saved. Refreshing this page clears your work.
          </p>
        </div>
        <div className="badge-row">
          <span className={`badge ${showSampleBanner ? "badge-edited" : "badge-confirmed"}`}>
            {showSampleBanner ? "Sample AI Preview" : "Foundry Analyst Connected"}
          </span>
        </div>
      </header>

      {showSampleBanner && (
        <div className="sample-banner" role="status">
          <strong>Sample data (Fake AI):</strong> Results on this screen use a local fake analyzer —
          no Microsoft Foundry call was made. Quotes shown are checked strictly against the masked
          source text.
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert">
          <strong>Error:</strong> {error}
        </div>
      )}

      <main className="workspace">
        <SourcePanel
          requestText={requestText}
          onChangeText={setRequestText}
          onAnalyze={() => void runAnalysis()}
          onClear={handleClear}
          loading={loading}
          maskedSources={result?.maskedSources ?? null}
          warnings={result?.warnings ?? []}
          activeQuote={activeQuote}
          onClearHighlight={() => setActiveQuote(null)}
        />

        <div className="review-column">
          <section className="panel" aria-labelledby="categories-heading">
            <div className="panel-header">
              <h2 id="categories-heading">Categories</h2>
              <span className="muted-label">
                {selectedCategories.length === 0
                  ? "Auto-detect on Analyze (or pick chips)"
                  : "Changing categories re-runs analysis"}
              </span>
            </div>
            <div className="category-row">
              {frameworks.map((fw) => {
                const active = selectedCategories.includes(fw.category);
                return (
                  <button
                    key={fw.category}
                    type="button"
                    aria-pressed={active}
                    className={`btn-chip ${active ? "active" : ""}`}
                    onClick={() => toggleCategory(fw.category)}
                  >
                    {fw.label}
                  </button>
                );
              })}
            </div>
          </section>

          {loading && (
            <section className="panel" aria-live="polite">
              <p className="empty-state">Checking personal details, quotes, and framework fields…</p>
            </section>
          )}

          {!loading && !result && (
            <section className="panel" aria-live="polite">
              <h2>Ready to review</h2>
              <p className="empty-state">
                Paste a client request on the left (or click an example) and select{" "}
                <strong>Analyze Request</strong> to see the draft brief, checklist, and questions.
              </p>
            </section>
          )}

          {!loading && result && result.categories.length === 0 && (
            <section className="panel" aria-live="polite">
              <h2>No project category detected</h2>
              <p className="empty-state">
                This message does not look like a client project request in any of our five
                categories. If you still want to review it, select one or more category chips above
                and click <strong>Analyze Request</strong>.
              </p>
            </section>
          )}

          {!loading && result && result.categories.length > 0 && (
            <>
              <BriefView
                brief={result.brief}
                categoryLabels={categoryLabels}
                edits={briefEdits}
                onEdit={(key, value) => setBriefEdits((prev) => ({ ...prev, [key]: value }))}
                onSelectQuote={handleSelectQuote}
              />

              <ChecklistAndQuestions
                checklist={result.checklist}
                questions={result.questions}
                rejectedQuotes={result.rejectedQuotes}
                briefEdits={briefEdits}
                checkedItems={checkedItems}
                onToggleCheck={(key) =>
                  setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }))
                }
                questionEdits={questionEdits}
                onEditQuestion={(key, value) =>
                  setQuestionEdits((prev) => ({ ...prev, [key]: value }))
                }
              />

              <section className="panel">
                <h2>Client Reply</h2>
                <p className="empty-inline">
                  Adding a client reply to update affected points arrives in Stage 9.
                </p>
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
