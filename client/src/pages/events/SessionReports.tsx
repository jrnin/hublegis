import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertCircle, ArrowDownToLine, CheckCircle2, FileText, RefreshCw, ShieldCheck, Users,
} from "lucide-react";
import type { SessionReportSession } from "@shared/sessionReports";
import type { CreateMinutes, FrequencyRow, MinutesCommand, MinutesStatus, MinutesVersion, MinutesWorkspace } from "@shared/sessionMinutes";
import { minutesStatusLabels } from "@shared/sessionMinutes";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SessionFacts } from "./sessionReports/SessionFacts";
import { SessionAiPanel } from "./sessionReports/SessionAiPanel";
import { dateLabel, dateTimeLabel } from "./sessionReports/format";

type Tab = "conference" | "minutes" | "frequency" | "history" | "ai";
type PendingRequest<T> = { key: string; payload: T; url: string };
type ActionName = MinutesCommand["action"];
type ReportMinutesVersion = MinutesVersion & { reportDocumentId: number | null };
type ReportMinutesWorkspace = Omit<MinutesWorkspace, "versions"> & { versions: ReportMinutesVersion[] };

async function getWorkspace(eventId: number) {
  return apiRequest<MinutesWorkspace>(`/api/session-reports/${eventId}/workspace`);
}

async function postJson<T>(url: string, payload: unknown): Promise<T> {
  const response = await apiRequest("POST", url, payload);
  return response.json() as Promise<T>;
}

async function downloadFile(url: string, filename: string) {
  const response = await fetch(url, { credentials: "include" });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data?.message || `Não foi possível exportar (${response.status}).`);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

function uuid() {
  return crypto.randomUUID();
}

function allowSessionAiLeave() {
  const event = new Event("session-ai-before-leave", { cancelable: true });
  window.dispatchEvent(event);
  return !event.defaultPrevented;
}

