import { useRef, useState } from "react";
import { FileText, FolderOpen, Paperclip, Trash2 } from "lucide-react";
import { upload, type Attachment } from "../api.ts";
import type { SourceInput } from "../types.ts";

type Selection = { file: File; path: string };

async function collect(transfer: DataTransfer) {
  const files: Selection[] = [];
  const entries = Array.from(transfer.items, item => item.webkitGetAsEntry?.());
  if (!entries.length || entries.some(e => !e)) {
    return Array.from(transfer.files, file => ({ file, path: file.webkitRelativePath || file.name }));
  }
  async function visit(entry: FileSystemEntry) {
    if (files.length >= 20) throw new Error("Choose up to 20 files per upload.");
    if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      while (true) {
        const items = await new Promise<FileSystemEntry[]>((resolve,reject) => reader.readEntries(resolve, reject));
        if (!items.length) return;
        for (const item of items) await visit(item);
      }
    } else {
      const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
      files.push({ file, path: entry.fullPath.slice(1) });
    }
  }
  for (const entry of entries) await visit(entry!);
  return files;
}

export function selectedSources(files: Attachment[], text: string): SourceInput[] {
  const sources: SourceInput[] = text.trim() ? [{ id: "pasted-1", name: "Pasted text", text }] : [];
  for (const file of files) {
    const skip = new Set(file.excluded);
    file.parts.forEach((part, i) => {
      if (skip.has(i)) return;
      sources.push({ id: file.id + "-" + i, name: file.name + (part.label ? " · " + part.label : ""), text: part.text });
    });
  }
  return sources;
}

type Props = {
  files: Attachment[];
  setFiles: (files: Attachment[]) => void;
  busy: boolean;
  reading: boolean;
  onRead: (state: boolean) => void;
};

export function Attachments({ files, setFiles, busy, reading, onRead }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);

  async function add(selection: Promise<Selection[]>) {
    if (busy) return;
    setError("");
    onRead(true);
    try {
      const items = await selection;
      if (!items.length) throw new Error("This selection contains no files.");
      if (items.length > 20 || items.some(f => f.file.size > 12*1024*1024) ||
          items.reduce((n,x) => n+x.file.size,0) > 20*1024*1024) {
        throw new Error("Choose up to 20 files per upload, 12 MB each and 20 MB total.");
      }
      const supported = items.filter(({path}) => /\.(pdf|docx?|pptx?|txt|zip)$/i.test(path) && !path.split("/").some(p => p.startsWith(".") || p.startsWith("~$")));
      const documents = supported.length ? await upload(supported) : [];
      for (const item of items) {
        if (!supported.includes(item)) documents.push({
          id: crypto.randomUUID(), name: item.path, parts: [], warning: "Hidden or unsupported file. It was not uploaded.",
        });
      }
      if (files.length + documents.length > 100) throw new Error("Remove files first. Up to 100 documents can be previewed.");
      const next = [...files, ...documents];
      const previewSize = next.reduce((total,file) => total + file.parts.reduce((n,p) => n + p.text.length, 0), 0);
      if (previewSize > 500_000) throw new Error("Preview limit reached. Remove files or split the request.");
      setFiles(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read files.");
    } finally { onRead(false); }
  }

  function choose(input: HTMLInputElement) {
    const items = Array.from(input.files ?? [], file => ({ file, path: file.webkitRelativePath || file.name }));
    input.value = "";
    void add(Promise.resolve(items));
  }

  return (
    <div className="attachments">
      <input hidden type="file" ref={picker} multiple accept=".pdf,.docx,.doc,.ppt,.pptx,.txt,.zip" onChange={e => choose(e.target)}/>
      <input hidden type="file" ref={folder} multiple {...{ webkitdirectory: "" }} onChange={e => choose(e.target)}/>
      <div className={drag ? "drop drag" : "drop"} onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)} onDrop={e => {
          e.preventDefault();
          setDrag(false);
          if (!busy) void add(collect(e.dataTransfer));
        }}>
        <button disabled={busy} onClick={() => picker.current?.click()}><Paperclip size={16}/>Add files</button>
        <button disabled={busy} onClick={() => folder.current?.click()}><FolderOpen size={17}/>Add folder</button>
        <span role="status">{reading ? "Reading documents…" : "Drop PDF, Word, PowerPoint, TXT or ZIP here"}</span>
      </div>
      {error && <p className="alert error" role="alert">{error}</p>}
      {files.map(file => {
        const excluded = file.excluded ?? [];
        function update(indices: number[]) {
          setFiles(files.map(f => file.id === f.id ? { ...f, excluded: indices } : f));
        }
        return (
          <div key={file.id} className="attachment">
            <details>
              <summary><FileText size={15}/>{file.name}
                <span>{file.parts.length ? (file.parts.length - excluded.length) + " / " + file.parts.length + " included" : "Skipped"}</span>
              </summary>
              {file.parts.length > 0 && <div className="file-preview">
                <button disabled={busy} onClick={() => update(excluded.length ? [] : file.parts.map((_,i) => i))}>
                  {excluded.length ? "Include all" : "Exclude all"}
                </button>
                {file.parts.map((part,i) => (
                  <label key={i}>
                    <input type="checkbox" disabled={busy} checked={!excluded.includes(i)}
                      onChange={e => update(e.target.checked ? excluded.filter(n => n !== i) : [...excluded,i])}/>
                    <span><strong>{part.label || "Text"}</strong>{part.text}</span>
                  </label>
                ))}
              </div>}
            </details>
            <button disabled={busy} aria-label={"Remove " + file.name} onClick={() => setFiles(files.filter(f => f.id !== file.id))}>
              <Trash2 size={16}/>
            </button>
            {file.warning && <p className="file-warning">{file.warning}</p>}
          </div>
        );
      })}
    </div>
  );
}
