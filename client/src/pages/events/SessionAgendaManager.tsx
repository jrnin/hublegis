import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, Archive, Check, ChevronDown, ChevronRight, FileDown, FileText, Loader2, Play, Plus, Send, ShieldCheck, XCircle } from "lucide-react";
import logoPath from "@assets/logo-camara-urania.png";
import {
  canUseSessionAgendaPermission,
  sessionAgendaRoles,
  sessionAgendaRoleLabels,
  sessionAgendaSectionsSchema,
  sessionAgendaStatusLabels,
  type SessionAgendaPermission,
  type SessionAgendaPermissions,
  type SessionAgendaRole,
  type SessionAgendaSection,
} from "@shared/sessionAgendas";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SessionAgendaSectionsEditor } from "./SessionAgendaSectionsEditor";
import { generateSessionAgendaPdf } from "./sessionAgendaPdf";
import type { AgendaOptions, SessionAgendaHistoryEntry, SessionAgendaRecord } from "./sessionAgendaTypes";

const statusStyles: Record<string, string> = {
  rascunho: "border-slate-200 bg-slate-100 text-slate-700",
  revisao: "border-amber-200 bg-amber-50 text-amber-900",
  publicada: "border-blue-200 bg-blue-50 text-blue-800",
  execucao: "border-violet-200 bg-violet-50 text-violet-800",
  concluida: "border-emerald-200 bg-emerald-50 text-emerald-800",
  arquivada: "border-slate-200 bg-slate-100 text-slate-600",
  cancelada: "border-rose-200 bg-rose-50 text-rose-800",
};

const actionLabels: Record<string, string> = {
  created: "Pauta criada",
  saved: "Conteúdo salvo",
  submit_review: "Enviada para revisão",
  return_to_draft: "Retornada ao rascunho",
  publish: "Pauta publicada",
  retify: "Pauta retificada",
  start_execution: "Execução iniciada",
  complete: "Pauta concluída",
  archive: "Pauta arquivada",
  cancel: "Pauta cancelada",
};

function formatDate(value: string) {
  const date = value.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : date;
}

async function readResponse(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.message || `Não foi possível concluir a operação (${response.status}).`);
  return body;
}

async function loadLogoDataUrl() {
  const response = await fetch(logoPath);
  if (!response.ok) throw new Error("Não foi possível carregar a marca institucional para o PDF.");
  const reader = new FileReader();
  const data = new Promise<string>((resolve, reject) => {
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Não foi possível preparar a marca institucional."));
    reader.onerror = () => reject(new Error("Não foi possível preparar a marca institucional."));
  });
  reader.readAsDataURL(await response.blob());
  return data;
}

