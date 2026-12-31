import { useEffect, useRef, useState } from "react";
import { LayoutDashboard, Pencil, FolderOpen, CircleHelp, Clock3, FileText, ListChecks, LoaderCircle, MessagesSquare, Moon, Plus, Sun, X } from "lucide-react";
import { buildDraft, projectTitle } from "./draft.ts";
import { selectedSources } from "./components/Attachments.tsx";
import { ExportBrief } from "./components/ExportBrief.tsx";
import { analyzeRequest, fetchFrameworks, type Attachment } from "./api.ts";
import { Workflows } from "./components/Workflows.tsx";
import { BriefView } from "./components/BriefView.tsx";
import { ChecklistAndQuestions } from "./components/ChecklistAndQuestions.tsx";
import { Wave } from "./components/LineArt.tsx";
import { Evidence, SourcePanel } from "./components/SourcePanel.tsx";
import type { AiMode, AnalysisResult, BriefStatus, FrameworkSummary, VerifiedQuote } from "./types.ts";

const views = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "brief", label: "Draft brief", icon: FileText },
  { id: "checklist", label: "Checklist", icon: ListChecks },
  { id: "questions", label: "Questions", icon: MessagesSquare },
] as const;

export function App() {
  const [light, setLight] = useState(() => {
    try {
      return localStorage.getItem("briefready-theme") === "light";
    } catch {
      return false;
    }
  });
  const [frameworks, setFrameworks] = useState<FrameworkSummary[]>([]);
  const [aiMode, setAiMode] = useState<AiMode | null>(null);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [requestText, setRequestText] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeQuote, setActiveQuote] = useState<VerifiedQuote | null>(null);
  const [briefEdits, setBriefEdits] = useState<Record<string, string>>({});
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [questionEdits, setQuestionEdits] = useState<Record<string, string>>({});
  const [view, setView] = useState<typeof views[number]>(views[0]);
  const help = useRef<HTMLDialogElement>(null);
  const review = useRef<HTMLElement>(null);
  const analyzedText = useRef("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [reading, setReading] = useState(false);
  const [editing, setEditing] = useState(true);
  const [showEvidence, setShowEvidence] = useState(false);
  const [title, setTitle] = useState("");
  const [filter, setFilter] = useState<BriefStatus | "all">("all");
  const [partial, setPartial] = useState(false);
  const sources = selectedSources(files, requestText);
  const sourceKey = JSON.stringify(sources);
  const total = sources.reduce((sum, source) => sum + source.text.length, 0);
  const limited = sources.length > 300 || total > 100000;
  const canAnalyze = !reading && !loading && !limited && sources.length > 0 && requestText.length <= 10000;
  const incomplete = files.some(f => f.warning || f.excluded?.length);
  const documentCount = files.filter(f => f.parts.length > (f.excluded?.length ?? 0)).length;

  useEffect(() => {
    document.documentElement.dataset.theme = light ? "light" : "dark";
    try {
      localStorage.setItem("briefready-theme", light ? "light" : "dark");
    } catch {
      // The theme still works when browser storage is unavailable.
    }
  }, [light]);

  useEffect(() => {
    let active = true;
    fetchFrameworks()
      .then(({ frameworks: list, aiMode: mode }) => {
        if (!active) return;
        setFrameworks(list);
        setAiMode(mode);
      })
      .catch(() => {
        if (active) setError("Could not load project categories. Check that the backend is running.");
      });
    return () => { active = false; };
  }, []);

  function resetEdits() {
    setBriefEdits({});
    setCheckedItems({});
    setQuestionEdits({});
  }

  async function runAnalysis(categories = selectedCategories) {
    if (!canAnalyze) return;
    if (stale && (Object.keys(briefEdits).length || Object.keys(questionEdits).length || Object.keys(checkedItems).length) && !window.confirm("Analyzing new sources will replace your edits and checklist. Continue?")) return;
    if (incomplete && !window.confirm("Some files or passages are skipped, excluded or have warnings. Analyze only the included text?")) return;
    setLoading(true);
    setError(null);
    setActiveQuote(null);
    try {
      const data = await analyzeRequest({
        sources,
        documents: files.length > 0,
        categories: categories.length ? categories : undefined,
      });
      if (analyzedText.current !== sourceKey || !title) {
        resetEdits();
        setTitle(projectTitle(data.brief, data.categories.map(c => categoryLabels[c] ?? c)));
      }
      analyzedText.current = sourceKey;
      setFilter("all");
      setPartial(incomplete);
      setView(views[0]);
      setEditing(!data.categories.length);
      setResult(data);
      setSelectedCategories(categories);
      requestAnimationFrame(() => window.scrollTo(0, 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyze request.");
    } finally {
      setLoading(false);
    }
  }

  function handleClear() {
    setFiles([]);
    setEditing(true);
    setShowEvidence(false);
    setTitle("");
    setRequestText("");
    setSelectedCategories([]);
    setResult(null);
    setError(null);
    setActiveQuote(null);
    setView(views[0]);
    resetEdits();
    window.scrollTo(0, 0);
    document.getElementById("request-input")?.focus({ preventScroll: true });
  }

  const categoryLabels = Object.fromEntries(frameworks.map((fw) => [fw.category, fw.label]));
  const sample = result?.meta?.isSampleData ?? aiMode === "fake-sample";
  const stale = Boolean(result && analyzedText.current !== sourceKey);
  const prompts = Object.fromEntries(frameworks.flatMap(fw => fw.fields.map(f => [fw.category + ":" + f.id, f.question])));
  const draft = result && buildDraft(result, title, categoryLabels, briefEdits, questionEdits, partial, prompts);
  function openDraft(status: BriefStatus | "all") {
    setFilter(status);
    setView(views[1]);
    review.current?.scrollIntoView({ block: "start" });
  }
  const blockers = result?.questions.filter(q => q.priority === 1) ?? [];
  const confirmed = result?.brief.filter(i => i.status === "confirmed") ?? [];
  function reveal(quote: VerifiedQuote | null) {
    setActiveQuote(quote);
    setShowEvidence(true);
  }

  return (
    <>
      <header className="topbar">
        <div className="wrap bar-content">
          <div className="brand"><img src="/mark.svg" alt="" width="36" height="36"/>BriefReady</div>
          <div className="utilities">
            <span className={sample ? "mode sample" : "mode"} role="status">
              {sample ? "Sample mode" : aiMode ? "Microsoft Foundry" : "Connecting…"}
            </span>
            <button className="help" aria-label="How it works" onClick={() => help.current?.showModal()}>
              <CircleHelp size={18}/><span>How it works</span>
            </button>
            <button className="theme" aria-label={light ? "Use dark theme" : "Use light theme"}
              onClick={() => setLight(!light)}>
              {light ? <Moon size={19}/> : <Sun size={19}/>}
            </button>
          </div>
        </div>
      </header>
      <dialog ref={help} aria-labelledby="guide">
        <div className="panel-header">
          <h2 id="guide">How it works</h2>
          <button aria-label="Close" onClick={() => help.current?.close()}><X size={20}/></button>
        </div>
        <ol>
          <li>Paste a message, choose an example, or upload files and folders. Expand each filename to preview and choose passages. Detected emails and phone numbers are masked before analysis.</li>
          <li>Let BriefReady detect categories or pick your own. Changing categories after analysis updates the results.</li>
          <li>Expand a category on the overview to see its stages. Select a field to edit the draft, or a quote to see its source. Your edits carry over to the checklist.</li>
          <li>Review questions by priority. P1 blocks work, P2 affects time or cost, and P3 can wait.</li>
        </ol>
        {sample && <p className="notice">Sample mode uses a local simulation. No request goes to Microsoft Foundry.</p>}
        <p>Export your draft before refreshing or analyzing a new request. Briefs aren’t saved.</p>
      </dialog>
      <main className={result?.categories.length ? "wrap reporting" : "wrap"}>
        {!result?.categories.length && <div className="intro">
          <Wave/>
          <h1>Create a new <em>brief.</em></h1>
          <p>Turn a client request into a clear brief, checklist, and follow-up questions.</p>
        </div>}
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="workspace">
          {editing && <SourcePanel
            requestText={requestText}
            onChangeText={setRequestText}
            onReset={handleClear}
            hasResults={Boolean(result)}
            onAnalyze={() => void runAnalysis()}
            loading={loading || reading}
            attachments={{files, setFiles, busy: reading || loading, reading, onRead: setReading}}
            canAnalyze={canAnalyze}
            frameworks={frameworks}
            selected={selectedCategories}
            onSelect={(categories) => {
              if (result && !stale) void runAnalysis(categories);
              else setSelectedCategories(categories);
            }}
          />}
          {editing && files.length > 0 && <p className={limited ? "notice" : "coverage"} role="status">
            {documentCount} {documentCount === 1 ? "file" : "files"} · {sources.length} / 300 passages · {total.toLocaleString()} / 100,000 characters.
            {limited && " Expand a file to exclude passages or remove files before analyzing."}
          </p>}
          {showEvidence && result && <Evidence sources={result.maskedSources} quote={activeQuote} onClose={() => setShowEvidence(false)}/>}
          {result?.categories.length && !loading ? (
            <div className="report-head">
              <div>
                <span className="eyebrow">{sample ? "SAMPLE DRAFT" : "PROJECT DRAFT"}　/　{result.categories.map(c => categoryLabels[c]).join(" · ")}</span>
                <label className="title-input">
                  <textarea rows={1} value={title} maxLength={120} aria-label="Project title" placeholder="Project brief" onChange={e => setTitle(e.target.value.replace(/\n/g," "))}/>
                  <Pencil size={18}/>
                </label>
              </div>
              <div className="report-actions">
                <button disabled={reading} className="btn-secondary" onClick={() => { setEditing(!editing); window.scrollTo(0,0); }}>
                  {editing ? "Hide request" : "Edit request"}
                </button>
                {draft && <ExportBrief draft={draft} disabled={stale || reading}/>}
              </div>
            </div>
          ) : null}
          {(result || loading) && (
            <section className="review" ref={review} aria-label="Analysis results">
              {loading || !result?.categories.length ? (
                <div className="empty" role="status">
                  {loading && <LoaderCircle className="spin" size={28}/>}
                  <h2>{loading ? "Analyzing request…" : "No category detected"}</h2>
                  <p>{loading ? "Identifying the work, checking each stage and verifying sources." : "Choose a category to analyze this request again."}</p>
                </div>
              ) : (
                <>
                  <nav aria-label="Result views">
                    {views.map((item) => (
                      <button key={item.id} aria-pressed={view === item} onClick={() => {
                        setView(item);
                        review.current?.scrollIntoView({ block: "start" });
                      }}>
                        <item.icon size={17}/>{item.label}
                      </button>
                    ))}
                    <button className="back" aria-label="View sources" onClick={() => reveal(null)}>
                      <FolderOpen size={17}/><span>Sources</span>
                    </button>
                  </nav>
                  <div className="results" key={view.id}>
                    {stale && <p role="status" className="notice">Showing the previous request. Analyze again to replace these results and edits.</p>}
                    <div className="result-info">
                      <span>{result.maskedSources.length} source {result.maskedSources.length === 1 ? "passage" : "passages"} · {partial ? "Partial selection" : "All selected text analyzed"}</span>
                      <button disabled={reading} onClick={handleClear}><Plus size={16}/>New brief</button>
                    </div>
                    {result.warnings.length > 0 && <p className="notice">{result.warnings.join(" ")}</p>}
                    {view.id === "overview" && draft && (
                      <section className="overview">
                        <div className="metrics">
                          <button onClick={() => openDraft("confirmed")}><b>{confirmed.length}</b>Confirmed</button>
                          <button onClick={() => openDraft("unclear")}><b>{result.brief.filter(i => i.status === "unclear").length}</b>Need clarification</button>
                          <button onClick={() => openDraft("missing")}><b>{result.brief.filter(i => i.status === "missing").length}</b>Missing details</button>
                          <button onClick={() => setView(views[3])}><b>{blockers.length}</b>Blocking work</button>
                        </div>
                        <Workflows result={result} questions={questionEdits} reviewField={key => {
                          openDraft("all");
                          requestAnimationFrame(() => {
                            const input = document.getElementById("brief-" + key);
                            input?.focus({ preventScroll: true });
                            input?.scrollIntoView({ block: "center" });
                          });
                        }}/>
                        <div className="overview-columns">
                          <div>
                            <h2>Project summary</h2>
                            {!confirmed.length && !Object.keys(briefEdits).length && <p>There are no confirmed details yet.</p>}
                            {draft.sections.filter(s => !s.questions).map(s => (
                              <section key={s.heading}><h3>{s.heading}</h3>{s.lines.map((line,i) => <p key={i}>{line}</p>)}</section>
                            ))}
                            <button onClick={() => openDraft("all")}>Review draft <Pencil size={15}/></button>
                          </div>
                          <div>
                            <h2>Before work starts</h2>
                            {blockers.length ? blockers.map(q => <p key={q.fieldKey}>{questionEdits[q.fieldKey] ?? q.text}</p>) : <p>No blocking questions.</p>}
                            <button onClick={() => setView(views[3])}>View all {result.questions.length} questions</button>
                          </div>
                        </div>
                      </section>
                    )}
                    {view.id === "brief" && <BriefView
                      filter={filter} setFilter={setFilter}
                      brief={result.brief}
                      categoryLabels={categoryLabels}
                      edits={briefEdits}
                      onEdit={(key, value) => setBriefEdits((prev) => ({ ...prev, [key]: value }))}
                      onSelectQuote={reveal}
                    />}
                    <ChecklistAndQuestions
                      view={view.id}
                      categoryLabels={categoryLabels}
                      checklist={result.checklist}
                      questions={result.questions}
                      rejectedQuotes={result.rejectedQuotes}
                      briefEdits={briefEdits}
                      checkedItems={checkedItems}
                      onToggleCheck={(key) => setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }))}
                      questionEdits={questionEdits}
                      onEditQuestion={(key, value) => setQuestionEdits((prev) => ({ ...prev, [key]: value }))}
                    />
                  </div>
                </>
              )}
            </section>
          )}
        </div>
        <footer><Clock3 size={15}/>Briefs aren’t saved. Export your draft before refreshing.</footer>
      </main>
    </>
  );
}
