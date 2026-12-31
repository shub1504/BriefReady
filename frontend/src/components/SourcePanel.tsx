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
import type { FrameworkSummary, MaskedSource } from "../types.ts";

export const MAX_CHARS = 10_000;

export const EXAMPLE_REQUESTS = [
  {
    id: "tech",
    label: "Booking web app",
    category: "technology",
    preview: "Appointment booking & online payments within 3 weeks",
    text: "I need a booking system where customers can book appointments and pay online within 3 weeks.",
  },
  {
    id: "design",
    label: "Logo & packaging",
    category: "creative-design",
    preview: "New store logo and warm-toned packaging before launch",
    text: "I need a logo and packaging design for our new store. It should look modern and use warm colours before opening next month.",
  },
  {
    id: "marketing",
    label: "Social ad campaign",
    category: "marketing",
    preview: "Promote an online course to students on a low budget",
    text: "I want to promote our online course on social media to get more leads for students. Keep the budget low.",
  },
  {
    id: "media",
    label: "Instagram reels",
    category: "media-production",
    preview: "Edit three short reels with subtitles from supplied footage",
    text: "Edit three short Instagram reels with subtitles. We'll send the footage.",
  },
  {
    id: "writing",
    label: "SEO blog posts",
    category: "writing-content",
    preview: "Five AI articles for our site needed ASAP",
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
      ? "Auto-detect category"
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
        {selected.length ? <Tag size={16} /> : <Sparkles size={16} />}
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
            Apply selection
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
    document.getElementById("request-input")?.focus();
  }

  return (
    <>
      <section className="source-panel" aria-labelledby="source-heading">
        <div className="panel-header">
          <h2 id="source-heading">
            <MessageSquareText size={19} />
            <span>Client request</span>
          </h2>
          {hasResults ? (
            <button type="button" disabled={loading} onClick={onReset}>
              <RotateCcw size={15} />
              <span>Start over</span>
            </button>
          ) : requestText ? (
            <button type="button" disabled={loading} onClick={() => onChangeText("")}>
              <X size={15} />
              <span>Clear</span>
            </button>
          ) : (
            <button type="button" className="paste" disabled={loading} onClick={paste}>
              <ClipboardPaste size={15} />
              <span>Paste from clipboard</span>
            </button>
          )}
        </div>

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
            placeholder="Paste a client email, WhatsApp/Slack message, or project notes here..."
          />
          <div className="editor-tools">
            <span className="privacy">
              <ShieldCheck size={15} />
              <span>Emails and phone numbers are masked before analysis</span>
            </span>
            <span className={overLimit ? "over-limit" : "counter"}>
              {requestText.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}
            </span>
          </div>
        </div>

        <Attachments {...attachments} />

        {pasteError && (
          <p className="notice" role="status">
            Couldn’t read clipboard text. Paste directly into the text box above.
          </p>
        )}
        {overLimit && (
          <p className="over-limit" role="alert">
            Shorten the pasted text to 10,000 characters or upload it as a document.
          </p>
        )}

        <div className="actions">
          <CategoryPicker {...{ frameworks, selected, onSelect, loading }} />
          <button
            type="button"
            className="btn-primary"
            onClick={onAnalyze}
            aria-keyshortcuts="Control+Enter Meta+Enter"
            disabled={!canAnalyze || loading || overLimit}
          >
            <span>
              {attachments.reading
                ? "Reading files…"
                : loading
                  ? "Analyzing request…"
                  : analyzeLabel}
            </span>
            <ArrowRight size={18} />
          </button>
        </div>
      </section>

      {!hasResults && !loading && !attachments.files.length && (
        <section className="examples" aria-label="Try an example">
          <div className="examples-head">
            <h2>Try an example request</h2>
            <span>Click any sample to load it into the editor</span>
          </div>
          <div className="sample-grid">
            {EXAMPLE_REQUESTS.map((example) => {
              const Icon = categoryIcons[example.category] ?? Tag;
              return (
                <button
                  type="button"
                  key={example.id}
                  className="sample-card"
                  onClick={() => loadExample(example.text)}
                >
                  <div className="sample-card-top">
                    <span className={`sample-icon ${example.id}`}>
                      <Icon size={16} />
                    </span>
                    <ArrowUpRight size={15} className="sample-arrow" />
                  </div>
                  <strong>{example.label}</strong>
                  <span className="sample-preview">{example.preview}</span>
                </button>
              );
            })}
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
        <button type="button" aria-label="Close evidence" onClick={() => dialog.current?.close()}>
          <X size={20} />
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
        Masked copy · <mark className="vague-mark">Vague wording</mark> ·{" "}
        <mark className="quote-mark">Selected quote</mark>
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