export default function SessionAgendaManager() {
  const { toast } = useToast();
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [sections, setSections] = useState<SessionAgendaSection[]>([]);
  const [permissionsExpanded, setPermissionsExpanded] = useState(false);
  const [justification, setJustification] = useState("");
  const [retificationMode, setRetificationMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hydratedAgendaKey, setHydratedAgendaKey] = useState("");
  const [permissionDraft, setPermissionDraft] = useState<SessionAgendaPermissions | null>(null);

  const optionsQuery = useQuery<AgendaOptions>({ queryKey: ["/api/session-agendas/options"] });
  const agendasQuery = useQuery<SessionAgendaRecord[]>({ queryKey: ["/api/session-agendas"] });
  const options = optionsQuery.data;
  const agendas = agendasQuery.data ?? [];
  const selectedAgenda = agendas.find((record) => record.agenda.eventId === selectedEventId) ?? null;
  const selectedEvent = options?.events.find((event) => event.id === selectedEventId) ?? null;
  const storedSections = selectedAgenda?.agenda.sections ?? [];
  const agendaKey = selectedAgenda ? `${selectedAgenda.agenda.id}:${selectedAgenda.agenda.revision}` : "";
  const sectionsReady = !selectedAgenda || hydratedAgendaKey === agendaKey;
  const isDirty = sectionsReady && JSON.stringify(sections) !== JSON.stringify(storedSections);
  const actionsDisabled = busy || !sectionsReady;

  useEffect(() => {
    if (options?.permissions) setPermissionDraft(structuredClone(options.permissions));
  }, [options?.permissions]);

  useEffect(() => {
    setSections(structuredClone(storedSections));
    setRetificationMode(false);
    setJustification("");
    setHydratedAgendaKey(agendaKey);
  }, [agendaKey]);

  const historyQuery = useQuery<SessionAgendaHistoryEntry[]>({
    queryKey: ["/api/session-agendas", selectedAgenda?.agenda.id, "history"],
    queryFn: () => apiRequest<SessionAgendaHistoryEntry[]>(`/api/session-agendas/${selectedAgenda?.agenda.id}/history`),
    enabled: Boolean(selectedAgenda?.agenda.id),
  });

  const createAgenda = useMutation({
    mutationFn: async (eventId: number) => {
      await apiRequest("POST", "/api/session-agendas", { eventId });
      return eventId;
    },
    onSuccess: async (eventId) => {
      setSelectedEventId(eventId);
      await queryClient.invalidateQueries({ queryKey: ["/api/session-agendas"] });
      toast({ title: "Pauta criada", description: "As seções iniciais estão prontas para edição." });
    },
    onError: (error: Error) => toast({ variant: "destructive", title: "Não foi possível criar a pauta", description: error.message }),
  });

  const savePermissions = useMutation({
    mutationFn: async (permissions: SessionAgendaPermissions) => {
      const response = await apiRequest("PUT", "/api/session-agendas/permissions", permissions);
      return response.json() as Promise<SessionAgendaPermissions>;
    },
    onSuccess: async (permissions) => {
      setPermissionDraft(permissions);
      await queryClient.invalidateQueries({ queryKey: ["/api/session-agendas/options"] });
      toast({ title: "Perfis atualizados", description: "As permissões da gestão de pautas foram salvas." });
    },
    onError: (error: Error) => toast({ variant: "destructive", title: "Não foi possível salvar os perfis", description: error.message }),
  });

  const saveSections = async (record: SessionAgendaRecord) => {
    const response = await apiRequest("PUT", `/api/session-agendas/${record.agenda.id}`, {
      expectedRevision: record.agenda.revision,
      sections,
    });
    const updated = await response.json() as SessionAgendaRecord;
    setSections(structuredClone(updated.agenda.sections));
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["/api/session-agendas"] }),
      queryClient.invalidateQueries({ queryKey: ["/api/session-agendas", record.agenda.id, "history"] }),
    ]);
    return updated;
  };

  const transition = async (action: string, currentSections = sections) => {
    if (!selectedAgenda) return;
    let record = selectedAgenda;
    if (JSON.stringify(currentSections) !== JSON.stringify(storedSections)) {
      record = await saveSections(selectedAgenda);
    }
    const response = await apiRequest("POST", `/api/session-agendas/${record.agenda.id}/transition`, {
      action,
      expectedRevision: record.agenda.revision,
      justification,
    });
    await response.json();
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["/api/session-agendas"] }),
      queryClient.invalidateQueries({ queryKey: ["/api/session-agendas", record.agenda.id, "history"] }),
    ]);
    setJustification("");
    setRetificationMode(false);
  };

  const publish = async (mode: "publish" | "retify") => {
    if (!selectedAgenda || !selectedEvent || !options) return;
    if (mode === "retify" && !justification.trim()) {
      throw new Error("Informe a justificativa da retificação.");
    }
    const finalSections = mode === "retify" || isDirty ? sections : storedSections;
    const validatedSections = sessionAgendaSectionsSchema.parse(finalSections);
    let record = selectedAgenda;
    if (mode === "publish" && isDirty) record = await saveSections(selectedAgenda);

    const logoDataUrl = await loadLogoDataUrl();
    const pdf = await generateSessionAgendaPdf(selectedEvent, validatedSections, options.activities, options.documents, logoDataUrl);
    const formData = new FormData();
    formData.append("file", pdf, `pauta-${selectedEvent.eventNumber}-${selectedEvent.eventDate.slice(0, 4)}.pdf`);
    formData.append("expectedRevision", String(record.agenda.revision));
    if (mode === "retify") {
      formData.append("justification", justification.trim());
      formData.append("sections", JSON.stringify(validatedSections));
    }
    const url = mode === "publish"
      ? `/api/session-agendas/${record.agenda.id}/publish`
      : `/api/session-agendas/${record.agenda.id}/retify`;
    const response = await fetch(url, { method: "POST", body: formData, credentials: "include" });
    const result = await readResponse(response);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["/api/session-agendas"] }),
      queryClient.invalidateQueries({ queryKey: ["/api/session-agendas", record.agenda.id, "history"] }),
      queryClient.invalidateQueries({ queryKey: ["/api/events"] }),
      queryClient.invalidateQueries({ queryKey: [`/api/events/${record.agenda.eventId}/details`] }),
    ]);
    setJustification("");
    setRetificationMode(false);
    toast({
      title: mode === "publish" ? "Pauta publicada" : "Retificação publicada",
      description: `O PDF foi registrado como documento Pauta nº ${result.publishedDocument?.documentNumber ?? ""} e vinculado ao evento.`,
    });
  };

  const run = async (operation: () => Promise<unknown>, successTitle?: string) => {
    setBusy(true);
    try {
      await operation();
      if (successTitle) toast({ title: successTitle });
    } catch (error) {
      toast({ variant: "destructive", title: "Não foi possível concluir a operação", description: error instanceof Error ? error.message : "Tente novamente." });
    } finally {
      setBusy(false);
    }
  };

  if (optionsQuery.isLoading || agendasQuery.isLoading) {
    return <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Carregando pautas e eventos…</div>;
  }
  if (optionsQuery.isError || agendasQuery.isError || !options) {
    const error = optionsQuery.error instanceof Error ? optionsQuery.error.message : "";
    return <div role="alert" className="flex gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"><AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />{error || "Não foi possível carregar eventos, matérias e documentos. Atualize a página e tente novamente."}</div>;
  }

  const status = selectedAgenda?.agenda.status;
  const canPrepare = canUseSessionAgendaPermission(options.currentUserRole, "prepareRoles", options.permissions);
  const canReview = canUseSessionAgendaPermission(options.currentUserRole, "reviewRoles", options.permissions);
  const canPublish = canUseSessionAgendaPermission(options.currentUserRole, "publishRoles", options.permissions);
  const canEdit = (canPrepare && (!selectedAgenda || status === "rascunho" || status === "revisao")) || (canPublish && retificationMode);
  const needsReason = ["rascunho", "revisao", "publicada", "execucao"].includes(status ?? "");
  const permissionsDirty = Boolean(permissionDraft && JSON.stringify(permissionDraft) !== JSON.stringify(options.permissions));
  const togglePermissionRole = (permission: SessionAgendaPermission, role: SessionAgendaRole, checked: boolean) => {
    setPermissionDraft((current) => {
      if (!current) return current;
      const roles = current[permission];
      return {
        ...current,
        [permission]: checked ? [...roles, role] : roles.filter((candidate) => candidate !== role),
      };
    });
  };

  return (
    <div className="space-y-6 pb-10">
      <header className="border-b border-slate-200 pb-5">
        <p className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-700"><FileText className="h-4 w-4" aria-hidden="true" /> Gestão de Sessões</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Gestão de pautas</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Organize matérias e documentos, prepare a ordem de apreciação e publique a pauta oficial vinculada à sessão.</p>
      </header>

      {options.canManagePermissions && permissionDraft && (
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
            <div className="min-w-0 space-y-1">
              <CardTitle className="text-base">Perfis autorizados</CardTitle>
              <CardDescription>Defina quem prepara, revisa e publica pautas. Administradores sempre mantêm acesso completo.</CardDescription>
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={permissionsExpanded ? "Recolher perfis autorizados" : "Expandir perfis autorizados"}
              aria-expanded={permissionsExpanded}
              aria-controls="session-agenda-permissions-content"
              onClick={() => setPermissionsExpanded((expanded) => !expanded)}
            >
              {permissionsExpanded
                ? <ChevronDown className="h-4 w-4" aria-hidden="true" />
                : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
            </Button>
          </CardHeader>
          <CardContent id="session-agenda-permissions-content" className={`space-y-5 ${permissionsExpanded ? "" : "hidden"}`}>
            <div className="grid gap-5 md:grid-cols-3">
              {([
                ["prepareRoles", "Preparar", "Criar, editar e enviar para revisão"],
                ["reviewRoles", "Revisar", "Retornar, cancelar e conduzir a pauta"],
                ["publishRoles", "Publicar", "Publicar a pauta e suas retificações"],
              ] as const).map(([permission, title, description]) => (
                <fieldset key={permission} className="space-y-3 rounded-lg border border-slate-200 p-4">
                  <legend className="px-1 text-sm font-semibold text-slate-900">{title}</legend>
                  <p className="text-xs leading-5 text-slate-600">{description}</p>
                  {sessionAgendaRoles.map((role) => (
                    <label key={role} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                      <Checkbox
                        checked={role === "admin" || permissionDraft[permission].includes(role)}
                        disabled={role === "admin"}
                        onCheckedChange={(checked) => togglePermissionRole(permission, role, checked === true)}
                      />
                      {sessionAgendaRoleLabels[role]}
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
            <Button disabled={!permissionsDirty || savePermissions.isPending} onClick={() => savePermissions.mutate(permissionDraft)}>
              {savePermissions.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Salvar permissões
            </Button>
          </CardContent>
        </Card>
      )}

      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Evento da pauta</CardTitle>
          <CardDescription>Selecione um evento existente. Cada evento pode ter uma pauta principal com versões retificadas.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 space-y-2">
            <Label htmlFor="agenda-event">Sessão ou reunião</Label>
            <Select value={selectedEventId ? String(selectedEventId) : ""} onValueChange={(value) => setSelectedEventId(Number(value))}>
              <SelectTrigger id="agenda-event"><SelectValue placeholder="Selecione o evento" /></SelectTrigger>
              <SelectContent>
                {options.events.map((event) => (
                  <SelectItem key={event.id} value={String(event.id)}>
                    {event.category} nº {event.eventNumber} · {formatDate(event.eventDate)} · {event.status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {selectedEvent && !selectedAgenda && canPrepare && (
            <Button onClick={() => createAgenda.mutate(selectedEvent.id)} disabled={createAgenda.isPending}>
              {createAgenda.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="mr-2 h-4 w-4" aria-hidden="true" />}
              Criar pauta
            </Button>
          )}
        </CardContent>
      </Card>

      {!selectedEvent && (
        <Card className="border-dashed border-slate-300 bg-slate-50/70">
          <CardContent className="py-10 text-center text-sm text-slate-600">Escolha um evento para consultar ou iniciar sua pauta.</CardContent>
        </Card>
      )}

      {selectedEvent && selectedAgenda && (
        <>
          <Card className="overflow-hidden border-slate-200 shadow-sm">
            <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-slate-900">{selectedEvent.category} nº {selectedEvent.eventNumber}</h2>
                  <Badge className={statusStyles[status!] ?? ""}>{sessionAgendaStatusLabels[status!]}</Badge>
                  <span className="text-xs text-slate-500">Revisão interna {selectedAgenda.agenda.revision}</span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{formatDate(selectedEvent.eventDate)} · {selectedEvent.eventTime} · {selectedEvent.location}</p>
              </div>
              {selectedAgenda.publishedDocument && (
                <Button variant="outline" asChild>
                  <a href={`/api/public/document-download/${selectedAgenda.publishedDocument.id}?inline=true`} target="_blank" rel="noreferrer">
                    <FileDown className="mr-2 h-4 w-4" aria-hidden="true" /> Abrir PDF publicado
                  </a>
                </Button>
              )}
            </CardContent>
          </Card>

          <SessionAgendaSectionsEditor
            sections={sections}
            activities={options.activities}
            documents={options.documents}
            disabled={!canEdit || !sectionsReady}
            onChange={setSections}
          />

          {retificationMode && (
            <Card className="border-amber-200 bg-amber-50/70">
              <CardContent className="space-y-3 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-950"><AlertCircle className="h-4 w-4" aria-hidden="true" />Justifique a retificação</div>
                <Textarea value={justification} onChange={(event) => setJustification(event.target.value)} placeholder="Explique o motivo da alteração que será publicada como nova versão." maxLength={2000} rows={3} />
                <p className="text-xs text-amber-900">A versão anterior continuará no histórico documental; a nova pauta substituirá a versão vigente no evento.</p>
              </CardContent>
            </Card>
          )}

          {needsReason && canReview && !retificationMode && (
            <div className="space-y-2">
              <Label htmlFor="agenda-justification">{status === "revisao" ? "Justificativa para retorno ou cancelamento" : "Justificativa para cancelamento"}</Label>
              <Textarea id="agenda-justification" value={justification} onChange={(event) => setJustification(event.target.value)} maxLength={2000} rows={2} placeholder="Obrigatória para essas operações." />
            </div>
          )}

          <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
            {(status === "rascunho" || status === "revisao") && canPrepare && (
              <Button variant="outline" disabled={actionsDisabled || !isDirty} onClick={() => void run(() => saveSections(selectedAgenda), "Pauta salva.")}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="mr-2 h-4 w-4" aria-hidden="true" />}
                Salvar alterações
              </Button>
            )}
            {status === "rascunho" && canPrepare && (
              <Button disabled={actionsDisabled} onClick={() => void run(() => transition("submit_review"))}>
                <Send className="mr-2 h-4 w-4" aria-hidden="true" /> Enviar para revisão
              </Button>
            )}
            {status === "revisao" && (
              <>
                {canReview && <Button variant="outline" disabled={actionsDisabled || !justification.trim()} onClick={() => void run(() => transition("return_to_draft"))}>
                  <XCircle className="mr-2 h-4 w-4" aria-hidden="true" /> Retornar ao rascunho
                </Button>}
                {canPublish && <Button disabled={actionsDisabled} onClick={() => void run(() => publish("publish"))}>
                  <ShieldCheck className="mr-2 h-4 w-4" aria-hidden="true" /> Gerar PDF e publicar
                </Button>}
              </>
            )}
            {status === "publicada" && (
              <>
                {!retificationMode && canReview && <Button disabled={actionsDisabled} onClick={() => void run(() => transition("start_execution"), "Execução iniciada.")}>
                  <Play className="mr-2 h-4 w-4" aria-hidden="true" /> Iniciar execução
                </Button>}
                {!retificationMode && canPublish && <Button variant="outline" disabled={actionsDisabled} onClick={() => { setRetificationMode(true); setJustification(""); }}>
                  <FileText className="mr-2 h-4 w-4" aria-hidden="true" /> Preparar retificação
                </Button>}
                {retificationMode && <Button disabled={actionsDisabled || !justification.trim()} onClick={() => void run(() => publish("retify"))}>
                  <ShieldCheck className="mr-2 h-4 w-4" aria-hidden="true" /> Publicar nova versão
                </Button>}
                {retificationMode && <Button variant="outline" disabled={actionsDisabled} onClick={() => { setRetificationMode(false); setSections(structuredClone(storedSections)); setJustification(""); }}>
                  Descartar retificação
                </Button>}
              </>
            )}
            {status === "execucao" && canReview && (
              <Button disabled={actionsDisabled} onClick={() => void run(() => transition("complete"), "Pauta concluída.")}>
                <Check className="mr-2 h-4 w-4" aria-hidden="true" /> Concluir pauta
              </Button>
            )}
            {status === "concluida" && canReview && (
              <Button variant="outline" disabled={actionsDisabled} onClick={() => void run(() => transition("archive"), "Pauta arquivada.")}>
                <Archive className="mr-2 h-4 w-4" aria-hidden="true" /> Arquivar
              </Button>
            )}
            {!retificationMode && canReview && !["cancelada", "arquivada", "concluida"].includes(status!) && (
              <Button variant="destructive" disabled={actionsDisabled || !justification.trim()} onClick={() => void run(() => transition("cancel"))}>
                <XCircle className="mr-2 h-4 w-4" aria-hidden="true" /> Cancelar com justificativa
              </Button>
            )}
            {isDirty && !canEdit && <p className="basis-full text-sm text-amber-800">Há alterações locais. Conclua ou cancele a retificação antes de sair desta pauta.</p>}
          </div>

          {historyQuery.isError && <div role="alert" className="text-sm text-rose-800">Não foi possível carregar o histórico da pauta.</div>}
          {historyQuery.data && historyQuery.data.length > 0 && (
            <Card className="border-slate-200">
              <CardHeader className="pb-3"><CardTitle className="text-base">Histórico da pauta</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {historyQuery.data.slice(0, 8).map((entry) => (
                  <div key={entry.id} className="flex flex-col justify-between gap-1 border-b border-slate-100 pb-3 last:border-0 last:pb-0 sm:flex-row sm:items-start">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{actionLabels[entry.action] ?? entry.action}</p>
                      <p className="mt-1 text-xs text-slate-500">Responsável: {entry.actorName || entry.actorId}</p>
                      {entry.justification && <p className="mt-1 text-sm text-slate-600">{entry.justification}</p>}
                    </div>
                    <time className="shrink-0 text-xs text-slate-500">{new Date(entry.createdAt).toLocaleString("pt-BR")}</time>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
