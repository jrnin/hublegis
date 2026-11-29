import { useEffect, useState } from "react";
import { Download, FileText, RotateCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type Props = {
  url: string;
  name: string;
  mimeType: string;
  downloadUrl?: string;
  label?: string;
};

export default function AttachmentPreview({ url, name, mimeType, downloadUrl, label = "Visualizar documento" }: Props) {
  const [open, setOpen] = useState(false);
  const [src, setSrc] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const canPreview = ["application/pdf", "image/jpeg", "image/png"].includes(mimeType);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let objectUrl = "";
    setLoading(true);
    setError("");
    setSrc("");
    fetch(url, { credentials: "include", signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          let message = "Não foi possível carregar este documento.";
          try {
            const body = await response.json();
            message = body.message || body.error?.message || message;
          } catch { /* response may not be JSON */ }
          throw new Error(message);
        }
        return response.blob();
      })
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Não foi possível carregar este documento.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, url, attempt]);

  const explicitDownload = downloadUrl ?? `${url}${url.includes("?") ? "&" : "?"}download=1`;
  return <>
    <Button type="button" variant="outline" size="sm" className="max-w-full min-w-0" title={name} onClick={() => { setAttempt(0); setOpen(true); }} aria-label={`Visualizar documento: ${name}`}>
      <FileText className="mr-2 h-4 w-4 shrink-0" /><span className="min-w-0 truncate">{label}</span>
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:max-h-[calc(100dvh-2rem)]">
        <header className="flex items-start justify-between gap-3 border-b px-4 py-4 sm:px-6">
          <div className="min-w-0"><DialogTitle className="truncate text-base">{name}</DialogTitle><DialogDescription className="mt-1">{canPreview ? "Pré-visualização do documento" : "Pré-visualização indisponível para este formato"}</DialogDescription></div>
          <div className="flex shrink-0 items-center gap-2">
            <a href={explicitDownload} download className="inline-flex h-9 items-center justify-center rounded-md border border-input bg-background px-3 text-sm font-medium hover:bg-accent hover:text-accent-foreground"><Download className="mr-2 h-4 w-4" />Baixar</a>
            <Button type="button" variant="ghost" size="icon" aria-label="Fechar pré-visualização" onClick={() => setOpen(false)}><X className="h-4 w-4" /></Button>
          </div>
        </header>
        <div className="min-h-[320px] flex-1 overflow-auto bg-muted/45 p-3 sm:min-h-[65vh] sm:p-5">
          {loading && <div role="status" aria-label="Carregando documento" className="grid h-[55vh] place-items-center"><div className="w-full max-w-3xl space-y-3"><div className="h-6 w-1/3 animate-pulse rounded bg-muted-foreground/15" /><div className="h-[50vh] animate-pulse rounded-lg border bg-background/80" /></div></div>}
          {error && <div role="alert" className="mx-auto flex max-w-lg flex-col items-center gap-3 rounded-lg border border-destructive/30 bg-background p-6 text-center"><p className="text-sm text-destructive">{error}</p><Button type="button" variant="outline" onClick={() => setAttempt((value) => value + 1)}><RotateCw className="mr-2 h-4 w-4" />Tentar novamente</Button></div>}
          {!loading && !error && src && canPreview && mimeType === "application/pdf" && <iframe title={`Pré-visualização: ${name}`} src={src} className="h-[65vh] min-h-[320px] w-full rounded-md border bg-white" />}
          {!loading && !error && src && mimeType.startsWith("image/") && <img src={src} alt={`Pré-visualização de ${name}`} className="mx-auto max-h-[70vh] max-w-full rounded-md object-contain shadow-sm" />}
          {!loading && !error && src && !canPreview && <p className="py-16 text-center text-sm text-muted-foreground">Este arquivo pode ser baixado, mas não há pré-visualização disponível.</p>}
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
