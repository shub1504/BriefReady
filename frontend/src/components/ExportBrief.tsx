import { useRef, useState } from "react";
import { Download, FileText, X } from "lucide-react";
import { download } from "../download.ts";
import type { Draft } from "../draft.ts";

export function ExportBrief({ draft, disabled }: { draft: Draft; disabled: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function save(format: "pdf" | "docx") {
    setBusy(true);
    setError(false);
    try { await download(draft, format); }
    catch { setError(true); }
    finally { setBusy(false); }
  }
  return <>
    <button className="btn-primary export" disabled={disabled} onClick={() => dialog.current?.showModal()}>
      <Download size={17}/>Export brief
    </button>
    <dialog className="export-dialog" ref={dialog} aria-label="Export brief">
      <div className="panel-header">
        <h2>Client preview</h2>
        <button aria-label="Close preview" onClick={() => dialog.current?.close()}><X size={20}/></button>
      </div>
      <article className="paper">
        <small>BRIEFREADY　/　PROJECT BRIEF</small>
        <h2>{draft.title}</h2>
        <p>{draft.stamp}</p>
        {draft.sections.map(section => <section key={section.heading}>
          <h3>{section.heading}</h3>
          {section.lines.map((line,i) => <p key={i}>{line}</p>)}
        </section>)}
      </article>
      {error && <p role="alert">Export failed. Try another format.</p>}
      <div className="actions">
        <button disabled={busy} className="btn-secondary" onClick={() => save("docx")}><FileText size={18}/>Word (.docx)</button>
        <button disabled={busy} className="btn-primary" onClick={() => save("pdf")}><Download size={18}/>{busy ? "Preparing…" : "Download PDF"}</button>
      </div>
    </dialog>
  </>;
}
