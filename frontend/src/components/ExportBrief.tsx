import { Fragment, useRef, useState } from "react";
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
    try {
      await download(draft, format);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn-primary export"
        disabled={disabled}
        onClick={() => dialog.current?.showModal()}
      >
        <Download size={17} />
        Export brief
      </button>
      <dialog className="export-dialog" ref={dialog} aria-label="Export brief">
        <div className="panel-header">
          <h2>Client specification preview</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close preview"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>

        <article className="paper">
          <small>BRIEFREADY　/　PROJECT SPECIFICATION</small>
          <h2>{draft.title}</h2>
          <p className="paper-stamp">{draft.stamp}</p>
          {draft.categories && draft.categories.length > 0 && (
            <p className="paper-cats">Categories: {draft.categories.join(" · ")}</p>
          )}

          {draft.summary && (
            <div className="paper-kpis">
              <div className="kpi-cell">
                <strong>{draft.summary.total}</strong>
                <span>Total items</span>
              </div>
              <div className="kpi-cell ok">
                <strong>{draft.summary.confirmed}</strong>
                <span>Confirmed</span>
              </div>
              <div className="kpi-cell warn">
                <strong>{draft.summary.toBeConfirmed}</strong>
                <span>To be confirmed</span>
              </div>
              <div className="kpi-cell miss">
                <strong>{draft.summary.missing}</strong>
                <span>Missing</span>
              </div>
              <div className="kpi-cell pct">
                <strong>{draft.summary.readinessPct}%</strong>
                <span>Readiness</span>
              </div>
            </div>
          )}

          {draft.specTables && draft.specTables.length > 0 ? (
            <>
              <h3>Specification</h3>
              {draft.specTables.map((specTable) => {
                let lastStage = "";
                return (
                  <section key={specTable.heading} className="paper-spec-section">
                    {draft.specTables!.length > 1 && (
                      <h4 className="paper-cat-title">{specTable.heading}</h4>
                    )}
                    <div className="paper-table-scroll">
                      <table className="paper-spec-table">
                        <thead>
                          <tr>
                            <th>Specification</th>
                            <th>Confirmed</th>
                            <th>To be confirmed</th>
                            <th>Missing</th>
                          </tr>
                        </thead>
                        <tbody>
                          {specTable.rows.map((row, idx) => {
                            const showStage = row.stage && row.stage !== lastStage;
                            if (showStage) lastStage = row.stage;
                            return (
                              <Fragment key={`${specTable.heading}-${row.label}-${idx}`}>
                                {showStage && (
                                  <tr className="stage-row">
                                    <td colSpan={4}>{row.stage}</td>
                                  </tr>
                                )}
                                <tr>
                                  <td className="spec-label-cell">{row.label}</td>
                                  <td className={row.confirmed ? "cell-ok" : "cell-empty"}>
                                    {row.confirmed || "—"}
                                  </td>
                                  <td className={row.toBeConfirmed ? "cell-warn" : "cell-empty"}>
                                    {row.toBeConfirmed || "—"}
                                  </td>
                                  <td className={row.missing ? "cell-miss" : "cell-empty"}>
                                    {row.missing || "—"}
                                  </td>
                                </tr>
                              </Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              })}

              {draft.questionGroups && draft.questionGroups.length > 0 && (
                <section className="paper-questions">
                  <h3>Open questions for confirmation</h3>
                  {draft.questionGroups.map((group) => (
                    <div key={group.heading} className="paper-q-group">
                      <h4 className="paper-cat-title">{group.heading}</h4>
                      <table className="paper-spec-table paper-q-table">
                        <tbody>
                          {group.items.map((item) => (
                            <tr key={`${group.heading}-${item.number}`}>
                              <td className="q-num-cell">{item.number}</td>
                              <td>{item.text}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </section>
              )}
            </>
          ) : (
            draft.sections.map((section) => (
              <section key={section.heading}>
                <h3>{section.heading}</h3>
                {section.lines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </section>
            ))
          )}
        </article>

        {error && (
          <p className="banner-error" role="alert">
            Export failed. Try another format.
          </p>
        )}
        <div className="modal-actions">
          <button
            type="button"
            disabled={busy}
            className="btn-secondary"
            onClick={() => void save("docx")}
          >
            <FileText size={17} />
            Word (.docx)
          </button>
          <button
            type="button"
            disabled={busy}
            className="btn-primary"
            onClick={() => void save("pdf")}
          >
            <Download size={17} />
            {busy ? "Preparing…" : "Download PDF"}
          </button>
        </div>
      </dialog>
    </>
  );
}
