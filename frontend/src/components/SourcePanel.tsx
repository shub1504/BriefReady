import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ClipboardPaste,
  CodeXml,
  Film,
  Megaphone,
  MessageSquareText,
  Palette,
  PenLine,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
  type LucideIcon,
} from "lucide-react";
import { Attachments } from "./Attachments.tsx";
import { CategoryIllustration } from "./Graphics.tsx";
import type { FrameworkSummary, MaskedSource } from "../types.ts";

export const MAX_CHARS = 10_000;

export const EXAMPLE_REQUESTS = [
  {
    id: "tech",
    label: "Booking app",
    category: "technology",
    tag: "Payments · 3 wks",
    text: "I need a booking system where customers can book appointments and pay online within 3 weeks.",
  },
  {
    id: "design",
    label: "Brand & box",
    category: "creative-design",
    tag: "Logo · Packaging",
    text: "I need a logo and packaging design for our new store. It should look modern and use warm colours before opening next month.",
  },
  {
    id: "marketing",
    label: "Ad campaign",
    category: "marketing",
    tag: "Leads · Low budget",
    text: "I want to promote our online course on social media to get more leads for students. Keep the budget low.",
  },
  {
    id: "media",
    label: "3 IG Reels",
    category: "media-production",
    tag: "Editing · Subtitles",
    text: "Edit three short Instagram reels with subtitles. We'll send the footage.",
  },
  {
    id: "writing",
    label: "5 SEO blogs",
    category: "writing-content",
    tag: "Content · ASAP",
    text: "Write five SEO-friendly blog posts about AI for our website. We need them ASAP.",
  },
];

const VAGUE_WORDS_REGEX =
  /\b(simple|quickly|asap|modern|nice|soon|easy|clean|good|flexible|fast|delievery tracking|etc\.?)\b/gi;

function findNormalizedRange(source: string, quote: string): { start: number; end: number } | null {
  const trimmed = quote.trim();
  if (!trimmed) return null;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu");
  const match = re.exec(source);
  if (!match) return null;
  return { start: match.index, end: match.index + match[0].length };
}

function renderWithVagueHighlights(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  VAGUE_WORDS_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = VAGUE_WORDS_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    nodes.push(
      <mark key={`${keyPrefix}-v-${idx++}`} className="vague-mark" title="Vague wording — clarify with client">
        {match[0]}
      </mark>,
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function renderHighlightedSource(text: string, activeQuote: string | null, keyPrefix: string): ReactNode[] {
  if (!activeQuote) {
    return renderWithVagueHighlights(text, keyPrefix);
  }
  const range = findNormalizedRange(text, activeQuote);
  if (!range) {
    return renderWithVagueHighlights(text, keyPrefix);
  }
  return [
    ...renderWithVagueHighlights(text.slice(0, range.start), `${keyPrefix}-pre`),
    <mark key={`${keyPrefix}-active`} className="quote-mark" aria-label={`Highlighted quote: ${activeQuote}`}>
      {text.slice(range.start, range.end)}
    </mark>,
    ...renderWithVagueHighlights(text.slice(range.end), `${keyPrefix}-post`),
  ];
}

const categoryIcons: Record<string, LucideIcon> = {
  technology: CodeXml,
  "creative-design": Palette,
  "writing-content": PenLine,
  marketing: Megaphone,
  "media-production": Film,
};

type Props = {
  requestText: string;
  onChangeText: (value: string) => void;
  onAnalyze: () => void;
  onReset: () => void;
  hasResults: boolean;
  frameworks: FrameworkSummary[];
  selected: string[];
  onSelect: (categories: string[]) => void;
  loading: boolean;
  attachments: React.ComponentProps<typeof Attachments>;
  canAnalyze: boolean;
  analyzeLabel?: string;
};

function CategoryPicker({
  frameworks,
  selected,
  onSelect,
  loading,
}: Pick<Props, "frameworks" | "selected" | "onSelect" | "loading">) {
  const [draft, setDraft] = useState<string[] | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!draft) return;
    function dismiss(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setDraft(null);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [draft]);

  const label =
    selected.length === 0
      ? "Auto-detect"
      : selected.length === 1
        ? frameworks.find((f) => f.category === selected[0])?.label ?? selected[0]
        : `${selected.length} categories`;

  return (
    <div
      className="picker"
      ref={container}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setDraft(null);
          trigger.current?.focus();
        }
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="picker-toggle"
        disabled={loading}
        aria-expanded={!!draft}
        onClick={() => setDraft(draft ? null : selected)}
      >
        {selected.length ? <Tag size={15} /> : <Sparkles size={15} />}
        <span>{label}</span>
        <ChevronDown size={15} />
      </button>
      {draft && (
        <div role="group" aria-label="Project categories" className="picker-list">
          <button type="button" aria-pressed={!draft.length} onClick={() => setDraft([])}>
            <Sparkles size={15} />
            <span>Auto-detect</span>
            {!draft.length && <Check size={15} />}
          </button>
          {frameworks.map(({ category, label: fwLabel }) => {
            const Icon = categoryIcons[category] ?? Tag;
            const active = draft.includes(category);
            return (
              <button
                type="button"
                key={category}
                aria-pressed={active}
                onClick={() =>
                  setDraft(active ? draft.filter((c) => c !== category) : [...draft, category])
                }
              >
                <Icon size={15} />
                <span>{fwLabel}</span>
                {active && <Check size={15} />}
              </button>
            );
          })}
          <button
            type="button"
            className="apply"
            onClick={() => {
              onSelect(draft);
              setDraft(null);
              trigger.current?.focus();
            }}
          >
            Apply
          </button>
        </div>
      )}
    </div>
  );
}