export default function SessionReports({ embeddedEventId }: { embeddedEventId?: number } = {}) {
  const { toast } = useToast();
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("conference");
  const [selectedVersionId, setSelectedVersionId] = useState<number | null>(null);
  const [body, setBody] = useState("");
  const [reason, setReason] = useState("");
  const [actionReason, setActionReason] = useState("");
  const [pendingAction, setPendingAction] = useState<ActionName | null>(null);
  const [rangeFrom, setRangeFrom] = useState("");
  const [rangeTo, setRangeTo] = useState("");
  const [nameFilter, setNameFilter] = useState("");
  const [frequencyEnabled, setFrequencyEnabled] = useState(false);
  const touchedRef = useRef(false);
  const loadedVersionRef = useRef<number | null>(null);
  const pendingCreateRef = useRef<PendingRequest<CreateMinutes> | null>(null);
  const pendingActionRef = useRef<PendingRequest<MinutesCommand> | null>(null);
  const queryKey = (eventId: number) => ["/api/session-reports", eventId, "workspace"] as const;

  const sessionsQuery = useQuery<SessionReportSession[]>({
    queryKey: ["/api/session-reports"],
    queryFn: () => apiRequest<SessionReportSession[]>("/api/session-reports"),
  });
  const sessions = sessionsQuery.data ?? [];
  const visibleSessions = useMemo(() => sessions.filter(({ snapshot }) =>
    `${snapshot.event.category} ${snapshot.event.eventNumber} ${snapshot.event.location}`.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR"))),
  [sessions, search]);
  const resolvedId = embeddedEventId ? String(embeddedEventId) : selectedId || String(visibleSessions[0]?.snapshot.event.id ?? "");
  const selected = sessions.find((item) => String(item.snapshot.event.id) === resolvedId) ?? null;
  const eventId = selected?.snapshot.event.id ?? embeddedEventId;
  const workspaceQuery = useQuery<ReportMinutesWorkspace>({
    queryKey: queryKey(eventId ?? 0),
    queryFn: () => getWorkspace(eventId!),
    enabled: Boolean(eventId),
  });
  const workspace = workspaceQuery.data;
  const versions = workspace?.versions ?? [];
  const latestVersion = versions.reduce<MinutesVersion | null>((latest, version) => !latest || version.version > latest.version ? version : latest, null);
  const currentVersion = versions.find((version) => version.id === selectedVersionId)
    ?? latestVersion;
  const isLatestSelected = currentVersion?.id === latestVersion?.id;
  const dirty = Boolean(currentVersion && body.trim() !== currentVersion.body.trim());
  const sourceChanged = Boolean(currentVersion && workspace && currentVersion.snapshot.sourceHash !== workspace.dossier.sourceHash);

  useEffect(() => {
    if (!workspace) return;
    const latest = workspace.versions.reduce<MinutesVersion | null>((result, version) => !result || version.version > result.version ? version : result, null);
    const preferred = workspace.versions.find((version) => version.id === selectedVersionId) ?? latest;
    if (!preferred) {
      if (!touchedRef.current) setBody("");
      return;
    }
    if (loadedVersionRef.current !== preferred.id) {
      if (touchedRef.current && !window.confirm("Há texto não salvo. Descartar a edição para abrir outra versão?")) return;
      setBody(preferred.body);
      setSelectedVersionId(preferred.id);
      loadedVersionRef.current = preferred.id;
      touchedRef.current = false;
    }
  }, [workspace, selectedVersionId]);

  const invalidateWorkspace = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKey(eventId ?? 0) }),
      queryClient.invalidateQueries({ queryKey: ["/api/session-reports"] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (request: PendingRequest<CreateMinutes>) => postJson<MinutesVersion>(request.url, request.payload),
    onSuccess: async (version) => {
      pendingCreateRef.current = null;
      touchedRef.current = false;
      setSelectedVersionId(version.id);
      setReason("");
      toast({ title: "Nova versão de minuta criada", description: `Versão ${version.version} registrada como documento imutável.` });
      await invalidateWorkspace();
    },
    onError: (error: Error) => {
      toast({ title: "Não foi possível criar a versão", description: error.message, variant: "destructive" });
      if (/409|conflito/i.test(error.message)) void workspaceQuery.refetch();
    },
  });
  const actionMutation = useMutation({
    mutationFn: (request: PendingRequest<MinutesCommand>) => postJson<MinutesVersion>(request.url, request.payload),
    onSuccess: async (version) => {
      pendingActionRef.current = null;
      setPendingAction(null);
      setActionReason("");
      toast({ title: "Etapa registrada", description: `A versão ${version.version} agora está ${minutesStatusLabels[version.status]}.` });
      await invalidateWorkspace();
    },
    onError: (error: Error) => {
      toast({ title: "A etapa não foi concluída", description: error.message, variant: "destructive" });
      if (/409|conflito/i.test(error.message)) void workspaceQuery.refetch();
    },
  });
  const exportMutation = useMutation({
    mutationFn: ({ format, version }: { format: "pdf" | "csv" | "json"; version?: number }) => {
      const base = `/api/session-reports/${eventId}`;
      const url = version ? `${base}/minutes/${version}/export/${format}` : `${base}/export/${format}`;
      return downloadFile(url, `sessao-${eventId}${version ? `-minuta-v${version}` : "-relatorio"}.${format}`);
    },
    onError: (error: Error) => toast({ title: "Exportação indisponível", description: error.message, variant: "destructive" }),
  });
  const frequencyExportMutation = useMutation({
    mutationFn: (format: "csv" | "json") => {
      const params = new URLSearchParams();
      if (rangeFrom) params.set("from", rangeFrom);
      if (rangeTo) params.set("to", rangeTo);
      if (nameFilter.trim()) params.set("name", nameFilter.trim());
      return downloadFile(
        `/api/session-reports/frequency/export/${format}?${params.toString()}`,
        `frequencia-amostra-${rangeFrom}-${rangeTo}.${format}`,
      );
    },
    onError: (error: Error) => toast({ title: "Exportação de frequência indisponível", description: error.message, variant: "destructive" }),
  });
  const draftTextMutation = useMutation({
    mutationFn: () => apiRequest<{ body: string }>(`/api/session-reports/${eventId}/draft-text`),
    onSuccess: (result) => {
      if (touchedRef.current && body.trim() && !window.confirm("Substituir o texto editado pelo texto-base gerado a partir dos registros da sessão?")) return;
      setBody(result.body);
      touchedRef.current = true;
      loadedVersionRef.current = null;
      toast({ title: "Texto-base preparado", description: "Revise o texto e registre-o como uma nova versão da minuta." });
    },
    onError: (error: Error) => toast({ title: "Não foi possível preparar o texto-base", description: error.message, variant: "destructive" }),
  });

  const frequencyParams = new URLSearchParams();
  if (rangeFrom) frequencyParams.set("from", rangeFrom);
  if (rangeTo) frequencyParams.set("to", rangeTo);
  if (nameFilter.trim()) frequencyParams.set("name", nameFilter.trim());
  const frequencyQuery = useQuery<FrequencyRow[]>({
    queryKey: ["/api/session-reports/frequency", rangeFrom, rangeTo, nameFilter],
    queryFn: () => apiRequest<FrequencyRow[]>(`/api/session-reports/frequency?${frequencyParams.toString()}`),
    enabled: frequencyEnabled && Boolean(rangeFrom && rangeTo),
  });

  function createVersion() {
    if (!eventId || !workspace) return;
    if (body.trim().length < 20) {
      toast({ title: "Texto incompleto", description: "A minuta precisa ter pelo menos 20 caracteres.", variant: "destructive" });
      return;
    }
    if (versions.length && reason.trim().length < 3) {
      toast({ title: "Informe o motivo", description: "Toda retificação deve registrar uma justificativa.", variant: "destructive" });
      return;
    }
    const payload: CreateMinutes = {
      requestId: uuid(),
      expectedVersion: (latestVersion?.version ?? 0) + 1,
      sourceHash: workspace.dossier.sourceHash,
      body: body.trim(),
      reason: reason.trim(),
    };
    const pending = { key: payload.requestId, payload, url: `/api/session-reports/${eventId}/minutes` };
    pendingCreateRef.current = pending;
    createMutation.mutate(pending);
  }

  function retryCreate() {
    if (pendingCreateRef.current) createMutation.mutate(pendingCreateRef.current);
  }

  function beginAction(action: ActionName) {
    if (!currentVersion || !workspace || !isLatestSelected || !workspace.canApprove && action !== "review") return;
    const labels: Record<ActionName, string> = {
      review: "Enviar esta versão para revisão?",
      approve: "A aprovação é uma etapa formal e irreversível. Uma retificação futura exigirá nova versão. Confirmar aprovação?",
      sign: "A assinatura interna registrará seu nome autenticado, horário e hash do conteúdo. Não é assinatura digital certificada. Confirmar?",
      publish: "A publicação é uma etapa formal irreversível: serão publicados os PDFs da Ata de Sessão e do Relatório de Sessão em Documentos. Esta etapa só deve ocorrer após assinatura interna. Confirmar a publicação dos dois documentos?",
    };
    if (action !== "review" && !window.confirm(labels[action])) return;
    if (action === "review" && !window.confirm(labels[action])) return;
    setActionReason("");
    setPendingAction(action);
  }

  function submitAction() {
    if (!currentVersion || !pendingAction) return;
    if (actionReason.trim().length < 3) return;
    const payload: MinutesCommand = {
      requestId: uuid(),
      expectedRevision: currentVersion.revision,
      action: pendingAction,
      reason: actionReason.trim(),
    };
    const pending = { key: payload.requestId, payload, url: `/api/session-reports/${eventId}/minutes/${currentVersion.version}/action` };
    pendingActionRef.current = pending;
    actionMutation.mutate(pending);
  }

  function retryAction() {
    if (pendingActionRef.current) actionMutation.mutate(pendingActionRef.current);
  }

  const eligibleActions: ActionName[] = currentVersion && isLatestSelected && !dirty && !sourceChanged
    ? currentVersion.status === "draft" ? ["review"]
      : currentVersion.status === "review" && workspace?.canApprove ? ["approve"]
        : currentVersion.status === "approved" && workspace?.canApprove ? ["sign"]
          : currentVersion.status === "signed" && workspace?.canApprove ? ["publish"] : []
    : [];
  const sessionTitle = selected ? `${selected.snapshot.event.category} nº ${selected.snapshot.event.eventNumber}` : "Sessão";

  if (sessionsQuery.isLoading) return <LoadingPanel />;
  if (sessionsQuery.isError) return <ErrorPanel message={(sessionsQuery.error as Error).message} onRetry={() => void sessionsQuery.refetch()} />;

  return <section className="space-y-5 pb-10" aria-labelledby="session-reports-title">
    <header className="border-b border-slate-200 pb-5">
      <p className="mb-2 flex items-center gap-2 text-sm font-medium text-emerald-800"><FileText className="h-4 w-4" aria-hidden="true" /> Gestão de Sessões</p>
      <h1 id="session-reports-title" className="text-2xl font-bold tracking-tight text-slate-950">Atas e Relatórios</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Confira os registros oficiais, redija minutas versionadas e acompanhe aprovação, assinatura interna e publicação em etapas separadas.</p>
    </header>

    {!embeddedEventId && <Card>
      <CardContent className="grid gap-4 p-4 md:grid-cols-[minmax(220px,1fr)_minmax(260px,1.4fr)] md:items-end">
        <label className="space-y-1.5 text-sm font-medium text-slate-700">
          Sessão para conferência
          <Select value={selected ? String(selected.snapshot.event.id) : ""} disabled={createMutation.isPending || actionMutation.isPending} onValueChange={value => {
            if (!allowSessionAiLeave()) return;
            if (touchedRef.current && !window.confirm("Há texto não salvo. Descartar a edição para trocar de sessão?")) return;
            touchedRef.current = false;
            loadedVersionRef.current = null;
            pendingCreateRef.current = null;
            pendingActionRef.current = null;
            setSelectedVersionId(null);
            setPendingAction(null);
            setBody("");
            setReason("");
            setSelectedId(value);
          }}>
            <SelectTrigger aria-label="Selecione uma sessão"><SelectValue placeholder="Selecione uma sessão" /></SelectTrigger>
            <SelectContent>{visibleSessions.map(({ snapshot }) => <SelectItem key={snapshot.event.id} value={String(snapshot.event.id)}>{snapshot.event.category} nº {snapshot.event.eventNumber} · {dateLabel(snapshot.event.eventDate)}</SelectItem>)}</SelectContent>
          </Select>
        </label>
        <label className="space-y-1.5 text-sm font-medium text-slate-700">
          Buscar sessão
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Categoria, número ou local" />
        </label>
        {!sessions.length && <div className="rounded-md border border-dashed p-4 text-sm text-slate-600 md:col-span-2">Nenhuma sessão com registros de relatório disponível.</div>}
        {sessions.length > 0 && visibleSessions.length === 0 && <p className="text-sm text-slate-600 md:col-span-2">Nenhuma sessão corresponde à busca.</p>}
      </CardContent>
    </Card>}

    {!selected && embeddedEventId && <Card><CardContent className="p-5 text-sm text-slate-600">Não há registros de sessão disponíveis para consulta neste evento.</CardContent></Card>}
    {selected && <>
      <Card className="border-emerald-100">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-slate-900">{sessionTitle}</h2>
              <Badge variant="outline">{selected.snapshot.agenda.status}</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-600">{dateLabel(selected.snapshot.event.eventDate)} · {selected.snapshot.event.eventTime} · {selected.snapshot.event.location}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={exportMutation.isPending} onClick={() => exportMutation.mutate({ format: "pdf" })}><ArrowDownToLine className="mr-2 h-4 w-4" />Relatório PDF</Button>
            <Button variant="outline" size="sm" disabled={exportMutation.isPending} onClick={() => exportMutation.mutate({ format: "csv" })}>CSV</Button>
            <Button variant="outline" size="sm" disabled={exportMutation.isPending} onClick={() => exportMutation.mutate({ format: "json" })}>JSON</Button>
          </div>
        </CardContent>
      </Card>

      <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-2" role="tablist" aria-label="Conteúdo de atas e relatórios">
        {([
          ["conference", "Conferência dos fatos"], ["minutes", "Minuta e fluxo"], ["history", "Histórico"], ["frequency", "Frequência"], ["ai", "Áudio e IA"],
        ] as [Tab, string][]).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => {
          if (id !== tab && !allowSessionAiLeave()) return;
          setTab(id);
        }}
          className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${tab === id ? "bg-emerald-800 text-white" : "text-slate-700 hover:bg-emerald-50 hover:text-emerald-900"}`}>{label}</button>)}
      </nav>

      {workspaceQuery.isLoading && <LoadingPanel compact />}
      {workspaceQuery.isError && <ErrorPanel message={(workspaceQuery.error as Error).message} onRetry={() => void workspaceQuery.refetch()} />}
      {workspace && tab === "conference" && <SessionFacts dossier={currentVersion?.snapshot ?? workspace.dossier} comparison={currentVersion ? workspace.dossier : null} />}
      {selected && tab === "ai" && <SessionAiPanel key={eventId} eventId={eventId!} />}
      {workspace && tab === "minutes" && <div className="space-y-4">
        <WorkflowBanner version={currentVersion} canApprove={workspace.canApprove} />
        {sourceChanged && <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">Os fatos oficiais foram retificados após a criação desta versão. Confira os registros e crie uma nova versão antes de aprovar, assinar ou publicar. A versão anterior permanece preservada.</p>}
        {pendingCreateRef.current && createMutation.isError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <span>Não foi possível confirmar a criação. A mesma requisição está preservada para uma repetição segura.</span>
          <Button size="sm" onClick={retryCreate} disabled={createMutation.isPending}>Repetir solicitação original</Button>
        </div>}
        {pendingActionRef.current && actionMutation.isError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <span>Não foi possível confirmar a etapa. A ação original permanece preservada.</span>
          <Button size="sm" onClick={retryAction} disabled={actionMutation.isPending}>Repetir ação original</Button>
        </div>}
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.8fr)]">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><CardTitle className="text-base">{currentVersion ? `Minuta · versão ${currentVersion.version}` : "Nova minuta"}</CardTitle><CardDescription>Texto simples editável. Alterações só entram no histórico quando uma nova versão é registrada.</CardDescription></div>
                {currentVersion && <Badge variant={currentVersion.status === "published" ? "default" : "secondary"}>{minutesStatusLabels[currentVersion.status]}</Badge>}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {currentVersion && !isLatestSelected && <div role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">Versão histórica somente para leitura de referência. Abra a versão mais recente para continuar o fluxo.</div>}
              {currentVersion && <div className="flex flex-wrap gap-x-5 gap-y-2 rounded-md bg-slate-50 p-3 text-xs text-slate-600">
                <span>Conteúdo registrado por <strong>{currentVersion.createdBy}</strong> · {dateTimeLabel(currentVersion.createdAt)}</span>
                <span className="break-all">Hash do conteúdo: <strong>{currentVersion.contentHash}</strong></span>
                {currentVersion.signedBy && <span>Assinatura interna: <strong>{currentVersion.signedBy}</strong> · {dateTimeLabel(currentVersion.signedAt)} · hash assinado {currentVersion.signedHash || "não informado"}</span>}
              </div>}
              <Button type="button" variant="outline" size="sm" disabled={draftTextMutation.isPending || !isLatestSelected} onClick={() => draftTextMutation.mutate()}>
                <FileText className="mr-2 h-4 w-4" />{draftTextMutation.isPending ? "Preparando texto-base…" : "Gerar texto-base dos registros"}
              </Button>
              <p className="text-xs leading-5 text-slate-500">O texto-base é determinístico e parte dos fatos registrados. Não há transcrição automática nem alteração dos registros oficiais. A geração nunca publica uma ata.</p>
              <Label htmlFor="minutes-body">Texto da minuta</Label>
              <Textarea id="minutes-body" value={body} onChange={(event) => { setBody(event.target.value); touchedRef.current = true; }} disabled={!isLatestSelected} rows={18} maxLength={200000} className="min-h-[340px] resize-y font-serif leading-7" placeholder="Gere o texto-base ou redija a minuta aqui. O conteúdo não altera os fatos oficiais." />
              <div className="flex justify-between text-xs text-slate-500"><span>{dirty ? "Edição local ainda não registrada" : "Texto da versão carregada"}</span><span>{body.length.toLocaleString("pt-BR")} / 200.000</span></div>
              {versions.length > 0 && <div className="space-y-1.5">
                <Label htmlFor="rectification-reason">Motivo da retificação / nova versão</Label>
                <Textarea id="rectification-reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={2000} rows={2} placeholder="Descreva por que esta nova versão foi criada." />
                <p className="text-xs text-slate-500">Uma edição nunca sobrescreve a versão anterior. A nova versão reinicia aprovação e assinatura.</p>
              </div>}
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={pendingCreateRef.current && createMutation.isError ? retryCreate : createVersion} disabled={createMutation.isPending || !isLatestSelected || (!pendingCreateRef.current && (body.trim().length < 20 || (versions.length > 0 && reason.trim().length < 3)))}>
                  {createMutation.isPending ? "Registrando versão…" : pendingCreateRef.current && createMutation.isError ? "Repetir solicitação original" : versions.length ? "Criar nova versão" : "Registrar minuta"}
                </Button>
                {currentVersion && <Button variant="outline" disabled={exportMutation.isPending} onClick={() => exportMutation.mutate({ format: "pdf", version: currentVersion.version })}><ArrowDownToLine className="mr-2 h-4 w-4" />Exportar esta versão em PDF</Button>}
              </div>
              {pendingAction && <div className="space-y-3 rounded-md border border-emerald-200 bg-emerald-50/50 p-4">
                <p className="text-sm font-semibold text-slate-900">Confirmar etapa: {pendingAction === "review" ? "enviar para revisão" : pendingAction === "approve" ? "aprovar minuta" : pendingAction === "sign" ? "assinar internamente" : "publicar ata"}</p>
                <Label htmlFor="workflow-reason">Justificativa registrada no histórico (mínimo 3 caracteres)</Label>
                <Textarea id="workflow-reason" value={actionReason} onChange={(event) => setActionReason(event.target.value)} rows={2} maxLength={2000} />
                <div className="flex gap-2"><Button size="sm" disabled={actionMutation.isPending || (!pendingActionRef.current && actionReason.trim().length < 3)} onClick={pendingActionRef.current && actionMutation.isError ? retryAction : submitAction}>{pendingActionRef.current && actionMutation.isError ? "Repetir ação original" : "Confirmar etapa"}</Button><Button size="sm" variant="outline" onClick={() => setPendingAction(null)}>Cancelar</Button></div>
              </div>}
            </CardContent>
          </Card>
          <aside className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-base">Fluxo formal</CardTitle><CardDescription>Encerramento oficial antecede a consolidação. Publicação é sempre uma ação separada.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                <ol className="space-y-2 text-sm">
                  {(["draft", "review", "approved", "signed", "published"] as MinutesStatus[]).map((status, index) => <li key={status} className="flex items-center gap-2">
                    {currentVersion && ["draft", "review", "approved", "signed", "published"].indexOf(currentVersion.status) >= index ? <CheckCircle2 className="h-4 w-4 text-emerald-700" /> : <span className="h-4 w-4 rounded-full border border-slate-300" />}
                    <span className={currentVersion?.status === status ? "font-semibold text-emerald-900" : "text-slate-700"}>{minutesStatusLabels[status]}</span>
                  </li>)}
                </ol>
                {!workspace.canApprove && <p className="rounded-md bg-amber-50 p-3 text-xs leading-5 text-amber-900">Aprovação, assinatura interna e publicação ficam disponíveis apenas à Mesa Diretora atual ou à administração, conforme autorização do sistema.</p>}
                {currentVersion?.status === "signed" && <p className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs leading-5 text-emerald-950">Assinatura interna autenticada de {currentVersion.signedBy} em {dateTimeLabel(currentVersion.signedAt)}. O registro contém hash do conteúdo; não equivale a certificado digital.</p>}
                {currentVersion?.status === "published" && <p className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm">Ata de Sessão publicada em Documentos em {dateTimeLabel(currentVersion.publishedAt)}{currentVersion.documentId ? ` · Documento nº ${currentVersion.documentId}` : ""}. Relatório de Sessão publicado{currentVersion.reportDocumentId ? ` · Documento nº ${currentVersion.reportDocumentId}` : ""}.</p>}
                {currentVersion?.status === "published" && <div className="space-y-2 text-sm">
                  <a className="block font-medium text-emerald-800 underline" href={`/documents/${currentVersion.documentId}`}>Abrir ata publicada em Documentos</a>
                  <a className="block font-medium text-emerald-800 underline" href={`/documents/${currentVersion.reportDocumentId}`}>Abrir relatório publicado em Documentos</a>
                  <p className="text-xs leading-5 text-slate-600">Para apreciar a ata anterior em outra sessão, selecione o documento publicado como item na <a href="/gestao-sessoes/pautas" className="text-emerald-800 underline">pauta da sessão</a>.</p>
                </div>}
                <div className="grid gap-2">
                  {eligibleActions.map((action) => <Button key={action} variant={action === "publish" ? "default" : "outline"} disabled={actionMutation.isPending || Boolean(pendingAction)} onClick={() => beginAction(action)}>
                    {action === "review" ? "Enviar para revisão" : action === "approve" ? "Aprovar minuta" : action === "sign" ? "Assinar internamente" : "Publicar ata"}
                  </Button>)}
                  {currentVersion?.status === "published" && <p className="text-xs text-slate-600">Ata publicada. Uma correção deve ser registrada como nova versão; esta versão permanece preservada.</p>}
                </div>
                <p className="text-xs leading-5 text-slate-500">A assinatura registra identidade autenticada, data/hora e hash. Não é assinatura digital certificada e não altera fatos de origem.</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Fotografia da minuta</CardTitle><CardDescription>A versão mantém os registros de origem usados na sua criação.</CardDescription></CardHeader>
              <CardContent className="space-y-2 break-all text-xs text-slate-600">
                <p><strong>Hash da origem atual:</strong> {workspace.dossier.sourceHash}</p>
                {currentVersion && <><p><strong>Hash da origem nesta versão:</strong> {currentVersion.snapshot.sourceHash}</p><p><strong>Motivo:</strong> {currentVersion.reason || "Primeira versão"}</p></>}
                {workspace.dossier.snapshot.event.status && <p><strong>Estado da sessão:</strong> {workspace.dossier.snapshot.event.status}</p>}
              </CardContent>
            </Card>
          </aside>
        </div>
      </div>}
      {workspace && tab === "history" && <HistoryPanel
        versions={versions}
        legacy={selected.versions}
        selectedId={currentVersion?.id ?? null}
        onSelect={(version) => {
          if (touchedRef.current && !window.confirm("Há texto não salvo. Descartar a edição para abrir esta versão?")) return;
          touchedRef.current = false;
          setSelectedVersionId(version.id);
          setTab("minutes");
        }}
        onRefresh={() => { void workspaceQuery.refetch(); void sessionsQuery.refetch(); }}
        refreshing={workspaceQuery.isFetching || sessionsQuery.isFetching}
        onExport={(format, version) => exportMutation.mutate({ format, version })}
      />}
      {tab === "frequency" && <FrequencyPanel
        from={rangeFrom} to={rangeTo} name={nameFilter} rows={frequencyQuery.data ?? []}
        loading={frequencyQuery.isFetching} error={frequencyQuery.error instanceof Error ? frequencyQuery.error.message : ""}
        onFrom={setRangeFrom} onTo={setRangeTo} onName={setNameFilter}
        onSearch={() => { setFrequencyEnabled(true); void frequencyQuery.refetch(); }}
        onRetry={() => void frequencyQuery.refetch()}
        exporting={frequencyExportMutation.isPending}
        onExport={(format) => frequencyExportMutation.mutate(format)}
      />}
    </>}
  </section>;
}

function WorkflowBanner({ version, canApprove }: { version: MinutesVersion | null; canApprove: boolean }) {
  return <div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-start">
    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" />
    <div className="text-sm leading-6 text-amber-950">
      <strong>{version ? `Etapa atual: ${minutesStatusLabels[version.status]}.` : "Minuta ainda não registrada."}</strong>
      <p>Somente após o encerramento formal a conferência pode ser consolidada. A minuta não é ata aprovada; aprovar, assinar e publicar são etapas separadas. Nenhuma ação publica automaticamente.</p>
      {!canApprove && <p className="mt-1">Seu perfil pode conferir e encaminhar para revisão; ações formais dependem de integrante autorizado da Mesa Diretora atual ou de administrador.</p>}
    </div>
  </div>;
}

function HistoryPanel({ versions, legacy, selectedId, onSelect, onRefresh, refreshing, onExport }: {
  versions: ReportMinutesVersion[]; legacy: SessionReportSession["versions"]; selectedId: number | null;
  onSelect: (version: ReportMinutesVersion) => void; onRefresh: () => void; refreshing: boolean;
  onExport: (format: "pdf" | "csv" | "json", version?: number) => void;
}) {
  return <div className="space-y-4">
    <Card>
      <CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><div><CardTitle className="text-base">Versões de minuta e trilha de auditoria</CardTitle><CardDescription>Versões são imutáveis. Uma correção cria novo registro e reinicia as etapas formais.</CardDescription></div>
        <Button size="sm" variant="outline" onClick={onRefresh} disabled={refreshing}><RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />Atualizar histórico</Button></div></CardHeader>
      <CardContent className="space-y-3">
        {versions.length ? [...versions].sort((a, b) => b.version - a.version).map((version) => <article key={version.id} className={`rounded-md border p-4 ${selectedId === version.id ? "border-emerald-500 bg-emerald-50/30" : ""}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-slate-900">Minuta · versão {version.version}</h3><Badge variant="secondary">{minutesStatusLabels[version.status]}</Badge></div>
              <p className="mt-1 text-xs text-slate-600">Criada por {version.createdBy} · {dateTimeLabel(version.createdAt)} · revisão {version.revision}</p>
              <p className="mt-1 break-all text-xs text-slate-500">Hash do conteúdo: {version.contentHash}</p></div>
            <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => onSelect(version)}>Visualizar fotografia</Button>
              {(["pdf", "csv", "json"] as const).map((format) => <Button key={format} size="sm" variant="outline" aria-label={`Exportar versão ${version.version} em ${format.toUpperCase()}`} onClick={() => onExport(format, version.version)}>{format.toUpperCase()}</Button>)}</div>
          </div>
          <div className="mt-3 grid gap-2 text-xs text-slate-600 md:grid-cols-2">
            <p>Motivo: {version.reason || "Primeira versão"}</p>
            {version.approvedBy && <p>Aprovada por {version.approvedBy} · {dateTimeLabel(version.approvedAt)}</p>}
            {version.signedBy && <p>Assinatura interna: {version.signedBy} · {dateTimeLabel(version.signedAt)} · hash {version.signedHash || "não informado"}</p>}
            {version.publishedAt && <p>Ata de Sessão publicada em {dateTimeLabel(version.publishedAt)}{version.documentId ? ` · Documento nº ${version.documentId}` : ""}</p>}
            {version.publishedAt && <p>Relatório de Sessão publicado{version.reportDocumentId ? ` · Documento nº ${version.reportDocumentId}` : ""}</p>}
          </div>
          {!!version.history.length && <ol className="mt-3 space-y-2 border-l border-slate-200 pl-4">{version.history.map((entry, index) => <li key={`${entry.requestId}-${index}`} className="text-xs text-slate-600">
            <strong className="text-slate-800">{entry.action}</strong> · {entry.actor} · {dateTimeLabel(entry.at)}<p>{entry.reason}</p>
          </li>)}</ol>}
        </article>) : <p className="rounded-md border border-dashed p-5 text-sm text-slate-600">Ainda não há versões de minuta registradas. Gere um texto-base ou redija a primeira versão na aba Minuta e fluxo.</p>}
      </CardContent>
    </Card>
    <Card>
      <CardHeader><CardTitle className="text-base">Documentos históricos legados</CardTitle><CardDescription>Arquivos antigos são preservados como referência. Eles não substituem o novo fluxo de aprovação e publicação.</CardDescription></CardHeader>
      <CardContent className="space-y-2">
        {legacy.length ? legacy.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded border px-3 py-3">
          <div className="text-sm"><p className="font-medium">{item.fileName} · versão {item.version}</p><p className="text-xs text-slate-500">{dateTimeLabel(item.generatedAt)} · {item.generatedBy}</p></div>
          <Button asChild size="sm" variant="outline"><a href={item.downloadUrl}><ArrowDownToLine className="mr-2 h-4 w-4" />Baixar PDF histórico</a></Button>
        </div>) : <p className="text-sm text-slate-500">Nenhum arquivo legado para esta sessão.</p>}
      </CardContent>
    </Card>
  </div>;
}

