import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, ImagePlus, Pencil, Plus, Trash2, ToggleLeft, ToggleRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface SitePopup {
  id: string;
  title: string | null;
  redirectUrl: string | null;
  displaySize: "small" | "medium" | "large";
  imageUrl: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const POPUPS_KEY = ["/api/admin/site-popups"];
const PUBLIC_POPUP_KEY = ["/api/public/site-popup"];
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "webp"];

function safeRedirect(value: string | null) {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function validRedirect(value: string) {
  return !value.trim() || Boolean(safeRedirect(value));
}

async function multipartRequest(url: string, method: "POST" | "PUT", body: FormData) {
  const response = await fetch(url, { method, body, credentials: "include" });
  if (!response.ok) {
    let message = "Não foi possível salvar o pop-up.";
    try {
      const data = await response.json();
      message = data.message || message;
    } catch {
      // Keep a useful fallback for non-JSON server errors.
    }
    throw new Error(message);
  }
  return response.status === 204 ? null : response.json();
}

function PopupForm({
  popup,
  saving,
  onClose,
  onSave,
}: {
  popup: SitePopup | null;
  saving: boolean;
  onClose: () => void;
  onSave: (form: FormData) => void;
}) {
  const [title, setTitle] = useState(popup?.title ?? "");
  const [redirectUrl, setRedirectUrl] = useState(popup?.redirectUrl ?? "");
  const [displaySize, setDisplaySize] = useState<SitePopup["displaySize"]>(popup?.displaySize ?? "medium");
  const [file, setFile] = useState<File | null>(null);
  const [activate, setActivate] = useState(popup?.isActive ?? false);
  const [validation, setValidation] = useState("");
  const previewUrl = useMemo(() => file ? URL.createObjectURL(file) : null, [file]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidation("");
    if (!popup && !file) {
      setValidation("Selecione uma imagem para o pop-up.");
      return;
    }
    const extension = file?.name.split(".").pop()?.toLowerCase();
    if (file && (!(IMAGE_TYPES.includes(file.type) || (extension && IMAGE_EXTENSIONS.includes(extension))) || file.size > MAX_IMAGE_SIZE)) {
      setValidation(file.size > MAX_IMAGE_SIZE
        ? "A imagem deve ter no máximo 5 MB."
        : "Use uma imagem JPG, PNG, GIF ou WebP.");
      return;
    }
    if (!validRedirect(redirectUrl)) {
      setValidation("Informe um link absoluto iniciado por http:// ou https://.");
      return;
    }
    const data = new FormData();
    data.append("title", title.trim());
    data.append("redirectUrl", redirectUrl.trim());
    data.append("displaySize", displaySize);
    data.append("isActive", activate ? "true" : "false");
    if (file) data.append("image", file);
    onSave(data);
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="popup-title">Título <span className="font-normal text-muted-foreground">(opcional)</span></Label>
        <Input id="popup-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: Convocação extraordinária" maxLength={180} disabled={saving} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="popup-image">Imagem {!popup && <span className="text-destructive">*</span>}</Label>
        <label htmlFor="popup-image" className="group flex min-h-32 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-border bg-muted/30 transition-colors hover:border-primary/50 hover:bg-muted/60">
          {(previewUrl || popup?.imageUrl) ? (
            <img src={previewUrl || popup?.imageUrl || ""} alt="Prévia do pop-up" className="max-h-48 w-full object-contain" />
          ) : (
            <span className="flex flex-col items-center gap-2 text-sm text-muted-foreground"><ImagePlus className="h-6 w-6" />Escolher imagem</span>
          )}
        </label>
        <Input id="popup-image" type="file" disabled={saving} accept=".jpg,.jpeg,.png,.gif,.webp,image/jpeg,image/png,image/gif,image/webp" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="cursor-pointer file:mr-3 file:rounded file:border-0 file:bg-muted file:px-3 file:py-1.5" />
        <p className="text-xs text-muted-foreground">JPG, PNG, GIF ou WebP. Máximo 5 MB.{popup ? " Deixe vazio para manter a imagem atual." : ""}</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="popup-link">Link externo <span className="font-normal text-muted-foreground">(opcional — torna o pop-up clicável)</span></Label>
        <div className="relative">
          <ExternalLink className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="popup-link" type="url" disabled={saving} maxLength={2048} value={redirectUrl} onChange={(event) => setRedirectUrl(event.target.value)} placeholder="https://" className="pl-10" />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="popup-display-size">Tamanho de exibição</Label>
        <select
          id="popup-display-size"
          value={displaySize}
          onChange={(event) => setDisplaySize(event.target.value as SitePopup["displaySize"])}
          disabled={saving}
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <option value="small">Pequeno</option>
          <option value="medium">Médio</option>
          <option value="large">Grande</option>
        </select>
        <p className="text-xs text-muted-foreground">A imagem será ajustada automaticamente à tela do visitante.</p>
      </div>
      <button type="button" disabled={saving} onClick={() => setActivate((value) => !value)} aria-pressed={activate} className="flex w-full items-center gap-3 rounded-lg bg-muted/60 p-3 text-left transition-colors hover:bg-muted">
        {activate ? <ToggleRight className="h-7 w-7 shrink-0 text-primary" /> : <ToggleLeft className="h-7 w-7 shrink-0 text-muted-foreground" />}
        <span><span className="block text-sm font-medium">Ativar imediatamente</span><span className="block text-xs text-muted-foreground">O pop-up será exibido no portal público assim que salvar.</span></span>
      </button>
      {validation && <p role="alert" className="text-sm text-destructive">{validation}</p>}
      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button type="submit" disabled={saving}>{saving ? "Salvando…" : popup ? "Salvar alterações" : "Salvar Pop-up"}</Button>
      </div>
    </form>
  );
}

export default function SitePopupsPanel() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SitePopup | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery<SitePopup[]>({
    queryKey: POPUPS_KEY,
    queryFn: async () => {
      const response = await fetch("/api/admin/site-popups", { credentials: "include" });
      if (!response.ok) {
        let message = "Não foi possível carregar os pop-ups.";
        try { message = (await response.json()).message || message; } catch { /* use fallback */ }
        throw new Error(message);
      }
      return response.json();
    },
  });
  const popups = data ?? [];
  const refreshLists = () => {
    queryClient.invalidateQueries({ queryKey: POPUPS_KEY });
    queryClient.invalidateQueries({ queryKey: PUBLIC_POPUP_KEY });
  };
  const saveMutation = useMutation({
    mutationFn: ({ form, popup }: { form: FormData; popup: SitePopup | null }) =>
      multipartRequest(popup ? `/api/admin/site-popups/${popup.id}` : "/api/admin/site-popups", popup ? "PUT" : "POST", form),
    onSuccess: () => {
      refreshLists();
      setDialogOpen(false);
      setEditing(null);
      toast({ title: "Pop-up salvo", description: "As alterações já foram aplicadas." });
    },
    onError: (mutationError: Error) => toast({ title: "Erro ao salvar", description: mutationError.message, variant: "destructive" }),
  });
  const activationMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiRequest("PATCH", `/api/admin/site-popups/${id}/activation`, { isActive }),
    onSuccess: () => refreshLists(),
    onError: (mutationError: Error) => toast({ title: "Erro ao alterar status", description: mutationError.message, variant: "destructive" }),
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/admin/site-popups/${id}`),
    onSuccess: () => {
      refreshLists();
      setDeletingId(null);
      toast({ title: "Pop-up excluído" });
    },
    onError: (mutationError: Error) => toast({ title: "Erro ao excluir", description: mutationError.message, variant: "destructive" }),
  });
  const saving = saveMutation.isPending;
  const closeDialog = (open: boolean) => {
    if (!open && saving) return;
    setDialogOpen(open);
    if (!open) setEditing(null);
  };
  const openCreate = () => { setEditing(null); setDialogOpen(true); };
  const openEdit = (popup: SitePopup) => { setEditing(popup); setDialogOpen(true); };
  const dateLabel = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Data indisponível" : `Criado em ${date.toLocaleDateString("pt-BR")}`;
  };

  return (
    <section aria-label="Pop-up do site" className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="max-w-2xl text-sm text-muted-foreground">Crie um pop-up com imagem clicável que aparece para visitantes no portal público.</p>
          <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400">Apenas um pop-up pode estar ativo por vez. Ao ativar um, os demais serão desativados automaticamente.</p>
        </div>
        <Button onClick={openCreate} className="shrink-0"><Plus className="mr-2 h-4 w-4" />Novo Pop-up</Button>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Carregando pop-ups">
          {[0, 1].map((item) => <div key={item} className="overflow-hidden rounded-xl border bg-card"><div className="aspect-[1.65] animate-pulse bg-muted" /><div className="space-y-3 p-4"><div className="h-4 w-36 animate-pulse rounded bg-muted" /><div className="h-9 animate-pulse rounded bg-muted" /></div></div>)}
        </div>
      ) : isError ? (
        <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-6">
          <p className="font-medium">Não foi possível carregar os pop-ups.</p>
          <p className="mt-1 text-sm text-muted-foreground">{(error as Error)?.message}</p>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching} className="mt-4">{isFetching ? "Tentando novamente…" : "Tentar novamente"}</Button>
        </div>
      ) : popups.length === 0 ? (
        <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed bg-card px-6 text-center">
          <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary"><ImagePlus className="h-6 w-6" /></span>
          <h2 className="font-semibold">Nenhum pop-up cadastrado</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">Adicione uma imagem para divulgar informações importantes no portal público.</p>
          <Button onClick={openCreate} variant="outline" className="mt-4"><Plus className="mr-2 h-4 w-4" />Criar primeiro pop-up</Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {popups.map((popup) => (
            <article key={popup.id} className={`overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md ${popup.isActive ? "ring-1 ring-primary/35" : ""}`}>
              <div className="relative flex aspect-[1.65] items-center justify-center bg-muted/50">
                <img src={popup.imageUrl} alt={popup.title || "Imagem do pop-up"} className="h-full w-full object-contain" loading="lazy" />
                <Badge className={`absolute left-3 top-3 ${popup.isActive ? "bg-emerald-700 text-white hover:bg-emerald-700" : "bg-background text-muted-foreground hover:bg-background"}`}>{popup.isActive ? "Ativo" : "Inativo"}</Badge>
              </div>
              <div className="space-y-3 p-4">
                <div className="flex min-h-10 items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold">{popup.title || "Pop-up sem título"}</h3>
                     <p className="mt-1 text-xs text-muted-foreground">{dateLabel(popup.createdAt)} · {popup.displaySize === "small" ? "Pequeno" : popup.displaySize === "large" ? "Grande" : "Médio"}</p>
                  </div>
                  {safeRedirect(popup.redirectUrl) && <a href={safeRedirect(popup.redirectUrl)!} target="_blank" rel="noopener noreferrer" aria-label="Abrir link configurado em nova aba" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><ExternalLink className="h-4 w-4" /></a>}
                </div>
                <div className="flex items-center gap-2 border-t pt-3">
                  <Button variant={popup.isActive ? "secondary" : "outline"} size="sm" onClick={() => activationMutation.mutate({ id: popup.id, isActive: !popup.isActive })} disabled={activationMutation.isPending || deleteMutation.isPending} className="min-w-0 flex-1">
                    {popup.isActive ? <ToggleRight className="mr-2 h-4 w-4" /> : <ToggleLeft className="mr-2 h-4 w-4" />}{popup.isActive ? "Desativar" : "Ativar"}
                  </Button>
                  <Button variant="outline" size="icon" aria-label="Editar pop-up" onClick={() => openEdit(popup)} disabled={saving}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="outline" size="icon" aria-label="Excluir pop-up" onClick={() => setDeletingId(popup.id)} disabled={deleteMutation.isPending}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {isFetching && !isLoading && <p className="text-right text-xs text-muted-foreground">Atualizando lista…</p>}

      <Dialog open={dialogOpen} onOpenChange={closeDialog}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl" onEscapeKeyDown={(event) => { if (saving) event.preventDefault(); }} onPointerDownOutside={(event) => { if (saving) event.preventDefault(); }}>
          <DialogHeader><DialogTitle>{editing ? "Editar Pop-up" : "Novo Pop-up"}</DialogTitle></DialogHeader>
          <PopupForm key={editing?.id ?? "new"} popup={editing} saving={saving} onClose={() => closeDialog(false)} onSave={(form) => saveMutation.mutate({ form, popup: editing })} />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deletingId)} onOpenChange={(open) => { if (!open && !deleteMutation.isPending) setDeletingId(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Excluir este pop-up?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Esta ação não pode ser desfeita. Se estiver ativo, ele também deixará de aparecer no portal público.</p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeletingId(null)} disabled={deleteMutation.isPending}>Cancelar</Button>
            <Button variant="destructive" onClick={() => deletingId && deleteMutation.mutate(deletingId)} disabled={deleteMutation.isPending}>{deleteMutation.isPending ? "Excluindo…" : <><Trash2 className="mr-2 h-4 w-4" />Excluir</>}</Button>
          </div>
          {deleteMutation.isError && <p role="alert" className="text-sm text-destructive">{(deleteMutation.error as Error).message}</p>}
        </DialogContent>
      </Dialog>
    </section>
  );
}