export function SourcePanel({
  requestText,
  onChangeText,
  onAnalyze,
  onReset,
  hasResults,
  frameworks,
  selected,
  onSelect,
  loading,
  attachments,
  canAnalyze,
  analyzeLabel = "Generate brief",
}: Props) {
  const overLimit = requestText.length > MAX_CHARS;
  const [pasteError, setPasteError] = useState(false);
  const ratio = Math.min(100, Math.round((requestText.length / MAX_CHARS) * 100));

  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) onChangeText(text);
      setPasteError(!text);
    } catch {
      setPasteError(true);
    }
    document.getElementById("request-input")?.focus();
  }

  function loadExample(text: string) {
    setPasteError(false);
    onChangeText(text);
    onSelect([]);
    const input = document.getElementById("request-input");
    input?.scrollIntoView({ behavior: "smooth", block: "center" });
    input?.focus({ preventScroll: true });
  }

  return (
    <>
      <section className="source-panel" id="brief-composer" aria-labelledby="source-heading">
        <div className="composer-chrome">
          <div className="composer-title-wrap">
            <span className="composer-icon-box">
              <MessageSquareText size={16} />
            </span>
            <h2 id="source-heading">New brief</h2>
          </div>

          <div className="composer-chrome-right">
            <div className="format-chips" aria-label="Supported file types">
              {["PDF", "DOCX", "PPTX", "TXT", "ZIP"].map((ext) => (
                <span key={ext} className="format-chip mono">
                  {ext}
                </span>
              ))}
            </div>
            {hasResults ? (
              <button type="button" className="btn-secondary btn-xs" disabled={loading} onClick={onReset}>
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            ) : requestText ? (
              <button
                type="button"
                className="btn-secondary btn-xs"
                disabled={loading}
                onClick={() => onChangeText("")}
              >
                <X size={13} />
                <span>Clear</span>
              </button>
            ) : (
              <button type="button" className="btn-secondary btn-xs" disabled={loading} onClick={paste}>
                <ClipboardPaste size={13} />
                <span>Paste</span>
              </button>
            )}
          </div>
        </div>

        <div className="composer-body">
          <div className="editor">
            <textarea
              id="request-input"
              aria-labelledby="source-heading"
              aria-invalid={overLimit}
              value={requestText}
              disabled={loading}
              onChange={(e) => {
                setPasteError(false);
                onChangeText(e.target.value);
              }}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && canAnalyze && !overLimit) {
                  e.preventDefault();
                  onAnalyze();
                }
              }}
              placeholder="Paste a client email, chat, or project brief…"
            />
            <div className="editor-meter" aria-hidden="true">
              <div
                className={overLimit ? "editor-meter-fill over" : "editor-meter-fill"}
                style={{ width: `${ratio}%` }}
              />
            </div>
            <div className="editor-tools">
              <span className="privacy">
                <ShieldCheck size={14} />
                <span>Auto-masked</span>
              </span>
              <span className={overLimit ? "over-limit mono" : "counter mono"}>
                {requestText.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}
              </span>
            </div>
          </div>

          <Attachments {...attachments} />

          {pasteError && (
            <p className="notice" role="status">
              Clipboard unavailable — paste directly above.
            </p>
          )}
          {overLimit && (
            <p className="over-limit" role="alert">
              Limit is 10,000 characters. Upload larger text as a file.
            </p>
          )}
        </div>

        <div className="composer-footer">
          <div className="composer-footer-left">
            <CategoryPicker {...{ frameworks, selected, onSelect, loading }} />
            <span className="composer-hint hide-mobile">
              <kbd className="kbd mono">Ctrl</kbd> <kbd className="kbd mono">↵</kbd>
            </span>
          </div>
          <button
            type="button"
            className="btn-primary btn-analyze btn-shimmer"
            onClick={onAnalyze}
            aria-keyshortcuts="Control+Enter Meta+Enter"
            disabled={!canAnalyze || loading || overLimit}
          >
            <span>
              {attachments.reading
                ? "Reading…"
                : loading
                  ? "Analyzing…"
                  : analyzeLabel}
            </span>
            <ArrowRight size={17} />
          </button>
        </div>
      </section>

      {!hasResults && !loading && !attachments.files.length && (
        <section className="examples showcase-section" aria-label="Try a sample">
          <div className="section-heading-row compact">
            <div>
              <span className="section-index mono">01 / SAMPLES</span>
              <h2>Try a sample</h2>
            </div>
          </div>
          <div className="sample-grid visual">
            {EXAMPLE_REQUESTS.map((example) => (
              <button
                type="button"
                key={example.id}
                className={`sample-visual-card tone-${example.id}`}
                onClick={() => loadExample(example.text)}
              >
                <div className="svc-art">
                  <CategoryIllustration id={example.id} />
                </div>
                <div className="svc-meta">
                  <div>
                    <strong>{example.label}</strong>
                    <span className="mono">{example.tag}</span>
                  </div>
                  <ArrowUpRight size={15} className="sample-arrow" />
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export function Evidence({
  sources,
  quote,
  onClose,
}: {
  sources: MaskedSource[];
  quote: { text: string; sourceId: string } | null;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(quote?.sourceId ?? sources[0]?.id);
  const source = sources.find((s) => s.id === active);
  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.querySelector(".source-text .quote-mark")?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <dialog ref={dialog} className="evidence" aria-label="Source evidence" onClose={onClose}>
      <div className="panel-header">
        <h2>Source evidence</h2>
        <button type="button" className="icon-btn" aria-label="Close evidence" onClick={() => dialog.current?.close()}>
          <X size={18} />
        </button>
      </div>
      <select value={active} onChange={(e) => setActive(e.target.value)} aria-label="Select source">
        {sources.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <p className="legend">
        Masked · <mark className="vague-mark">Vague</mark> ·{" "}
        <mark className="quote-mark">Quote</mark>
      </p>
      {source && (
        <p className="source-text" key={source.id}>
          {renderHighlightedSource(
            source.text,
            quote && quote.sourceId === active ? quote.text : null,
            source.id,
          )}
        </p>
      )}
    </dialog>
  );
}
