import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  BookmarkPlus,
  Check,
  CircleHelp,
  Clock3,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  FolderOpen,
  History,
  LayoutDashboard,
  ListChecks,
  LoaderCircle,
  LogIn,
  LogOut,
  MessageSquarePlus,
  MessagesSquare,
  Moon,
  Pencil,
  Plus,
  ShieldCheck,
  PenLine,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import {
  analyzeRequest,
  createProject,
  deleteProject,
  fetchConfig,
  fetchFrameworks,
  fetchMe,
  getProject,
  listNotifications,
  listProjects,
  markAllNotificationsRead,
  markNotificationRead,
  setAuthToken,
  updateProject,
  updateProjectWithClientInfo,
  type Attachment,
} from "./api.ts";
import { selectedSources } from "./components/Attachments.tsx";
import { AuthModal } from "./components/AuthModal.tsx";
import { BackgroundArt } from "./components/BackgroundArt.tsx";
import { BriefView } from "./components/BriefView.tsx";
import { ChecklistAndQuestions } from "./components/ChecklistAndQuestions.tsx";
import { ClientUpdateModal } from "./components/ClientUpdateModal.tsx";
import { ExportBrief } from "./components/ExportBrief.tsx";
import { FormBuilder } from "./components/FormBuilder.tsx";
import { ReadinessRing } from "./components/Graphics.tsx";
import {
  CategoryWorkflowShowcase,
  ModesComparison,
} from "./components/LandingShowcase.tsx";
import { NotificationsView } from "./components/NotificationsView.tsx";
import { ProjectsView } from "./components/ProjectsView.tsx";
import { PublicFormPage } from "./components/PublicFormPage.tsx";
import { Evidence, SourcePanel } from "./components/SourcePanel.tsx";
import { Workflows } from "./components/Workflows.tsx";
import { buildDraft } from "./draft.ts";
import { projectTitle } from "../../shared/titles.ts";
import { getSupabaseClient, mapSupabaseUser } from "./supabase.ts";
import type {
  AiMode,
  AnalysisResult,
  AppConfig,
  AuthUser,
  BriefStatus,
  FormSubmission,
  FrameworkSummary,
  NotificationItem,
  ProjectForm,
  ProjectRecord,
  ProjectSummary,
  SourceInput,
  VerifiedQuote,
} from "./types.ts";

const PENDING_SAVE_KEY = "briefready-pending-project-save";
const LOCAL_AUTH_KEY = "briefready-local-session";

type SectionNav = "quick" | "projects" | "notifications";
type WorkspaceTab = "overview" | "brief" | "checklist" | "questions" | "form";

const baseTabs: { id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "brief", label: "Draft brief", icon: FileText },
  { id: "checklist", label: "Checklist", icon: ListChecks },
  { id: "questions", label: "Questions", icon: MessagesSquare },
];

type PendingSavePayload = {
  title: string;
  categories: string[];
  sources: SourceInput[];
  result: AnalysisResult;
  briefEdits: Record<string, string>;
  checkedItems: Record<string, boolean>;
  questionEdits: Record<string, string>;
  partial: boolean;
  openFormAfterSave?: boolean;
  savedAt: number;
};

export function App() {
  // Check standalone client form route (/form/:token)
  const publicFormToken = useMemo(() => {
    const match = /^\/form\/([^/]+)\/?$/.exec(window.location.pathname);
    return match ? decodeURIComponent(match[1]!) : null;
  }, []);

  if (publicFormToken) {
    return <PublicFormPage token={publicFormToken} />;
  }

  return <WorkspaceApp />;
}