function FrequencyPanel({ from, to, name, rows, loading, error, onFrom, onTo, onName, onSearch, onRetry, exporting, onExport }: {
  from: string; to: string; name: string; rows: FrequencyRow[]; loading: boolean; error: string;
  onFrom: (value: string) => void; onTo: (value: string) => void; onName: (value: string) => void;
  onSearch: () => void; onRetry: () => void;
  exporting: boolean; onExport: (format: "csv" | "json") => void;
}) {
  return <Card>
    <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4 text-emerald-800" />Frequência registrada no período</CardTitle>
      <CardDescription>Indicador de amostra: considera somente sessões em que houve registro de frequência. Não representa frequência completa nem denominador de sessões elegíveis.</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_auto] lg:items-end">
        <label className="space-y-1 text-sm font-medium">De<Input type="date" value={from} onChange={(event) => onFrom(event.target.value)} /></label>
        <label className="space-y-1 text-sm font-medium">Até<Input type="date" value={to} onChange={(event) => onTo(event.target.value)} /></label>
        <label className="space-y-1 text-sm font-medium">Nome<Input value={name} onChange={(event) => onName(event.target.value)} placeholder="Filtrar parlamentar" /></label>
        <Button onClick={onSearch} disabled={!from || !to || loading}>{loading ? "Consultando…" : "Consultar período"}</Button>
      </div>
      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"><span>{error}</span><Button size="sm" variant="outline" onClick={onRetry}>Tentar novamente</Button></div>}
      {loading && <div aria-label="Carregando frequência" className="space-y-2"><div className="h-10 animate-pulse rounded bg-emerald-50" /><div className="h-16 animate-pulse rounded bg-slate-100" /><div className="h-16 animate-pulse rounded bg-slate-100" /></div>}
      {!loading && !error && rows.length > 0 && <div className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-[620px] text-left text-sm">
          <caption className="sr-only">Resumo de presenças registradas por parlamentar</caption>
          <thead className="bg-emerald-50 text-xs uppercase tracking-wide text-emerald-950"><tr><th className="px-3 py-3">Parlamentar</th><th className="px-3 py-3">Registros</th><th className="px-3 py-3">Presente</th><th className="px-3 py-3">Ausente</th><th className="px-3 py-3">Justificado</th><th className="px-3 py-3">Amostra</th></tr></thead>
          <tbody className="divide-y">{rows.map((row) => <tr key={row.userId}><th scope="row" className="px-3 py-3 font-medium">{row.name}</th><td className="px-3 py-3">{row.recorded}</td><td className="px-3 py-3">{row.present}</td><td className="px-3 py-3">{row.absent}</td><td className="px-3 py-3">{row.justified}</td><td className="px-3 py-3">{row.recorded} sessões com frequência registrada</td></tr>)}</tbody>
        </table>
      </div>}
      {from && to && <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={exporting || !from || !to} onClick={() => onExport("csv")}>Exportar amostra CSV</Button>
        <Button variant="outline" size="sm" disabled={exporting || !from || !to} onClick={() => onExport("json")}>Exportar amostra JSON</Button>
      </div>}
      {!loading && !error && rows.length === 0 && from && to && <p className="rounded-md border border-dashed p-5 text-sm text-slate-600">Nenhum registro de frequência encontrado neste período. Isso não significa ausência: sessões sem lançamento não entram na amostra.</p>}
      {!from || !to ? <p className="text-sm text-slate-500">Escolha as duas datas para consultar. Os resultados contam apenas sessões com frequência efetivamente registrada.</p> : null}
    </CardContent>
  </Card>;
}

function LoadingPanel({ compact = false }: { compact?: boolean }) {
  return <div aria-label="Carregando registros" className="space-y-3">{!compact && <div className="h-7 w-56 animate-pulse rounded bg-emerald-100" />}<div className="h-20 animate-pulse rounded-lg bg-emerald-50" /><div className="grid gap-3 md:grid-cols-3"><div className="h-32 animate-pulse rounded-lg bg-slate-100" /><div className="h-32 animate-pulse rounded-lg bg-slate-100" /><div className="h-32 animate-pulse rounded-lg bg-slate-100" /></div></div>;
}
function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"><span className="flex items-center gap-2"><AlertCircle className="h-5 w-5 shrink-0" />{message || "Não foi possível carregar os registros."}</span><Button variant="outline" onClick={onRetry}>Tentar novamente</Button></div>;
}
