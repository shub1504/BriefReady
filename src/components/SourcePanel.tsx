import type { ReactNode } from "react";
import type { MaskedSource } from "../types.ts";

export const MAX_CHARS = 10_000;

export const EXAMPLE_REQUESTS = [
  {
    id: "tech",
    label: "Web app",
    text: "I need a booking system where customers can book appointments and pay online within 3 weeks.",
  },
  {
    id: "design",
    label: "Logo & packaging",
    text: "I need a logo and packaging design for our new store. It should look modern and use warm colours before opening next month.",
  },
  {
    id: "marketing",
    label: "Marketing campaign",
    text: "I want to promote our online course on social media to get more leads for students. Keep the budget low.",
  },
  {
    id: "media",
    label: "Video editing",
    text: "Edit three short Instagram reels with subtitles. We'll send the footage.",
  },
  {
    id: "writing",
    label: "SEO blog posts",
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

type Props = {
  requestText: string;
  onChangeText: (value: string) => void;
  onAnalyze: () => void;
  onClear: () => void;
  loading: boolean;
  maskedSources: MaskedSource[] | null;
  warnings: string[];
  activeQuote: { text: string; sourceId: string } | null;
  onClearHighlight: () => void;
};

export function SourcePanel({
  requestText,
  onChangeText,
  onAnalyze,
  onClear,
  loading,
  maskedSources,
  warnings,
  activeQuote,
  onClearHighlight,
}: Props) {
  const overLimit = requestText.length > MAX_CHARS;

  return (
    <section className="panel source-panel" aria-labelledby="source-heading">
      <div className="panel-header">
        <h2 id="source-heading">Client Request</h2>
        <span className={`char-count ${overLimit ? "over-limit" : ""}`}>
          {requestText.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} chars
        </span>
      </div>

      <label htmlFor="request-input" className="sr-only">
        Paste the client request
      </label>
      <textarea
        id="request-input"
        className="request-textarea"
        value={requestText}
        onChange={(e) => onChangeText(e.target.value)}
        placeholder="Paste a client email, WhatsApp message, or project request here..."
        rows={6}
      />

      <div className="example-row" aria-label="Example requests">
        <span className="muted-label">Try an example:</span>
        {EXAMPLE_REQUESTS.map((ex) => (
          <button
            key={ex.id}
            type="button"
            className="btn-chip"
            onClick={() => onChangeText(ex.text)}
          >
            {ex.label}
          </button>
        ))}
      </div>

      <div className="action-row">
        <button
          type="button"
          className="btn-primary"
          onClick={onAnalyze}
          disabled={loading || requestText.trim().length === 0 || overLimit}
        >
          {loading ? "Analyzing..." : "Analyze Request"}
        </button>
        <button type="button" className="btn-secondary" onClick={onClear} disabled={loading}>
          Clear
        </button>
      </div>

      <div className="stage-note" role="note">
        File upload (PDF, DOCX, PPTX, ZIP) arrives in Stage 5.
      </div>

      {warnings.length > 0 && (
        <div className="alert alert-warning" role="alert">
          <strong>Personal details masked before analysis</strong>
          <ul>
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {maskedSources && maskedSources.length > 0 && (
        <div className="masked-source-box">
          <div className="masked-source-header">
            <h3>Source Text (Masked Copy)</h3>
            {activeQuote && (
              <button type="button" className="btn-link" onClick={onClearHighlight}>
                Clear highlight
              </button>
            )}
          </div>
          <p className="legend">
            <mark className="vague-mark">Dashed</mark> = vague wording &nbsp;
            <mark className="quote-mark">Highlighted</mark> = selected quote
          </p>
          {maskedSources.map((src) => (
            <div key={src.id} className="source-card">
              <div className="source-meta">{src.name}</div>
              <p className="source-text">
                {renderHighlightedSource(
                  src.text,
                  activeQuote?.sourceId === src.id ? activeQuote.text : null,
                  src.id,
                )}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
