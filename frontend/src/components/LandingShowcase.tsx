import { useState } from "react";
import {
  ArrowRight,
  Check,
  CodeXml,
  Film,
  FolderKanban,
  Lock,
  Megaphone,
  Palette,
  PenLine,
  Tag,
  type LucideIcon,
} from "lucide-react";
import {
  CategoryIllustration,
  HeroFlowGraphic,
  MiniProjectsGraphic,
  MiniQuickGraphic,
  useReveal,
} from "./Graphics.tsx";
import type { FrameworkSummary } from "../types.ts";

const categoryIcons: Record<string, LucideIcon> = {
  technology: CodeXml,
  "creative-design": Palette,
  marketing: Megaphone,
  "media-production": Film,
  "writing-content": PenLine,
};

const categoryTone: Record<string, string> = {
  technology: "tech",
  "creative-design": "design",
  marketing: "marketing",
  "media-production": "media",
  "writing-content": "writing",
};

export function HeroPreviewCard() {
  return <HeroFlowGraphic />;
}

/**
 * Compact visual playbook explorer powered by the live loaded frameworks.
 */
export function CategoryWorkflowShowcase({
  frameworks,
  onTryCategory,
}: {
  frameworks: FrameworkSummary[];
  onTryCategory: (category: string) => void;
}) {
  const [selectedCat, setSelectedCat] = useState<string>("technology");
  const { ref, visible } = useReveal<HTMLElement>();

  if (!frameworks.length) return null;

  const active = frameworks.find((fw) => fw.category === selectedCat) ?? frameworks[0]!;
  const tone = categoryTone[active.category] ?? "tech";

  const stageOrder: string[] = [];
  const fieldsByStage = new Map<string, FrameworkSummary["fields"]>();
  for (const field of active.fields) {
    if (!fieldsByStage.has(field.stage)) {
      stageOrder.push(field.stage);
      fieldsByStage.set(field.stage, []);
    }
    fieldsByStage.get(field.stage)!.push(field);
  }

  return (
    <section
      ref={ref}
      className={`showcase-section reveal${visible ? " in-view" : ""}`}
      aria-labelledby="frameworks-showcase-title"
    >
      <div className="section-heading-row compact">
        <div>
          <span className="section-index mono">02 / PLAYBOOKS</span>
          <h2 id="frameworks-showcase-title">Built-in checklists</h2>
        </div>
        <div className="playbook-tabs" role="tablist" aria-label="Project categories">
          {frameworks.map((fw) => {
            const Icon = categoryIcons[fw.category] ?? Tag;
            const t = categoryTone[fw.category] ?? "tech";
            const isActive = fw.category === active.category;
            return (
              <button
                key={fw.category}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`playbook-tab ${t}${isActive ? " active" : ""}`}
                onClick={() => setSelectedCat(fw.category)}
              >
                <Icon size={14} />
                <span>{fw.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="playbook-panel" key={active.category}>
        <div className="playbook-hero-row">
          <div className="pb-art-wrap">
            <CategoryIllustration id={tone} />
          </div>
          <div className="pb-meta-copy">
            <strong>{active.label}</strong>
            <span className="mono">
              {stageOrder.length} stages · {active.fields.length} checks
            </span>
          </div>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => onTryCategory(active.category)}
          >
            <span>Try category</span>
            <ArrowRight size={14} />
          </button>
        </div>

        <div className="pipeline-track">
          <div className="pipeline-rail" aria-hidden="true" />
          {stageOrder.map((stageName, idx) => {
            const fields = fieldsByStage.get(stageName) ?? [];
            return (
              <div
                key={stageName}
                className="pipeline-node"
                style={{ ["--stagger" as string]: idx }}
              >
                <div className="pn-head">
                  <span className="pipeline-num mono">0{idx + 1}</span>
                  <h3>{stageName}</h3>
                </div>
                <div className="pn-tags">
                  {fields.map((f) => (
                    <span key={f.id} className="pn-pill">
                      <span className={`prio-dot p${f.priority}`} />
                      {f.label}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/**
 * Crisp visual comparison between Quick Brief and Saved Projects.
 */
export function ModesComparison({
  isSignedIn,
  onStartQuick,
  onOpenProjects,
}: {
  isSignedIn: boolean;
  onStartQuick: () => void;
  onOpenProjects: () => void;
}) {
  const { ref, visible } = useReveal<HTMLElement>();

  return (
    <section
      ref={ref}
      className={`showcase-section reveal${visible ? " in-view" : ""}`}
      aria-labelledby="modes-heading"
    >
      <div className="section-heading-row compact">
        <div>
          <span className="section-index mono">03 / MODES</span>
          <h2 id="modes-heading">Quick or saved</h2>
        </div>
      </div>

      <div className="modes-grid">
        <article className="mode-card quick-card">
          <div className="mode-art-banner">
            <img src="/art/brief-seal.jpg" alt="" className="mode-3d-sticker" />
            <MiniQuickGraphic />
          </div>
          <div className="mode-card-head">
            <h3>Quick Brief</h3>
            <span className="mode-card-tag">No login</span>
          </div>
          <ul className="mode-features compact">
            <li>
              <Check size={14} />
              <span>Free PDF & Word export</span>
            </li>
            <li>
              <Check size={14} />
              <span>Auto-masked inputs</span>
            </li>
            <li className="muted-item">
              <Check size={14} />
              <span>Clears on refresh</span>
            </li>
          </ul>
          <button type="button" className="btn-secondary full-width" onClick={onStartQuick}>
            <span>Start Quick Brief</span>
            <ArrowRight size={15} />
          </button>
        </article>

        <article className="mode-card pro-card">
          <div className="mode-art-banner pro">
            <img src="/art/form-envelope.jpg" alt="" className="mode-3d-sticker" />
            <MiniProjectsGraphic />
          </div>
          <div className="mode-card-head">
            <h3>Projects & Forms</h3>
            <span className="mode-card-tag emerald">Google Sign-In</span>
          </div>
          <ul className="mode-features compact">
            <li>
              <Check size={14} />
              <span>Saved briefs & updates</span>
            </li>
            <li>
              <Check size={14} />
              <span>Customizable client forms</span>
            </li>
            <li>
              <Check size={14} />
              <span>Auto-sync & notifications</span>
            </li>
          </ul>
          <button type="button" className="btn-primary full-width" onClick={onOpenProjects}>
            {isSignedIn ? <FolderKanban size={15} /> : <Lock size={15} />}
            <span>{isSignedIn ? "Open Projects" : "Sign in with Google"}</span>
            <ArrowRight size={15} />
          </button>
        </article>
      </div>
    </section>
  );
}
