import { useState } from "react";
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  FilePlus2,
  FolderKanban,
  Link2,
  LoaderCircle,
  MessageSquarePlus,
  Trash2,
} from "lucide-react";
import type { ProjectSummary } from "../types.ts";
import { ReadinessRing } from "./Graphics.tsx";

type Props = {
  projects: ProjectSummary[];
  loading: boolean;
  categoryLabels: Record<string, string>;
  onNewProject: () => void;
  onOpenProject: (id: string) => void;
  onDeleteProject: (id: string) => Promise<void>;
};

function formatRelativeDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export function ProjectsView({
  projects,
  loading,
  categoryLabels,
  onNewProject,
  onOpenProject,
  onDeleteProject,
}: Props) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const avgReadiness = projects.length
    ? Math.round(
        projects.reduce(
          (sum, p) => sum + (p.totalCount > 0 ? (p.confirmedCount / p.totalCount) * 100 : 0),
          0,
        ) / projects.length,
      )
    : 0;
  const activeFormsCount = projects.filter((p) => p.hasForm && p.formActive).length;
  const totalReplies = projects.reduce((sum, p) => sum + p.submissionCount, 0);

  async function copyFormLink(project: ProjectSummary, e: React.MouseEvent) {
    e.stopPropagation();
    if (!project.shareToken) return;
    const url = `${window.location.origin}/form/${project.shareToken}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(project.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard error
    }
  }

  async function handleDelete(project: ProjectSummary, e: React.MouseEvent) {
    e.stopPropagation();
    if (
      !window.confirm(
        `Delete "${project.title}"? This also deletes its client form, submitted answers, and notifications.`,
      )
    ) {
      return;
    }
    setDeletingId(project.id);
    try {
      await onDeleteProject(project.id);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="projects-page" aria-labelledby="projects-heading">
      <div className="page-header">
        <div>
          <span className="eyebrow-pill">Saved Workspace</span>
          <h1 id="projects-heading" className="page-title">
            Projects
          </h1>
          <p className="page-subtitle">
            Each project holds one client request, its evolving brief, client updates, and a live questionnaire form.
          </p>
        </div>
        <button type="button" className="btn-primary" onClick={onNewProject}>
          <FilePlus2 size={17} />
          <span>New project</span>
        </button>
      </div>

      {projects.length > 0 && !loading && (
        <div className="dashboard-stats" aria-label="Projects summary">
          <div className="dash-stat-card">
            <span className="dash-stat-label">Saved projects</span>
            <strong className="mono">{projects.length}</strong>
          </div>
          <div className="dash-stat-card">
            <span className="dash-stat-label">Avg brief readiness</span>
            <strong className="mono accent">{avgReadiness}%</strong>
          </div>
          <div className="dash-stat-card">
            <span className="dash-stat-label">Active client forms</span>
            <strong className="mono">{activeFormsCount}</strong>
          </div>
          <div className="dash-stat-card">
            <span className="dash-stat-label">Client replies received</span>
            <strong className="mono">{totalReplies}</strong>
          </div>
        </div>
      )}

      {loading ? (
        <div className="surface-card empty-state">
          <LoaderCircle className="spin" size={26} />
          <h2>Loading your projects…</h2>
        </div>
      ) : projects.length === 0 ? (
        <div className="surface-card empty-state">
          <div className="empty-icon">
            <FolderKanban size={26} />
          </div>
          <h2>No saved projects yet</h2>
          <p>
            Start a new project to save a client request permanently, paste follow-up updates anytime, and send clients an auto-updating questionnaire link.
          </p>
          <button type="button" className="btn-primary" onClick={onNewProject}>
            <FilePlus2 size={17} />
            <span>Start your first project</span>
          </button>
        </div>
      ) : (
        <div className="projects-grid">
          {projects.map((project) => {
            const pct =
              project.totalCount > 0
                ? Math.round((project.confirmedCount / project.totalCount) * 100)
                : 0;

            return (
              <article
                key={project.id}
                className="project-card"
                onClick={() => onOpenProject(project.id)}
              >
                <div className="project-card-accent" aria-hidden="true" />
                <div className="project-card-top">
                  <div className="project-tags">
                    {project.categories.map((cat) => (
                      <span key={cat} className={`tag-pill cat-${cat}`}>
                        {categoryLabels[cat] ?? cat}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="icon-btn danger"
                    aria-label={`Delete ${project.title}`}
                    disabled={deletingId === project.id}
                    onClick={(e) => void handleDelete(project, e)}
                  >
                    {deletingId === project.id ? (
                      <LoaderCircle className="spin" size={15} />
                    ) : (
                      <Trash2 size={15} />
                    )}
                  </button>
                </div>

                <div className="project-title-row">
                  <div>
                    <h2 className="project-card-title">{project.title}</h2>
                    {project.clientName && (
                      <p className="project-client">{project.clientName}</p>
                    )}
                  </div>
                  <ReadinessRing percent={pct} size={46} stroke={4} />
                </div>

                <div className="project-progress">
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div className="project-stats-row">
                  <span className={project.blockerCount > 0 ? "stat-pill urgent" : "stat-pill"}>
                    {project.blockerCount} blocking
                  </span>
                  <span className="stat-pill">
                    {project.openQuestionCount} open questions
                  </span>
                  {project.hasForm && (
                    <span className="stat-pill accent">
                      <MessageSquarePlus size={12} />
                      {project.submissionCount}{" "}
                      {project.submissionCount === 1 ? "reply" : "replies"}
                    </span>
                  )}
                </div>

                <div className="project-card-footer">
                  <span className="project-date">
                    <Clock size={13} />
                    Updated {formatRelativeDate(project.updatedAt)}
                  </span>
                  <div className="project-card-actions">
                    {project.shareToken && project.formActive && (
                      <button
                        type="button"
                        className="btn-secondary btn-xs"
                        onClick={(e) => void copyFormLink(project, e)}
                      >
                        {copiedId === project.id ? <Check size={13} /> : <Copy size={13} />}
                        <span>{copiedId === project.id ? "Copied" : "Form link"}</span>
                      </button>
                    )}
                    {!project.hasForm && (
                      <span className="muted-mini">
                        <Link2 size={12} /> No form yet
                      </span>
                    )}
                    {project.hasForm && !project.formActive && (
                      <span className="muted-mini">
                        <span className="status-dot paused" /> Form paused
                      </span>
                    )}
                    <span className="open-link">
                      Open <ArrowRight size={14} />
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
