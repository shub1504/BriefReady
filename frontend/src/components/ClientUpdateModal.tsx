import { useState } from "react";
import { LoaderCircle, MessageSquarePlus, ShieldCheck, X } from "lucide-react";
import { Attachments, selectedSources } from "./Attachments.tsx";
import type { Attachment } from "../api.ts";
import type { SourceInput } from "../types.ts";

type Props = {
  open: boolean;
  projectTitle: string;
  onClose: () => void;
  onSubmitUpdate: (payload: {
    text?: string;
    name?: string;
    sources?: SourceInput[];
  }) => Promise<void>;
};

export function ClientUpdateModal({ open, projectTitle, onClose, onSubmitUpdate }: Props) {
  const [label, setLabel] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const fileSources = selectedSources(files, "");
  const canSubmit = !reading && !busy && (text.trim().length > 0 || fileSources.length > 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmitUpdate({
        text: text.trim() || undefined,
        name: label.trim() || undefined,
        sources: fileSources.length ? fileSources : undefined,
      });
      setLabel("");
      setText("");
      setFiles([]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not apply client update.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal-card update-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-icon">
              <MessageSquarePlus size={18} />
            </span>
            <div>
              <h2 id="update-modal-title">Add new client information</h2>
              <p className="muted-copy">
                Update <strong>{projectTitle}</strong> with a follow-up email, call notes, or additional documents.
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="update-form">
          <label className="field-stack">
            <span>Note label (optional)</span>
            <input
              type="text"
              value={label}
              maxLength={100}
              placeholder="e.g., Follow-up email from Tuesday"
              onChange={(e) => setLabel(e.target.value)}
            />
          </label>

          <label className="field-stack">
            <span>New client message or call notes</span>
            <textarea
              rows={5}
              value={text}
              placeholder="Paste new requirements, budget confirmation, or deadline updates from the client…"
              onChange={(e) => setText(e.target.value)}
            />
          </label>

          <Attachments
            files={files}
            setFiles={setFiles}
            busy={busy || reading}
            reading={reading}
            onRead={setReading}
          />

          <p className="privacy-line">
            <ShieldCheck size={15} />
            <span>Emails and phone numbers are masked automatically before updating the brief.</span>
          </p>

          {error && (
            <div className="banner-error" role="alert">
              {error}
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={!canSubmit}>
              {busy ? <LoaderCircle className="spin" size={16} /> : <MessageSquarePlus size={16} />}
              <span>{busy ? "Updating brief…" : "Update project brief"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