function WorkspaceApp() {
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem("briefready-theme") === "dark";
    } catch {
      return false;
    }
  });

  const [config, setConfig] = useState<AppConfig | null>(null);
  const [frameworks, setFrameworks] = useState<FrameworkSummary[]>([]);
  const [aiMode, setAiMode] = useState<AiMode | null>(null);

  // Auth & navigation state
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | undefined>(undefined);
  const [pendingAction, setPendingAction] = useState<
    | { type: "nav"; section: SectionNav }
    | { type: "save_brief"; openForm?: boolean }
    | { type: "new_project" }
    | null
  >(null);

  const [section, setSection] = useState<SectionNav>("quick");
  const [creatingProjectMode, setCreatingProjectMode] = useState(false);

  // Projects & Notifications state
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [activeProject, setActiveProject] = useState<ProjectRecord | null>(null);
  const [activeForm, setActiveForm] = useState<ProjectForm | null>(null);
  const [activeSubmissions, setActiveSubmissions] = useState<FormSubmission[]>([]);
  const [savingProject, setSavingProject] = useState<"idle" | "saving" | "saved">("idle");
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [clientNameInput, setClientNameInput] = useState("");

  // Quick brief / intake & review state
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [requestText, setRequestText] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeQuote, setActiveQuote] = useState<VerifiedQuote | null>(null);
  const [briefEdits, setBriefEdits] = useState<Record<string, string>>({});
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [questionEdits, setQuestionEdits] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<WorkspaceTab>("overview");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [reading, setReading] = useState(false);
  const [editing, setEditing] = useState(true);
  const [showEvidence, setShowEvidence] = useState(false);
  const [title, setTitle] = useState("");
  const [filter, setFilter] = useState<BriefStatus | "all">("all");
  const [partial, setPartial] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const help = useRef<HTMLDialogElement>(null);
  const review = useRef<HTMLElement>(null);
  const analyzedText = useRef("");
  const saveTimer = useRef<number | null>(null);

  const sources = selectedSources(files, requestText);
  const sourceKey = JSON.stringify(sources);
  const total = sources.reduce((sum, source) => sum + source.text.length, 0);
  const limited = sources.length > 300 || total > 100000;
  const canAnalyze =
    !reading && !loading && !limited && sources.length > 0 && requestText.length <= 10000;
  const incomplete = files.some((f) => f.warning || f.excluded?.length);
  const documentCount = files.filter((f) => f.parts.length > (f.excluded?.length ?? 0)).length;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4000);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try {
      localStorage.setItem("briefready-theme", dark ? "dark" : "light");
    } catch {
      // Ignore storage unavailable
    }
  }, [dark]);

  const refreshAccountData = useCallback(async () => {
    setProjectsLoading(true);
    setNotificationsLoading(true);
    try {
      const [projList, notifRes] = await Promise.all([listProjects(), listNotifications()]);
      setProjects(projList);
      setNotifications(notifRes.notifications);
    } catch {
      // Ignore transient refresh failure; user actions surface specific errors
    } finally {
      setProjectsLoading(false);
      setNotificationsLoading(false);
    }
  }, []);

  const loadSavedProjectIntoWorkspace = useCallback(
    async (projectId: string, initialTab: WorkspaceTab = "overview") => {
      setLoading(true);
      setError(null);
      try {
        const detail = await getProject(projectId);
        const p = detail.project;
        setActiveProject(p);
        setActiveForm(detail.form);
        setActiveSubmissions(detail.submissions);
        setTitle(p.title);
        setClientNameInput(p.clientName);
        setBriefEdits(p.briefEdits);
        setCheckedItems(p.checkedItems);
        setQuestionEdits(p.questionEdits);
        setPartial(p.partial);
        setEditing(false);
        setFiles([]);
        setRequestText("");
        setFilter("all");
        setTab(initialTab);
        setSection("projects");
        setCreatingProjectMode(false);
        setResult({
          workflows: p.workflows,
          maskedSources: p.sources,
          warnings: p.warnings,
          categories: p.categories,
          brief: p.brief,
          checklist: p.checklist,
          questions: p.questions,
          rejectedQuotes: p.rejectedQuotes,
          updatedFields: p.updatedFields,
          meta: p.meta,
        });
        analyzedText.current = JSON.stringify(p.sources);
        setSavingProject("saved");
        window.scrollTo(0, 0);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not open project.");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // Restore any brief stashed right before Google OAuth redirect
  const restorePendingProjectSave = useCallback(async () => {
    try {
      const raw = sessionStorage.getItem(PENDING_SAVE_KEY);
      if (!raw) return;
      sessionStorage.removeItem(PENDING_SAVE_KEY);
      const pending = JSON.parse(raw) as PendingSavePayload;
      if (!pending || Date.now() - pending.savedAt > 15 * 60 * 1000) return;

      const saved = await createProject({
        title: pending.title,
        categories: pending.categories,
        sources: pending.sources,
        brief: pending.result.brief,
        briefEdits: pending.briefEdits,
        checklist: pending.result.checklist,
        checkedItems: pending.checkedItems,
        questions: pending.result.questions,
        questionEdits: pending.questionEdits,
        workflows: pending.result.workflows,
        rejectedQuotes: pending.result.rejectedQuotes,
        warnings: pending.result.warnings,
        meta: pending.result.meta,
        partial: pending.partial,
      });
      await refreshAccountData();
      await loadSavedProjectIntoWorkspace(
        saved.id,
        pending.openFormAfterSave ? "form" : "overview",
      );
      showToast("Brief saved to your Projects!");
    } catch {
      // Ignore invalid or expired pending save
    }
  }, [loadSavedProjectIntoWorkspace, refreshAccountData, showToast]);

  // Initial config, frameworks, and auth hydration
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    Promise.all([fetchConfig(), fetchFrameworks()])
      .then(async ([cfg, fw]) => {
        if (!active) return;
        setConfig(cfg);
        setFrameworks(fw.frameworks);
        setAiMode(fw.aiMode);

        if (cfg.authMode === "supabase") {
          const supabase = getSupabaseClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
          if (!supabase) return;

          const { data } = await supabase.auth.getSession();
          if (active && data.session) {
            setAuthToken(data.session.access_token);
            setUser(mapSupabaseUser(data.session.user));
            await refreshAccountData();
            await restorePendingProjectSave();
          }

          const { data: sub } = supabase.auth.onAuthStateChange(async (_event, session) => {
            if (!active) return;
            if (session) {
              setAuthToken(session.access_token);
              setUser(mapSupabaseUser(session.user));
              await refreshAccountData();
              await restorePendingProjectSave();
            } else {
              setAuthToken(null);
              setUser(null);
              setProjects([]);
              setNotifications([]);
              setActiveProject(null);
            }
          });
          unsubscribe = () => sub.subscription.unsubscribe();
        } else {
          try {
            const rawLocal = sessionStorage.getItem(LOCAL_AUTH_KEY);
            if (rawLocal) {
              const parsed = JSON.parse(rawLocal) as { token: string; user: AuthUser };
              if (parsed.token) {
                setAuthToken(parsed.token);
                const me = await fetchMe();
                if (active) {
                  setUser(me.user);
                  await refreshAccountData();
                }
              }
            }
          } catch {
            setAuthToken(null);
            sessionStorage.removeItem(LOCAL_AUTH_KEY);
          }
        }
      })
      .catch(() => {
        if (active) {
          setError("Could not reach the BriefReady server. Check that the backend is running.");
        }
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [refreshAccountData, restorePendingProjectSave]);

  // Poll notifications gently when signed in so client form submissions appear live
  useEffect(() => {
    if (!user) return;
    const poll = () => {
      listNotifications()
        .then((res) => setNotifications(res.notifications))
        .catch(() => undefined);
    };
    const interval = window.setInterval(poll, 25000);
    window.addEventListener("focus", poll);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", poll);
    };
  }, [user]);

  // Auto-save edits inside an active Saved Project
  useEffect(() => {
    if (!activeProject || !user) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    setSavingProject("saving");
    saveTimer.current = window.setTimeout(async () => {
      try {
        const updated = await updateProject(activeProject.id, {
          title: title.trim() || activeProject.title,
          clientName: clientNameInput,
          briefEdits,
          checkedItems,
          questionEdits,
        });
        setActiveProject(updated);
        setSavingProject("saved");
      } catch {
        setSavingProject("idle");
      }
    }, 650);

    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [title, clientNameInput, briefEdits, checkedItems, questionEdits]); // eslint-disable-line react-hooks/exhaustive-deps

  function resetEdits() {
    setBriefEdits({});
    setCheckedItems({});
    setQuestionEdits({});
  }

  function stashForOAuthRedirect(openFormAfterSave = false) {
    if (!result) return;
    const payload: PendingSavePayload = {
      title: title.trim() || result.projectTitle || projectTitle(result),
      categories: result.categories,
      sources,
      result,
      briefEdits,
      checkedItems,
      questionEdits,
      partial,
      openFormAfterSave,
      savedAt: Date.now(),
    };
    try {
      sessionStorage.setItem(PENDING_SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage failure
    }
  }

  async function saveCurrentBriefAsProject(openFormAfterSave = false) {
    if (!result) return;
    if (!user) {
      setPendingAction({ type: "save_brief", openForm: openFormAfterSave });
      setAuthReason(
        openFormAfterSave
          ? "Sign in to save this brief as a Project and generate a shareable client form."
          : "Sign in to save this brief permanently to your Projects.",
      );
      setAuthModalOpen(true);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const requestedTitle = title.trim() || result.projectTitle || projectTitle({ ...result, sources: result.maskedSources });
      const saved = await createProject({
        title: requestedTitle,
        categories: result.categories,
        sources,
        brief: result.brief,
        briefEdits,
        checklist: result.checklist,
        checkedItems,
        questions: result.questions,
        questionEdits,
        workflows: result.workflows,
        rejectedQuotes: result.rejectedQuotes,
        warnings: result.warnings,
        meta: result.meta,
        partial,
      });
      await refreshAccountData();
      await loadSavedProjectIntoWorkspace(saved.id, openFormAfterSave ? "form" : "overview");
      showToast(
        saved.title !== requestedTitle
          ? `Saved as "${saved.title}" to avoid a duplicate name.`
          : "Saved to Projects!",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save project.");
    } finally {
      setLoading(false);
    }
  }

  async function runAnalysis(categories = selectedCategories) {
    if (!canAnalyze) return;
    if (
      stale &&
      (Object.keys(briefEdits).length ||
        Object.keys(questionEdits).length ||
        Object.keys(checkedItems).length) &&
      !window.confirm("Analyzing new sources will replace your current edits and checklist. Continue?")
    ) {
      return;
    }
    if (
      incomplete &&
      !window.confirm(
        "Some files or passages are skipped, excluded, or have warnings. Analyze only the included text?",
      )
    ) {
      return;
    }
    setLoading(true);
    setError(null);
    setActiveQuote(null);
    try {
      const data = await analyzeRequest({
        sources,
        documents: files.length > 0,
        categories: categories.length ? categories : undefined,
      });

      const manuallyNamed = result && title.trim() && title !== result.projectTitle;
      const computedTitle = manuallyNamed && !creatingProjectMode
        ? title.trim()
        : data.projectTitle || projectTitle({ ...data, sources: data.maskedSources });

      if (creatingProjectMode && user && data.categories.length > 0) {
        const saved = await createProject({
          title: computedTitle,
          clientName: clientNameInput.trim(),
          categories: data.categories,
          sources,
          brief: data.brief,
          briefEdits: {},
          checklist: data.checklist,
          checkedItems: {},
          questions: data.questions,
          questionEdits: {},
          workflows: data.workflows,
          rejectedQuotes: data.rejectedQuotes,
          warnings: data.warnings,
          meta: data.meta,
          partial: incomplete,
        });
        await refreshAccountData();
        await loadSavedProjectIntoWorkspace(saved.id, "overview");
        showToast("Project created and saved!");
        return;
      }

      if (analyzedText.current !== sourceKey || !title) {
        resetEdits();
      }
      setTitle(computedTitle);
      analyzedText.current = sourceKey;
      setFilter("all");
      setPartial(incomplete);
      setTab("overview");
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

  function handleResetToQuickBrief() {
    setActiveProject(null);
    setActiveForm(null);
    setActiveSubmissions([]);
    setCreatingProjectMode(false);
    setSection("quick");
    setFiles([]);
    setEditing(true);
    setShowEvidence(false);
    setTitle("");
    setClientNameInput("");
    setRequestText("");
    setSelectedCategories([]);
    setResult(null);
    setError(null);
    setActiveQuote(null);
    setTab("overview");
    resetEdits();
    window.scrollTo(0, 0);
    document.getElementById("request-input")?.focus({ preventScroll: true });
  }

  function startNewProjectFlow() {
    if (!user) {
      setPendingAction({ type: "new_project" });
      setAuthReason("Sign in to create and save a new client Project.");
      setAuthModalOpen(true);
      return;
    }
    setActiveProject(null);
    setActiveForm(null);
    setActiveSubmissions([]);
    setCreatingProjectMode(true);
    setSection("projects");
    setFiles([]);
    setEditing(true);
    setShowEvidence(false);
    setTitle("");
    setClientNameInput("");
    setRequestText("");
    setSelectedCategories([]);
    setResult(null);
    setError(null);
    setActiveQuote(null);
    setTab("overview");
    resetEdits();
    window.scrollTo(0, 0);
  }

  function navigateSection(target: SectionNav) {
    if (target !== "quick" && !user) {
      setPendingAction({ type: "nav", section: target });
      setAuthReason(
        target === "projects"
          ? "Sign in to view and manage your saved Projects."
          : "Sign in to view client form submission notifications.",
      );
      setAuthModalOpen(true);
      return;
    }

    setError(null);
    setSection(target);
    if (target === "projects") {
      setActiveProject(null);
      setCreatingProjectMode(false);
      setResult(null);
      setEditing(false);
      void refreshAccountData();
    } else if (target === "notifications") {
      setActiveProject(null);
      setCreatingProjectMode(false);
      void refreshAccountData();
    } else if (target === "quick") {
      if (activeProject) {
        handleResetToQuickBrief();
      } else {
        setCreatingProjectMode(false);
        setEditing(!result);
      }
    }
  }

  async function handleAuthSuccess(loggedUser: AuthUser, token: string) {
    setAuthToken(token);
    setUser(loggedUser);
    setAuthModalOpen(false);
    if (config?.authMode === "local") {
      try {
        sessionStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify({ token, user: loggedUser }));
      } catch {
        // Ignore storage unavailable
      }
    }
    await refreshAccountData();

    const action = pendingAction;
    setPendingAction(null);
    if (action?.type === "save_brief") {
      if (result) {
        setLoading(true);
        try {
          const saved = await createProject({
            title: title.trim() || result.projectTitle || projectTitle(result),
            categories: result.categories,
            sources,
            brief: result.brief,
            briefEdits,
            checklist: result.checklist,
            checkedItems,
            questions: result.questions,
            questionEdits,
            workflows: result.workflows,
            rejectedQuotes: result.rejectedQuotes,
            warnings: result.warnings,
            meta: result.meta,
            partial,
          });
          await refreshAccountData();
          await loadSavedProjectIntoWorkspace(saved.id, action.openForm ? "form" : "overview");
          showToast("Brief saved to your Projects!");
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not save project.");
        } finally {
          setLoading(false);
        }
      }
    } else if (action?.type === "new_project") {
      setActiveProject(null);
      setCreatingProjectMode(true);
      setSection("projects");
      setEditing(true);
      setResult(null);
    } else if (action?.type === "nav") {
      setSection(action.section);
      setActiveProject(null);
    }
  }

  async function handleSignOut() {
    if (config?.authMode === "supabase") {
      const supabase = getSupabaseClient(config.supabaseUrl, config.supabaseAnonKey);
      await supabase?.auth.signOut();
    } else {
      sessionStorage.removeItem(LOCAL_AUTH_KEY);
    }
    setAuthToken(null);
    setUser(null);
    setProjects([]);
    setNotifications([]);
    handleResetToQuickBrief();
  }

  async function handleClientUpdateSubmit(payload: {
    text?: string;
    name?: string;
    sources?: SourceInput[];
  }) {
    if (!activeProject) return;
    const { project: updated, newlyUpdatedFields } = await updateProjectWithClientInfo(
      activeProject.id,
      payload,
    );
    setActiveProject(updated);
    setResult({
      workflows: updated.workflows,
      maskedSources: updated.sources,
      warnings: updated.warnings,
      categories: updated.categories,
      brief: updated.brief,
      checklist: updated.checklist,
      questions: updated.questions,
      rejectedQuotes: updated.rejectedQuotes,
      updatedFields: updated.updatedFields,
      meta: updated.meta,
    });
    await refreshAccountData();
    showToast(
      newlyUpdatedFields.length > 0
        ? `Updated brief — ${newlyUpdatedFields.length} field${newlyUpdatedFields.length === 1 ? "" : "s"} refreshed.`
        : "Client notes added to project.",
    );
  }

  const categoryLabels = Object.fromEntries(frameworks.map((fw) => [fw.category, fw.label]));
  const sample = result?.meta?.isSampleData ?? aiMode === "fake-sample";
  const stale = Boolean(!activeProject && result && analyzedText.current !== sourceKey);
  const prompts = Object.fromEntries(
    frameworks.flatMap((fw) => fw.fields.map((f) => [fw.category + ":" + f.id, f.question])),
  );
  const draft =
    result &&
    buildDraft(result, title, categoryLabels, briefEdits, questionEdits, partial, prompts);

  function openDraft(status: BriefStatus | "all") {
    setFilter(status);
    setTab("brief");
    review.current?.scrollIntoView({ block: "start" });
  }

  const blockers = result?.questions.filter((q) => q.priority === 1) ?? [];
  const confirmed = result?.brief.filter((i) => i.status === "confirmed") ?? [];
  const unreadNotifications = notifications.filter((n) => !n.isRead).length;
  const readinessPct =
    result && result.brief.length > 0
      ? Math.round((confirmed.length / result.brief.length) * 100)
      : 0;
  const checklistDoneCount = Object.values(checkedItems).filter(Boolean).length;

  function reveal(quote: VerifiedQuote | null) {
    setActiveQuote(quote);
    setShowEvidence(true);
  }

  function tabBadge(id: WorkspaceTab): string | null {
    if (!result) return null;
    if (id === "brief") return String(result.brief.length);
    if (id === "checklist") return `${checklistDoneCount}/${result.checklist.length}`;
    if (id === "questions") return String(result.questions.length);
    if (id === "form" && activeSubmissions.length > 0) return String(activeSubmissions.length);
    return null;
  }

  const workspaceTabs = activeProject
    ? [
        ...baseTabs,
        { id: "form" as const, label: activeForm ? "Client form" : "Generate form", icon: FileSpreadsheet },
      ]
    : baseTabs;

  const showWorkspace =
    section === "quick" || Boolean(activeProject) || creatingProjectMode;

  return (
    <>
      <header className="topbar">
        <div className="wrap bar-content">
          <div className="bar-left">
            <button
              type="button"
              className="brand"
              onClick={() => {
                setSection("quick");
                if (activeProject) handleResetToQuickBrief();
              }}
            >
              <img src="/mark.svg" alt="" width="32" height="32" />
              <span>BriefReady</span>
            </button>

            <nav className="primary-nav" aria-label="Primary sections">
              <button
                type="button"
                className={section === "quick" && !activeProject && !creatingProjectMode ? "nav-pill active" : "nav-pill"}
                onClick={() => navigateSection("quick")}
              >
                <PenLine size={15} />
                <span>Quick Brief</span>
              </button>
              <button
                type="button"
                className={section === "projects" || Boolean(activeProject) || creatingProjectMode ? "nav-pill active" : "nav-pill"}
                onClick={() => navigateSection("projects")}
              >
                <FolderKanban size={15} />
                <span>Projects</span>
                {user && projects.length > 0 && <span className="nav-count">{projects.length}</span>}
              </button>
              <button
                type="button"
                className={section === "notifications" ? "nav-pill active" : "nav-pill"}
                onClick={() => navigateSection("notifications")}
              >
                <Bell size={15} />
                <span>Notifications</span>
                {unreadNotifications > 0 && (
                  <span className="nav-badge">{unreadNotifications}</span>
                )}
              </button>
            </nav>
          </div>

          <div className="utilities">
            <span
              className={sample ? "mode-pill sample" : "mode-pill live"}
              title={
                sample
                  ? "Using local rule-based preview analyzer"
                  : "Connected to Microsoft Foundry agent"
              }
            >
              {sample ? "Sample mode" : aiMode ? "Microsoft Foundry" : "Connecting…"}
            </span>
            <button
              type="button"
              className="icon-label-btn"
              aria-label="How BriefReady works"
              onClick={() => help.current?.showModal()}
            >
              <CircleHelp size={17} />
              <span className="hide-mobile">Guide</span>
            </button>
            <button
              type="button"
              className="theme-btn"
              aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            {user ? (
              <div className="user-menu">
                <div className="user-chip" title={user.email}>
                  {user.avatarUrl ? (
                    <img src={user.avatarUrl} alt="" className="user-avatar" />
                  ) : (
                    <span className="user-avatar-fallback">
                      <UserRound size={14} />
                    </span>
                  )}
                  <span className="hide-mobile user-name">{user.name || user.email}</span>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Sign out"
                  title="Sign out"
                  onClick={() => void handleSignOut()}
                >
                  <LogOut size={16} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => {
                  setPendingAction(null);
                  setAuthReason(undefined);
                  setAuthModalOpen(true);
                }}
              >
                <LogIn size={15} />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <dialog ref={help} className="guide-dialog" aria-labelledby="guide">
        <div className="panel-header">
          <h2 id="guide">How BriefReady works</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => help.current?.close()}>
            <X size={20} />
          </button>
        </div>
        <ol className="guide-steps">
          <li>
            <strong>Quick Brief (No login needed):</strong> Paste a client message or upload PDF, Word, PowerPoint, or ZIP files. BriefReady extracts confirmed facts, flags vague wording, and builds a checklist + priority questions. Export PDF or Word anytime—nothing is saved on refresh.
          </li>
          <li>
            <strong>Projects (Sign in required):</strong> Save any client request as a Project so you keep every detail, update the brief whenever new client messages arrive, and avoid starting from scratch.
          </li>
          <li>
            <strong>Client Forms & Notifications:</strong> In any saved Project’s <em>Questions</em> tab, click <em>Generate form</em> to customize questions and send a link to your client. When the client submits answers, BriefReady automatically updates your brief and notifies you in the <em>Notifications</em> tab.
          </li>
        </ol>
        {sample && (
          <p className="notice">
            Sample mode runs a local rule-based preview analyzer without calling Microsoft Foundry.
          </p>
        )}
      </dialog>

      <AuthModal
        open={authModalOpen}
        reason={authReason}
        config={config}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingAction(null);
        }}
        onSuccess={(u, tok) => void handleAuthSuccess(u, tok)}
        onBeforeOAuthRedirect={() => {
          if (pendingAction?.type === "save_brief") {
            stashForOAuthRedirect(pendingAction.openForm);
          }
        }}
      />

      {activeProject && (
        <ClientUpdateModal
          open={updateModalOpen}
          projectTitle={activeProject.title}
          onClose={() => setUpdateModalOpen(false)}
          onSubmitUpdate={handleClientUpdateSubmit}
        />
      )}

      {toast && (
        <div className="toast-banner" role="status">
          <Check size={16} />
          <span>{toast}</span>
        </div>
      )}

      <main className={result?.categories.length ? "wrap reporting" : "wrap"}>
        {error && (
          <div className="alert error" role="alert">
            {error}
          </div>
        )}

        {section === "projects" && !activeProject && !creatingProjectMode && (
          <ProjectsView
            projects={projects}
            loading={projectsLoading}
            categoryLabels={categoryLabels}
            onNewProject={startNewProjectFlow}
            onOpenProject={(id) => void loadSavedProjectIntoWorkspace(id)}
            onDeleteProject={async (id) => {
              await deleteProject(id);
              await refreshAccountData();
              showToast("Project deleted.");
            }}
          />
        )}

        {section === "notifications" && (
          <NotificationsView
            notifications={notifications}
            loading={notificationsLoading}
            onOpenProject={(projectId, notifId) => {
              void markNotificationRead(notifId).then(() => refreshAccountData());
              void loadSavedProjectIntoWorkspace(projectId, "brief");
            }}
            onMarkRead={(id) => {
              void markNotificationRead(id).then(() => refreshAccountData());
            }}
            onMarkAllRead={() => {
              void markAllNotificationsRead().then(() => refreshAccountData());
            }}
          />
        )}

        {showWorkspace && (
          <>
            {creatingProjectMode && !activeProject && (
              <div className="context-banner project-create-banner">
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => navigateSection("projects")}
                >
                  <ArrowLeft size={15} />
                  <span>Back to Projects</span>
                </button>
                <div>
                  <strong>New Project</strong>
                  <span>
                    {" "}
                    — Add one client request below. When you click <em>Create & save project</em>, it is saved to your account.
                  </span>
                </div>
              </div>
            )}

            {!result?.categories.length && !creatingProjectMode && (
              <section className="hero">
                <div className="hero-grid">
                  <div className="hero-copy">
                    <div className="hero-badge">
                      <ShieldCheck size={13} />
                      <span>Free · No sign-up</span>
                    </div>
                    <h1>
                      Messy messages in.
                      <br />
                      <span className="hero-accent">Clear briefs out.</span>
                    </h1>
                    <p className="hero-lead">
                      Paste a message or drop in a folder. Export a free brief, or save the project and send your client a form.
                    </p>
                    <div className="hero-cta-row">
                      <button
                        type="button"
                        className="btn-primary btn-lg"
                        onClick={() => {
                          const el = document.getElementById("brief-composer");
                          el?.scrollIntoView({ behavior: "smooth", block: "start" });
                          setTimeout(() => document.getElementById("request-input")?.focus({ preventScroll: true }), 350);
                        }}
                      >
                        <Plus size={17} />
                        <span>New Quick Brief</span>
                      </button>
                      <button
                        type="button"
                        className="btn-secondary btn-lg"
                        onClick={() => navigateSection("projects")}
                      >
                        <FolderKanban size={16} />
                        <span>{user ? "My Projects" : "Projects"}</span>
                      </button>
                    </div>

                    <div className="mini-steps" aria-label="Workflow steps">
                      <span><b className="mono">01</b> Drop text or files</span>
                      <i aria-hidden="true">→</i>
                      <span><b className="mono">02</b> Brief & gaps</span>
                      <i aria-hidden="true">→</i>
                      <span><b className="mono">03</b> Export or form</span>
                    </div>
                  </div>
                  <div className="hero-visual">
                    <BackgroundArt />
                  </div>
                </div>
              </section>
            )}

            <div className="workspace">
              {editing && !activeProject && (
                <>
                  {creatingProjectMode && (
                    <div className="client-name-bar">
                      <label className="field-stack">
                        <span>Client name (optional)</span>
                        <input
                          type="text"
                          maxLength={100}
                          value={clientNameInput}
                          placeholder="e.g., FreshBake Bakery"
                          onChange={(e) => setClientNameInput(e.target.value)}
                        />
                      </label>
                    </div>
                  )}
                  <SourcePanel
                    requestText={requestText}
                    onChangeText={setRequestText}
                    onReset={handleResetToQuickBrief}
                    hasResults={Boolean(result)}
                    onAnalyze={() => void runAnalysis()}
                    loading={loading || reading}
                    attachments={{
                      files,
                      setFiles,
                      busy: reading || loading,
                      reading,
                      onRead: setReading,
                    }}
                    canAnalyze={canAnalyze}
                    frameworks={frameworks}
                    selected={selectedCategories}
                    onSelect={(categories) => {
                      if (result && !stale && !creatingProjectMode) void runAnalysis(categories);
                      else setSelectedCategories(categories);
                    }}
                    analyzeLabel={creatingProjectMode ? "Create & save project" : "Generate brief"}
                  />
                </>
              )}

              {editing && files.length > 0 && (
                <p className={limited ? "notice" : "coverage"} role="status">
                  {documentCount} {documentCount === 1 ? "file" : "files"} · {sources.length} / 300 passages ·{" "}
                  {total.toLocaleString()} / 100,000 characters.
                  {limited && " Exclude some passages or remove files before analyzing."}
                </p>
              )}

              {showEvidence && result && (
                <Evidence
                  sources={result.maskedSources}
                  quote={activeQuote}
                  onClose={() => setShowEvidence(false)}
                />
              )}

              {result?.categories.length && !loading ? (
                <div className="report-head">
                  <div className="report-head-left">
                    <div className="report-meta-row">
                      {activeProject ? (
                        <button
                          type="button"
                          className="btn-link-back"
                          onClick={() => navigateSection("projects")}
                        >
                          <ArrowLeft size={14} />
                          <span>All Projects</span>
                        </button>
                      ) : (
                        <span className="session-badge temporary">
                          <Clock3 size={13} />
                          <span>Quick session · Not saved on refresh</span>
                        </span>
                      )}
                      <span className="eyebrow">
                        {result.categories.map((c) => categoryLabels[c] ?? c).join(" · ")}
                      </span>
                      <span className="readiness-pill mono">
                        {readinessPct}% ready
                      </span>
                      {activeProject && (
                        <span className="save-indicator">
                          {savingProject === "saving"
                            ? "Saving changes…"
                            : savingProject === "saved"
                              ? "Saved to account"
                              : ""}
                        </span>
                      )}
                    </div>

                    <label className="title-input">
                      <textarea
                        rows={1}
                        value={title}
                        maxLength={120}
                        aria-label="Project title"
                        placeholder="Project brief"
                        onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
                      />
                      <Pencil size={17} />
                    </label>

                    {activeProject && (
                      <div className="project-client-inline">
                        <label>
                          <span>Client:</span>
                          <input
                            type="text"
                            value={clientNameInput}
                            maxLength={100}
                            placeholder="Add client name"
                            onChange={(e) => setClientNameInput(e.target.value)}
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  <div className="report-actions">
                    <ReadinessRing percent={readinessPct} size={46} stroke={4.5} />
                    {activeProject ? (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => setUpdateModalOpen(true)}
                      >
                        <MessageSquarePlus size={16} />
                        <span>Add client update</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={reading}
                          className="btn-secondary"
                          onClick={() => {
                            setEditing(!editing);
                            window.scrollTo(0, 0);
                          }}
                        >
                          {editing ? "Hide input" : "Edit request"}
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => void saveCurrentBriefAsProject(false)}
                        >
                          <BookmarkPlus size={16} />
                          <span>Save to Projects</span>
                        </button>
                      </>
                    )}
                    {draft && <ExportBrief draft={draft} disabled={stale || reading} />}
                  </div>
                </div>
              ) : null}

              {(result || loading) && (
                <section className="review" ref={review} aria-label="Analysis results">
                  {loading || !result?.categories.length ? (
                    <div className="empty" role="status">
                      {loading ? (
                        <div className="analyzing-stage">
                          <div className="analyzing-pulse" aria-hidden="true">
                            <LoaderCircle className="spin" size={26} />
                          </div>
                          <h2>Building your brief…</h2>
                          <div className="analyzing-bar" aria-hidden="true"><span /></div>
                          <div className="analyzing-chips mono">
                            <span>Masking PII</span>
                            <span>Matching playbook</span>
                            <span>Verifying quotes</span>
                          </div>
                        </div>
                      ) : (
                        <>
                          <h2>No category matched</h2>
                          <p>Pick a category above and run again.</p>
                        </>
                      )}
                    </div>
                  ) : (
                    <>
                      <nav className="workspace-tabs" aria-label="Result views">
                        {workspaceTabs.map((item) => {
                          const badge = tabBadge(item.id);
                          return (
                            <button
                              type="button"
                              key={item.id}
                              aria-pressed={tab === item.id}
                              onClick={() => {
                                setTab(item.id);
                                review.current?.scrollIntoView({ block: "start" });
                              }}
                            >
                              <item.icon size={15} />
                              <span>{item.label}</span>
                              {badge && <span className="tab-count mono">{badge}</span>}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          className="back"
                          aria-label="View masked sources"
                          onClick={() => reveal(null)}
                        >
                          <FolderOpen size={15} />
                          <span>Sources ({result.maskedSources.length})</span>
                        </button>
                      </nav>

                      <div className="results" key={tab}>
                        {stale && (
                          <p role="status" className="notice">
                            Showing results for your previous text. Click Generate brief above to re-analyze.
                          </p>
                        )}

                        <div className="result-info">
                          <span>
                            {result.maskedSources.length} source{" "}
                            {result.maskedSources.length === 1 ? "passage" : "passages"} ·{" "}
                            {partial ? "Partial selection" : "All selected text analyzed"}
                          </span>
                          {!activeProject && (
                            <button
                              type="button"
                              disabled={reading}
                              onClick={handleResetToQuickBrief}
                            >
                              <Plus size={15} />
                              <span>New quick brief</span>
                            </button>
                          )}
                        </div>

                        {result.warnings.length > 0 && (
                          <p className="notice">{result.warnings.join(" ")}</p>
                        )}

                        {tab === "overview" && draft && (
                          <section className="overview">
                            <div className="metrics">
                              <button type="button" onClick={() => openDraft("confirmed")}>
                                <b>{confirmed.length}</b>
                                <span>Confirmed</span>
                              </button>
                              <button type="button" onClick={() => openDraft("unclear")}>
                                <b>{result.brief.filter((i) => i.status === "unclear").length}</b>
                                <span>Need clarification</span>
                              </button>
                              <button type="button" onClick={() => openDraft("missing")}>
                                <b>{result.brief.filter((i) => i.status === "missing").length}</b>
                                <span>Missing details</span>
                              </button>
                              <button type="button" onClick={() => setTab("questions")}>
                                <b>{blockers.length}</b>
                                <span>Blocking work</span>
                              </button>
                            </div>

                            <Workflows
                              result={result}
                              questions={questionEdits}
                              reviewField={(key) => {
                                openDraft("all");
                                requestAnimationFrame(() => {
                                  const input = document.getElementById("brief-" + key);
                                  input?.focus({ preventScroll: true });
                                  input?.scrollIntoView({ block: "center" });
                                });
                              }}
                            />

                            <div className="overview-columns">
                              <div>
                                <h2>Project summary</h2>
                                {!confirmed.length && !Object.keys(briefEdits).length && (
                                  <p className="muted-copy">No confirmed details extracted yet.</p>
                                )}
                                {draft.sections
                                  .filter((s) => !s.questions)
                                  .map((s) => (
                                    <section key={s.heading}>
                                      <h3>{s.heading}</h3>
                                      {s.lines.map((line, i) => (
                                        <p key={i}>{line}</p>
                                      ))}
                                    </section>
                                  ))}
                                <button type="button" className="btn-inline" onClick={() => openDraft("all")}>
                                  <span>Review & edit draft</span>
                                  <Pencil size={14} />
                                </button>
                              </div>

                              <div>
                                <h2>Before work starts</h2>
                                {blockers.length ? (
                                  blockers.map((q) => (
                                    <p key={q.fieldKey} className="blocker-line">
                                      {questionEdits[q.fieldKey] ?? q.text}
                                    </p>
                                  ))
                                ) : (
                                  <p className="muted-copy">No blocking questions left.</p>
                                )}
                                <button type="button" className="btn-inline" onClick={() => setTab("questions")}>
                                  <span>View all {result.questions.length} questions</span>
                                </button>

                                {activeProject && activeProject.updateHistory.length > 0 && (
                                  <div className="history-box">
                                    <h3>
                                      <History size={15} />
                                      <span>Project timeline</span>
                                    </h3>
                                    <ul>
                                      {activeProject.updateHistory.slice(0, 5).map((entry) => (
                                        <li key={entry.id}>
                                          <span>{entry.summary}</span>
                                          <time>
                                            {new Date(entry.createdAt).toLocaleDateString("en-GB", {
                                              day: "numeric",
                                              month: "short",
                                            })}
                                          </time>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            </div>
                          </section>
                        )}

                        {tab === "brief" && (
                          <BriefView
                            filter={filter}
                            setFilter={setFilter}
                            brief={result.brief}
                            categoryLabels={categoryLabels}
                            edits={briefEdits}
                            updatedFields={activeProject?.updatedFields ?? result.updatedFields}
                            onEdit={(key, value) =>
                              setBriefEdits((prev) => ({ ...prev, [key]: value }))
                            }
                            onSelectQuote={reveal}
                          />
                        )}

                        {(tab === "questions" || tab === "checklist") && (
                          <ChecklistAndQuestions
                            view={tab}
                            categoryLabels={categoryLabels}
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
                            isSavedProject={Boolean(activeProject)}
                            hasForm={Boolean(activeForm)}
                            onOpenFormBuilder={() => {
                              if (activeProject) {
                                setTab("form");
                              } else {
                                void saveCurrentBriefAsProject(true);
                              }
                            }}
                          />
                        )}

                        {tab === "form" && activeProject && (
                          <FormBuilder
                            project={{ ...activeProject, title: title.trim() || activeProject.title }}
                            existingForm={activeForm}
                            submissions={activeSubmissions}
                            onSaved={(savedForm) => {
                              setActiveForm(savedForm);
                              void refreshAccountData();
                            }}
                            onBack={() => setTab("questions")}
                          />
                        )}
                      </div>
                    </>
                  )}
                </section>
              )}
            </div>

            {!result?.categories.length && !creatingProjectMode && !loading && (
              <>
                <CategoryWorkflowShowcase
                  frameworks={frameworks}
                  onTryCategory={(cat) => {
                    setSelectedCategories([cat]);
                    const el = document.getElementById("brief-composer");
                    el?.scrollIntoView({ behavior: "smooth", block: "start" });
                    setTimeout(() => document.getElementById("request-input")?.focus({ preventScroll: true }), 350);
                  }}
                />
                <ModesComparison
                  isSignedIn={Boolean(user)}
                  onStartQuick={() => {
                    const el = document.getElementById("brief-composer");
                    el?.scrollIntoView({ behavior: "smooth", block: "start" });
                    setTimeout(() => document.getElementById("request-input")?.focus({ preventScroll: true }), 350);
                  }}
                  onOpenProjects={() => navigateSection("projects")}
                />
              </>
            )}
          </>
        )}

        <footer className="site-footer-compact">
          <div className="brand">
            <img src="/mark.svg" alt="" width="24" height="24" />
            <span>BriefReady</span>
          </div>
          <div className="footer-pills mono">
            <span>PII masked</span>
            <span>PDF · DOCX</span>
            <span>{sample ? "Sample mode" : "Microsoft Foundry"}</span>
          </div>
          <div className="footer-links">
            <button type="button" onClick={() => navigateSection("quick")}>Quick Brief</button>
            <button type="button" onClick={() => navigateSection("projects")}>Projects</button>
            <button type="button" onClick={() => navigateSection("notifications")}>Notifications</button>
          </div>
        </footer>
      </main>
    </>
  );
}
