import { useRef, useState } from "react";
import { FilePlus2, Images, Loader2 } from "lucide-react";

type MediaFile = { url: string; name: string; mimeType: string; size: number };
const escape = (text: string) => text.replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]!));

export function NewsMediaToolbar({ captureSelection, insertHtml, onBusyChange }: {
  captureSelection: () => void;
  insertHtml: (html: string) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const documentInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(files: FileList | null, kind: "document" | "gallery") {
    if (!files?.length) return;
    setError("");
    if (files.length > 12 || Array.from(files).some(file => file.size > 10 * 1024 * 1024) ||
        Array.from(files).reduce((sum, file) => sum + file.size, 0) > 30 * 1024 * 1024) {
      setError("Selecione até 12 arquivos, de até 10 MB cada e 30 MB no total.");
      return;
    }
    setBusy(true);
    onBusyChange?.(true);
    try {
      const body = new FormData();
      body.append("kind", kind);
      Array.from(files).forEach(file => body.append("files", file));
      const response = await fetch("/api/news/media", { method: "POST", credentials: "include", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Não foi possível enviar os arquivos.");
      const uploaded = result.files as MediaFile[];
      if (kind === "document") {
        insertHtml(uploaded.map(file => `<p><a href="${escape(file.url)}" target="_blank" rel="noopener noreferrer" download="${escape(file.name)}">Documento: ${escape(file.name)}</a></p>`).join("") + "<p><br></p>");
      } else {
        insertHtml(`<div data-news-gallery="true" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:12px;margin:24px 0">${uploaded.map(file => `<figure style="margin:0"><a href="${escape(file.url)}" target="_blank" rel="noopener noreferrer"><img src="${escape(file.url)}" alt="${escape(file.name)}" style="width:100%;height:auto;border-radius:10px" /></a></figure>`).join("")}</div><p><br></p>`);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível enviar os arquivos.");
    } finally {
      setBusy(false);
      onBusyChange?.(false);
      if (documentInput.current) documentInput.current.value = "";
      if (galleryInput.current) galleryInput.current.value = "";
    }
  }
  return (
    <div className="border-b border-slate-200 bg-emerald-50/60 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onMouseDown={captureSelection} onClick={() => documentInput.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-50 disabled:opacity-50">
          <FilePlus2 size={15} /> Anexar documento
        </button>
        <button type="button" disabled={busy} onMouseDown={captureSelection} onClick={() => galleryInput.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-50 disabled:opacity-50">
          <Images size={15} /> Inserir galeria de imagens
        </button>
        {busy ? <span role="status" className="flex items-center gap-2 text-xs text-emerald-800"><Loader2 size={14} className="animate-spin" />Enviando arquivos…</span> :
          <span className="text-xs text-slate-500">Inserção na posição do cursor · PDF/Word ou JPG/PNG/WebP</span>}
      </div>
      <input ref={documentInput} type="file" className="sr-only" tabIndex={-1} aria-label="Selecionar documentos" accept=".pdf,.docx" multiple onChange={event => void upload(event.target.files, "document")} />
      <input ref={galleryInput} type="file" className="sr-only" tabIndex={-1} aria-label="Selecionar imagens da galeria" accept="image/jpeg,image/png,image/webp" multiple onChange={event => void upload(event.target.files, "gallery")} />
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
