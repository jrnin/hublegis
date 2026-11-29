import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, ArrowRight, CalendarDays, Check, ChevronDown, Circle, Clock3,
  Download, ExternalLink, FileClock, FileText, History, Mic, Pause, Play, RefreshCw,
  ShieldCheck, Users, Wifi, WifiOff,
} from "lucide-react";
import type { CommandSessionSummary, ExecutionCommand, ExecutionSnapshot, ExecutionStepId } from "@shared/sessionExecution";
import type { ElectronicVotingSnapshot } from "@shared/sessionElectronicVoting";
import { executionSteps } from "@shared/sessionExecution";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import ElectronicVotingManager from "./ElectronicVotingManager";
import SessionAttendanceManager from "./SessionAttendanceManager";
import SessionSpeakerManager from "./SessionSpeakerManager";
import SessionReports from "./SessionReports";

type CommandAction = ExecutionCommand["action"];
type OccurrenceKind = Extract<ExecutionCommand, { action: "occurrence" }>["kind"];
type PendingAction = { action: CommandAction; label: string; kind?: OccurrenceKind } | null;
type StoredCommand = { eventId: number; command: ExecutionCommand };

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "include",
    headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.message || `Falha na solicitação (${response.status}).`);
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return data as T;
}

function dateLabel(value: string) {
  const raw = value.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : raw;
}
function timeLabel(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value.slice(11, 16) || value : date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
function durationLabel(value: number) {
  const s = Math.max(0, Math.floor(value));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}
function itemLabel(item: any) {
  return item?.title?.trim() || item?.ementa?.trim() || "Item da pauta";
}
function eventLabel(session: CommandSessionSummary) {
  return `${session.category} nº ${session.eventNumber}`;
}

export default function SessionCommandCenter() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pending, setPending] = useState<PendingAction>(null);
  const [reason, setReason] = useState("");
  const [pendingCommand, setPendingCommand] = useState<StoredCommand | null>(null);
  const [commandBusy, setCommandBusy] = useState(false);
  const commandBusyRef = useRef(false);
  const pendingCommandRef = useRef<StoredCommand | null>(null);
  const controlBusyRef = useRef(false);
  const [controlBusy, setControlBusy] = useState(false);
  const [panelsOpen, setPanelsOpen] = useState(false);
  const [activePanel, setActivePanel] = useState("presence");
  const [showHistory, setShowHistory] = useState(false);
  const [showReports, setShowReports] = useState(false);
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [now, setNow] = useState(Date.now());
  const [serverOffset, setServerOffset] = useState(0);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    const ticker = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.clearInterval(ticker);
    };
  }, []);

  const sessionsQuery = useQuery<CommandSessionSummary[]>({
    queryKey: ["command-center-sessions"],
    queryFn: () => requestJson("/api/councilor-panel/control/command-center/sessions"),
    refetchInterval: online ? 10000 : false,
    refetchOnWindowFocus: true,
  });
  const sessions = sessionsQuery.data ?? [];
  const selected = sessions.find((session) => session.id === selectedId) ?? null;

  useEffect(() => {
    if (!sessions.length) return;
    const params = new URLSearchParams(window.location.search);
    const urlValue = params.get("eventId");
    const storedValue = window.localStorage.getItem("command-center-event");
    const fromUrl = urlValue ? Number(urlValue) : NaN;
    const fromStorage = storedValue ? Number(storedValue) : NaN;
    const candidate = sessions.find((session) => session.id === selectedId)
      ?? sessions.find((session) => session.id === fromUrl)
      ?? sessions.find((session) => session.id === fromStorage)
      ?? sessions.find((session) => session.ready)
      ?? sessions[0];
    if (candidate && candidate.id !== selectedId) setSelectedId(candidate.id);
  }, [sessions, selectedId]);

  useEffect(() => {
    if (!selected) return;
    window.localStorage.setItem("command-center-event", String(selected.id));
    const params = new URLSearchParams(window.location.search);
    if (params.get("eventId") !== String(selected.id)) {
      params.set("eventId", String(selected.id));
      window.history.replaceState({}, "", `${window.location.pathname}?${params.toString()}${window.location.hash}`);
    }
  }, [selected]);

  const snapshotQuery = useQuery<ExecutionSnapshot>({
    queryKey: ["command-center-execution", selected?.id],
    queryFn: () => requestJson(`/api/councilor-panel/control/events/${selected!.id}/execution`),
    enabled: Boolean(selected),
    refetchInterval: online ? 5000 : false,
    refetchOnWindowFocus: true,
  });
  const snapshot = snapshotQuery.data;
  const control = snapshot?.control;
  const execution = snapshot?.execution;
  const liveReadOnly = execution?.status === "suspended" || execution?.status === "finished";
  const stepPanel = execution?.step === 0 || execution?.step === 1 ? "presence"
    : execution?.step === 2 || execution?.step === 3 ? "agenda"
      : execution?.step === 4 || execution?.step === 5 ? "voting"
        : execution?.step === 6 || execution?.step === 7 ? "reports" : "presence";
  useEffect(() => {
    if (selected) setActivePanel(stepPanel);
  }, [selected?.id, execution?.step, stepPanel]);
  const sections = control?.agenda?.sections ?? [];
  const agendaItems = useMemo(
    () => sections.flatMap((section: any) => (section.items ?? []).map((item: any) => ({ section, item }))),
    [sections],
  );
  const currentItem = agendaItems.find(({ item }: any) => item.id === control?.runtime?.currentItemId);
  useEffect(() => {
    if (!snapshot?.serverTime) return;
    const parsed = Date.parse(snapshot.serverTime);
    if (Number.isFinite(parsed)) setServerOffset(parsed - Date.now());
  }, [snapshot?.serverTime]);
  const serverNow = now + serverOffset;
  const sessionTiming = useMemo(() => {
    if (!execution?.startedAt) return { wall: 0, effective: 0, suspended: 0 };
    const start = Date.parse(execution.startedAt);
    if (!Number.isFinite(start)) return { wall: 0, effective: 0, suspended: 0 };
    const end = execution.endedAt ? Date.parse(execution.endedAt) : serverNow;
    const wall = Math.max(0, Math.floor((end - start) / 1000));
    const currentSuspension = execution.suspendedAt
      ? Math.max(0, Math.floor((end - Date.parse(execution.suspendedAt)) / 1000))
      : 0;
    const suspended = Math.max(0, execution.suspendedSeconds ?? 0) + currentSuspension;
    return { wall, suspended, effective: Math.max(0, wall - suspended) };
  }, [execution, serverNow]);
  const canControl = Boolean(online && !snapshotQuery.isError && !pendingCommand && selected?.ready && control?.event?.isActionable
    && ["Aberto", "Andamento"].includes(control?.event?.status));
  const canOperateLive = canControl && !liveReadOnly;
  const stepsDone = execution ? executionSteps.filter((step, index) => index < execution.step || execution.steps[step.id as ExecutionStepId]).length : 0;
  const progress = Math.round((stepsDone / executionSteps.length) * 100);
  const pendingEvent = pendingCommand ? sessions.find((item) => item.id === pendingCommand.eventId) : null;

  const refresh = useCallback(async () => {
    await Promise.all([sessionsQuery.refetch(), snapshotQuery.refetch()]);
  }, [sessionsQuery.refetch, snapshotQuery.refetch]);

  const invalidateSessionCaches = useCallback(async (eventId: number) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["command-center-execution", eventId] }),
      queryClient.invalidateQueries({ queryKey: ["command-center-sessions"] }),
      queryClient.invalidateQueries({ queryKey: ["session-attendance-control", eventId] }),
      queryClient.invalidateQueries({ queryKey: ["session-attendance-sessions"] }),
      queryClient.invalidateQueries({ queryKey: ["session-speakers", eventId] }),
      queryClient.invalidateQueries({ queryKey: ["session-speaker-events"] }),
      queryClient.invalidateQueries({ queryKey: ["electronic-voting-sessions"] }),
    ]);
  }, [queryClient]);

  async function dispatchStoredCommand(stored: StoredCommand) {
    if (commandBusyRef.current || !online) return;
    if (pendingCommandRef.current && pendingCommandRef.current !== stored) return;
    commandBusyRef.current = true;
    setCommandBusy(true);
    pendingCommandRef.current = stored;
    setPendingCommand(stored);
    try {
      await requestJson(`/api/councilor-panel/control/events/${stored.eventId}/execution`, {
        method: "POST", body: JSON.stringify(stored.command),
      });
      pendingCommandRef.current = null;
      setPendingCommand(null);
      setPending(null);
      setReason("");
      await invalidateSessionCaches(stored.eventId);
      await refresh();
    } catch (error) {
      const status = (error as Error & { status?: number }).status;
      const definitive = typeof status === "number" && status >= 400 && status < 500;
      if (definitive) {
        pendingCommandRef.current = null;
        setPendingCommand(null);
      }
      toast({
        title: "Comando não concluído",
        description: status === 409
          ? "A sessão foi atualizada. O comando foi rejeitado e o estado oficial será recarregado."
          : definitive
            ? error instanceof Error ? error.message : "O servidor rejeitou o comando."
            : "Não foi possível confirmar o recebimento. O comando original foi preservado para uma repetição segura.",
        variant: "destructive",
      });
      await refresh();
    } finally {
      commandBusyRef.current = false;
      setCommandBusy(false);
    }
  }

  async function issue(action: CommandAction, extras: Record<string, unknown> = {}) {
    if (!selected || !snapshot || !canControl || commandBusyRef.current || pendingCommandRef.current) return;
    const command = { action, expectedRevision: snapshot.revision, commandId: crypto.randomUUID(), ...extras } as ExecutionCommand;
    await dispatchStoredCommand({ eventId: selected.id, command });
  }

  function retryStoredCommand() {
    const stored = pendingCommandRef.current;
    if (stored) void dispatchStoredCommand(stored);
  }

  function beginAction(action: CommandAction, label: string, kind?: OccurrenceKind) {
    if (commandBusyRef.current || pendingCommandRef.current) return;
    setReason("");
    setPending({ action, label, kind });
  }
  function confirmAction() {
    if (!pending) return;
    if (pendingCommandRef.current) {
      retryStoredCommand();
      return;
    }
    const needsReason = ["waive", "suspend", "resume", "finish", "occurrence"].includes(pending.action);
    if (needsReason && reason.trim().length < 5) return;
    const extras = {
      ...(needsReason ? { reason: reason.trim() } : {}),
      ...(pending.kind ? { kind: pending.kind } : {}),
    };
    void issue(pending.action, extras);
  }

  async function controlCommand(action: string, extras: Record<string, unknown> = {}) {
    if (!selected || !control?.runtime || !canOperateLive || controlBusyRef.current) return;
    controlBusyRef.current = true;
    setControlBusy(true);
    try {
      await requestJson(`/api/councilor-panel/control/events/${selected.id}/commands`, {
        method: "POST",
        body: JSON.stringify({ action, expectedRevision: control.runtime.revision, ...extras }),
      });
      await invalidateSessionCaches(selected.id);
      await refresh();
    } catch (error) {
      toast({ title: "Ação não concluída", description: error instanceof Error ? error.message : "Atualize o estado antes de repetir.", variant: "destructive" });
      await refresh();
    } finally {
      controlBusyRef.current = false;
      setControlBusy(false);
    }
  }

  if (sessionsQuery.isLoading) return <LoadingState />;
  if (sessionsQuery.isError) return (
    <section className="space-y-5">
      <PageHeading />
      <Card><CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <p role="alert" className="text-sm text-slate-700">{(sessionsQuery.error as Error).message || "Não foi possível consultar as sessões."}</p>
        <Button variant="outline" onClick={() => void sessionsQuery.refetch()}>Tentar novamente</Button>
      </CardContent></Card>
    </section>
  );

  return (
    <section className="space-y-4 pb-10">
      <PageHeading />
      {(!online || snapshotQuery.isError) && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><span>{!online ? "Sem conexão. Nenhum comando será enviado até a reconexão." : (snapshotQuery.error as Error)?.message || "Falha de comunicação com o servidor. O estado exibido pode estar desatualizado."}</span><Button size="sm" variant="outline" onClick={() => void snapshotQuery.refetch()}>Tentar novamente</Button></div>}
      {pendingCommand && <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        <span>{commandBusy ? "Enviando comando para " : "Não foi possível confirmar o comando de "}<strong>{pendingEvent ? eventLabel(pendingEvent) : "sessão selecionada"}</strong>. A requisição original está preservada; repita-a antes de selecionar outra sessão.</span>
        <Button size="sm" onClick={retryStoredCommand} disabled={!online || commandBusy}>Repetir o mesmo comando</Button>
      </div>}
      {!selected ? (
        <Card><CardContent className="p-8 text-center">
          <CalendarDays className="mx-auto h-8 w-8 text-emerald-800" />
          <h2 className="mt-3 font-semibold text-slate-900">Nenhuma sessão disponível</h2>
          <p className="mt-1 text-sm text-slate-600">As sessões legislativas aparecerão aqui quando estiverem cadastradas.</p>
        </CardContent></Card>
      ) : (
        <>
          {!selected.ready && <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"><strong>Preparação pendente.</strong> A sessão permanece consultável; comandos de execução ficam bloqueados até que a pauta esteja pronta. {selected.agendaStatus ? `Estado da pauta: ${selected.agendaStatus}.` : "Não há pauta preparada."}</div>}
          {selected && control?.event?.isActionable === false && <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">Sessão somente para consulta. Os registros permanecem disponíveis, sem ações ao vivo.</div>}
          <SessionHeader
            selected={selected}
            sessions={sessions}
            onSelect={(id) => { if (!pendingCommandRef.current && !commandBusyRef.current && !pending) setSelectedId(id); }}
            onRefresh={() => void refresh()}
            refreshing={snapshotQuery.isFetching || sessionsQuery.isFetching}
            status={execution?.status}
            lastStep={execution?.step === executionSteps.length - 1}
            currentStage={execution ? executionSteps[execution.step]?.label ?? "Sessão" : ""}
            nextStage={execution && execution.step < executionSteps.length - 1 ? executionSteps[execution.step + 1]?.label ?? "próxima etapa" : ""}
            timing={sessionTiming}
            clock={new Date(serverNow).toLocaleTimeString("pt-BR")}
            presence={control?.attendanceSummary?.confirmedPresent}
            total={control?.attendanceSummary?.totalCouncilors}
            quorum={snapshot?.quorum}
            online={online}
              canControl={canControl && (execution?.status === "suspended" || (snapshot?.blockers.length ?? 0) === 0)}
            actionBusy={commandBusy}
            locked={Boolean(pendingCommand || pending)}
            onPrimary={() => {
              if (commandBusyRef.current || pendingCommandRef.current) return;
              if (!execution) return;
              if (execution.status === "prepared") void issue("start");
              else if (execution.status === "running" && execution.step < executionSteps.length - 1) void issue("advance");
              else if (execution.status === "running" && execution.step === executionSteps.length - 1) beginAction("finish", "Encerrar sessão");
              else if (execution.status === "suspended") beginAction("resume", "Retomar sessão");
            }}
            onDisplay={() => window.open(`/gestao-sessoes/painel-publico?eventId=${selected.id}`, "_blank", "noopener,noreferrer")}
          />
          {snapshotQuery.isLoading && !snapshot ? <LoadingState compact /> : snapshot && execution ? (
            <div className="grid gap-4 xl:grid-cols-[minmax(225px,0.72fr)_minmax(0,1.9fr)_minmax(245px,0.78fr)]">
              <aside className="space-y-3">
                <ExecutionTimeline
                  execution={execution}
                  blockers={snapshot.blockers}
                  onWaive={() => beginAction("waive", "Dispensar etapa")}
                  canControl={canOperateLive}
                  busy={Boolean(pending) || commandBusy}
                />
                <Card className="hidden xl:block">
                  <CardHeader className="pb-2"><CardTitle className="text-sm">Histórico da condução</CardTitle></CardHeader>
                  <CardContent><Button variant="outline" className="w-full justify-start" onClick={() => setShowHistory(true)}><History className="mr-2 h-4 w-4" />Consultar histórico completo</Button></CardContent>
                </Card>
              </aside>

              <main className="min-w-0 space-y-4">
                <CurrentStep
                  execution={execution}
                  blockers={snapshot.blockers}
                  currentItem={currentItem}
                  control={control}
                  progress={progress}
                  onSuspend={() => beginAction("suspend", "Suspender sessão")}
                  onOccurrence={() => beginAction("occurrence", "Registrar ocorrência", "occurrence")}
                  canControl={canOperateLive}
                  busy={Boolean(pending) || commandBusy}
                />
                <div className="flex flex-wrap items-center gap-2 xl:hidden">
                  <Button variant="outline" size="sm" onClick={() => setPanelsOpen((value) => !value)} aria-expanded={panelsOpen}>
                    <ChevronDown className={`mr-2 h-4 w-4 transition-transform ${panelsOpen ? "rotate-180" : ""}`} />Controles da sessão
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setShowHistory(true)}><History className="mr-2 h-4 w-4" />Histórico</Button>
                </div>
                <div className={`${panelsOpen ? "block" : "hidden"} space-y-4 xl:block`}>
                  <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2" role="tablist" aria-label="Controles permanentes da sessão">
                    {[
                      ["presence", "Presença"], ["speakers", "Oradores"], ["agenda", "Pauta"],
                      ["voting", "Votação"], ["occurrence", "Ocorrência"], ["reports", "Relatórios"],
                    ].map(([id, label]) => (
                      <button key={id} type="button" role="tab" aria-selected={activePanel === id} onClick={() => setActivePanel(id)}
                        className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${activePanel === id ? "bg-emerald-800 text-white" : "text-slate-700 hover:bg-emerald-50 hover:text-emerald-900"}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                  {activePanel === "presence" && <SessionAttendanceManager embeddedEventId={selected.id} readOnly={liveReadOnly} />}
                  {activePanel === "speakers" && <SessionSpeakerManager embeddedEventId={selected.id} readOnly={liveReadOnly} />}
                  {activePanel === "agenda" && <><AgendaPanel control={control} canControl={canOperateLive && !controlBusy} busy={controlBusy} onSelect={(id, reason) => void controlCommand("select_item", { itemId: id, ...(reason ? { reason } : {}) })} /><CurrentItemMaterials eventId={selected.id} currentItemId={control?.runtime?.currentItemId ?? null} /></>}
                  {activePanel === "voting" && <ElectronicVotingManager embeddedEventId={selected.id} readOnly={liveReadOnly} />}
                  {activePanel === "occurrence" && <OccurrencePanel onRecord={() => beginAction("occurrence", "Registrar ocorrência", "occurrence")} disabled={!canOperateLive} />}
                  {activePanel === "reports" && (
                    <Card>
                      <CardHeader><CardTitle className="text-base">Atas e relatórios desta sessão</CardTitle><CardDescription>A finalização oficial do relatório ocorre depois do encerramento dos trabalhos e usa somente os dados registrados.</CardDescription></CardHeader>
                      <CardContent>
                        {execution.status === "finished" ? <>
                          <Button variant="outline" onClick={() => setShowReports((value) => !value)} aria-expanded={showReports}>
                            <FileText className="mr-2 h-4 w-4" />{showReports ? "Ocultar relatórios" : "Consultar registros e versões"}
                          </Button>
                          {showReports && <div className="mt-4"><SessionReports embeddedEventId={selected.id} /></div>}
                        </> : <>
                          <p className="rounded-md border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-700">
                            {execution.step === 6
                              ? "Revise os registros preliminares já disponíveis nas abas Presença, Pauta, Votação e Histórico. O avanço para Encerramento continua disponível na ação principal; nenhum documento final é gerado nesta etapa."
                              : "A ata e os relatórios institucionais só podem ser finalizados após o encerramento oficial. Use a ação principal para confirmar o encerramento; nenhum documento foi gerado ainda."}
                          </p>
                          {execution.step === 6 && <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" onClick={() => setActivePanel("presence")}>Rever presença</Button>
                            <Button size="sm" variant="outline" onClick={() => setActivePanel("agenda")}>Rever pauta e arquivos</Button>
                            <Button size="sm" variant="outline" onClick={() => setActivePanel("voting")}>Rever votação</Button>
                            <Button size="sm" variant="outline" onClick={() => setShowHistory(true)}><History className="mr-2 h-4 w-4" />Rever histórico</Button>
                          </div>}
                        </>}
                      </CardContent>
                    </Card>
                  )}
                </div>
              </main>

              <aside className="space-y-3">
                <StatusRail snapshot={snapshot} control={control} sessions={sessions} selected={selected} timing={sessionTiming} />
                <Card className="xl:hidden">
                  <CardContent className="grid grid-cols-2 gap-2 p-3">
                    <Button variant="outline" size="sm" onClick={() => setShowHistory(true)}><History className="mr-2 h-4 w-4" />Histórico</Button>
                    <Button variant="outline" size="sm" onClick={() => { setActivePanel("reports"); setPanelsOpen(true); }}><FileText className="mr-2 h-4 w-4" />Relatórios</Button>
                  </CardContent>
                </Card>
              </aside>
            </div>
          ) : null}
        </>
      )}
      <Dialog open={Boolean(pending)} onOpenChange={(open) => { if (!open) setPending(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pending?.label}</DialogTitle>
            <DialogDescription>
              {pending?.action === "waive" ? "A etapa será marcada como dispensada e o motivo ficará no registro oficial." :
                pending?.action === "occurrence" ? "A ocorrência será registrada no histórico cronológico da sessão." :
                  "Confirme a alteração do estado oficial da sessão. A ação será registrada no histórico."}
            </DialogDescription>
          </DialogHeader>
          {pending && ["waive", "suspend", "resume", "finish", "occurrence"].includes(pending.action) && (
            <div className="space-y-2">
              <Label htmlFor="command-reason">Justificativa (mínimo de 5 caracteres)</Label>
              <Textarea id="command-reason" value={reason} onChange={(event) => setReason(event.target.value)} disabled={Boolean(pendingCommand)} maxLength={2000} rows={4} placeholder="Registre a justificativa para a ata." />
            </div>
          )}
          {pending?.action === "occurrence" && (
            <div className="space-y-2">
              <Label htmlFor="occurrence-kind">Natureza do registro</Label>
              <Select value={pending.kind ?? "occurrence"} disabled={Boolean(pendingCommand)} onValueChange={(kind) => setPending({ ...pending, kind: kind as OccurrenceKind })}>
                <SelectTrigger id="occurrence-kind"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="occurrence">Ocorrência</SelectItem><SelectItem value="urgency">Urgência</SelectItem>
                  <SelectItem value="order_inversion">Inversão de pauta</SelectItem><SelectItem value="withdrawal">Retirada (registro)</SelectItem>
                  <SelectItem value="postponement">Adiamento (registro)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs leading-5 text-slate-500">Urgência, retirada e adiamento são registrados nesta ocorrência. Para alterar o rito da matéria, use os controles oficiais de votação.</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPending(null)}>Cancelar</Button>
            <Button disabled={!online || commandBusy || Boolean(pending && !pendingCommand && ["waive", "suspend", "resume", "finish", "occurrence"].includes(pending.action) && reason.trim().length < 5)} onClick={confirmAction}>
              {commandBusy ? "Registrando…" : pendingCommand ? "Repetir comando original" : "Confirmar registro"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <HistoryDialog open={showHistory} onOpenChange={setShowHistory} entries={snapshot?.history ?? []} />
    </section>
  );
}

function PageHeading() {
  return <header className="space-y-1">
    <p className="flex items-center gap-2 text-sm font-medium text-emerald-800"><ShieldCheck className="h-4 w-4" />Gestão de Sessões</p>
    <h1 className="text-2xl font-bold tracking-tight text-slate-950">Central de Comando</h1>
    <p className="text-sm leading-6 text-slate-600">Condução, registros e indicadores oficiais da sessão legislativa.</p>
  </header>;
}

function LoadingState({ compact = false }: { compact?: boolean }) {
  return <div className={`space-y-4 ${compact ? "min-h-36" : ""}`} aria-label="Carregando Central de Comando">
    {!compact && <div className="h-7 w-56 animate-pulse rounded bg-emerald-100" />}
    <div className="h-24 animate-pulse rounded-lg bg-slate-100" />
    <div className="grid gap-4 md:grid-cols-3"><div className="h-64 animate-pulse rounded-lg bg-slate-100" /><div className="h-64 animate-pulse rounded-lg bg-slate-100 md:col-span-2" /></div>
  </div>;
}

function SessionHeader(props: {
  selected: CommandSessionSummary; sessions: CommandSessionSummary[]; onSelect: (id: number) => void;
  onRefresh: () => void; refreshing: boolean; status?: string; lastStep: boolean;
  currentStage: string; nextStage: string;
  timing: { wall: number; effective: number; suspended: number }; clock: string;
  presence?: number; total?: number; quorum?: ExecutionSnapshot["quorum"]; online: boolean; canControl: boolean;
  onPrimary: () => void; onDisplay: () => void; actionBusy: boolean; locked: boolean;
}) {
  const { selected, sessions, onSelect, onRefresh, refreshing, status, lastStep, currentStage, nextStage, timing, clock, presence, total, quorum, online, canControl, onPrimary, onDisplay, actionBusy, locked } = props;
  const primary = status === "prepared" ? `Iniciar: ${currentStage}` : status === "suspended" ? `Retomar: ${currentStage}` : status === "running" ? lastStep ? "Encerrar trabalhos" : `Avançar para: ${nextStage}` : "Sessão encerrada";
  return <Card className="sticky top-0 z-20 overflow-visible border-emerald-200 shadow-sm">
    <CardContent className="flex flex-col gap-3 border-l-4 border-l-emerald-800 p-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Sessão selecionada</p>
          <Badge variant="outline" className={status === "running" ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-slate-300 bg-slate-50 text-slate-700"}>{status ? ({ prepared: "Preparada", running: "Em andamento", suspended: "Suspensa", finished: "Encerrada" } as Record<string, string>)[status] : "Consultando"}</Badge>
          <span className={`inline-flex items-center gap-1 text-xs ${online ? "text-emerald-800" : "text-amber-800"}`}>{online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}{online ? "Conectado" : "Sem conexão"}</span>
        </div>
        <h2 className="mt-1 truncate text-lg font-bold text-slate-950">{eventLabel(selected)}</h2>
        <p className="text-xs text-slate-600">{dateLabel(selected.eventDate)} · {selected.eventTime.slice(0, 5)} · {selected.location || "Local não informado"}</p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex lg:items-center">
        <div className="rounded-md bg-slate-50 px-3 py-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Hora oficial</p><p className="font-mono text-sm font-semibold tabular-nums text-slate-900">{clock}</p></div>
        <div className="rounded-md bg-slate-50 px-3 py-2" title={`Total ${durationLabel(timing.wall)} · suspensa ${durationLabel(timing.suspended)}`}><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Tempo efetivo</p><p className="font-mono text-sm font-semibold tabular-nums text-slate-900">{durationLabel(timing.effective)}</p><p className="text-[10px] text-slate-500">Total {durationLabel(timing.wall)} · pausa {durationLabel(timing.suspended)}</p></div>
        <div className="rounded-md bg-slate-50 px-3 py-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Presença</p><p className="text-sm font-semibold text-slate-900">{presence ?? "—"}{total !== undefined ? ` / ${total}` : ""}</p></div>
        <div className="rounded-md bg-slate-50 px-3 py-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Quórum mínimo</p><p className="text-sm font-semibold text-slate-900">{quorum?.minimum ?? "Não definido"}</p></div>
        <Select value={String(selected.id)} onValueChange={(value) => onSelect(Number(value))}>
          <SelectTrigger className="min-w-48" disabled={locked}><SelectValue aria-label="Selecionar sessão" /></SelectTrigger>
          <SelectContent>{sessions.map((session) => <SelectItem key={session.id} value={String(session.id)}>{eventLabel(session)} · {session.ready ? "Pauta pronta" : "Preparação pendente"}</SelectItem>)}</SelectContent>
        </Select>
        <Button variant="outline" size="icon" onClick={onRefresh} disabled={refreshing} aria-label="Atualizar estado"><RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /></Button>
        <Button onClick={onPrimary} disabled={!canControl || actionBusy || locked || status === "finished" || status === "running" && selected.agendaStatus !== "execucao"} className="col-span-2 sm:col-span-1">
          {status === "prepared" ? <Play className="mr-2 h-4 w-4" /> : status === "suspended" ? <Play className="mr-2 h-4 w-4" /> : <ArrowRight className="mr-2 h-4 w-4" />}{actionBusy ? "Registrando…" : primary}
        </Button>
        <Button variant="outline" onClick={onDisplay} title="Abrir painel público em nova aba"><ExternalLink className="mr-2 h-4 w-4" />Painel público</Button>
      </div>
    </CardContent>
  </Card>;
}

function ExecutionTimeline({ execution, blockers, onWaive, canControl, busy }: {
  execution: ExecutionSnapshot["execution"]; blockers: string[]; onWaive: () => void; canControl: boolean; busy: boolean;
}) {
  return <Card>
    <CardHeader className="pb-3"><div className="flex items-center justify-between"><div><CardTitle className="text-base">Rito da sessão</CardTitle><CardDescription>Etapas e marcos oficiais</CardDescription></div><span className="font-mono text-xs text-slate-500">{execution.step + 1}/{executionSteps.length}</span></div></CardHeader>
    <CardContent className="space-y-1 px-3 pb-4">
      {executionSteps.map((step, index) => {
        const record = execution.steps[step.id];
        const state = record?.status === "waived" ? "waived" : record?.status === "completed" ? "completed" : execution.status === "finished" && index <= execution.step ? "completed" : index === execution.step ? "current" : index < execution.step ? "completed" : "pending";
        const isBlocked = state === "current" && blockers.length > 0;
        return <div key={step.id} className={`relative rounded-md px-2.5 py-2 ${state === "current" ? "bg-emerald-50 ring-1 ring-emerald-200" : ""}`}>
          {index < executionSteps.length - 1 && <span className="absolute left-[17px] top-8 h-[calc(100%-8px)] w-px bg-slate-200" />}
          <div className="relative flex items-start gap-2.5">
            <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${state === "completed" ? "bg-emerald-800 text-white" : state === "waived" ? "border border-amber-500 bg-amber-50 text-amber-800" : state === "current" ? "border-2 border-emerald-800 bg-white text-emerald-800" : "border border-slate-300 bg-white text-slate-400"}`}>
              {state === "completed" ? <Check className="h-3 w-3" /> : state === "waived" ? <span className="text-[9px] font-bold">D</span> : state === "current" ? <span className="h-1.5 w-1.5 rounded-full bg-emerald-800" /> : <Circle className="h-2 w-2" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className={`text-xs font-semibold leading-5 ${state === "current" ? "text-emerald-950" : "text-slate-800"}`}>{step.label}</p>
              <p className="mt-0.5 text-[10px] text-slate-500">{record ? `${record.status === "waived" ? "Dispensada" : "Concluída"} · ${timeLabel(record.at)}` : state === "current" ? isBlocked ? "Bloqueada" : "Em andamento" : "Pendente"}</p>
              {record?.reason && <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-slate-500">{record.reason}</p>}
          {state === "current" && !isBlocked && <div className="mt-2 flex flex-wrap gap-1.5">
                <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px] text-amber-900" disabled={!canControl || busy || execution.status === "suspended"} onClick={onWaive}>Dispensar etapa</Button>
              </div>}
            </div>
          </div>
        </div>;
      })}
    </CardContent>
  </Card>;
}

function CurrentStep(props: {
  execution: ExecutionSnapshot["execution"]; blockers: string[]; currentItem: any; control: any; progress: number;
  onSuspend: () => void;
  onOccurrence: () => void; canControl: boolean; busy: boolean;
}) {
  const { execution, blockers, currentItem, control, progress, onSuspend, onOccurrence, canControl, busy } = props;
  const current = executionSteps[execution.step];
  const isFinished = execution.status === "finished";
  const suspended = execution.status === "suspended";
  return <Card className="overflow-hidden">
    <CardHeader className="border-b border-slate-100 bg-[#f5f8f6]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Etapa atual · {execution.step + 1} de {executionSteps.length}</p><CardTitle className="mt-1 text-xl">{current?.label ?? "Sessão encerrada"}</CardTitle><CardDescription className="mt-1">{execution.startedAt ? `Iniciada às ${timeLabel(execution.startedAt)}` : "Aguardando início formal dos trabalhos"}</CardDescription></div>
        <Badge variant="outline" className={isFinished ? "border-slate-300 bg-slate-100 text-slate-700" : suspended ? "border-amber-300 bg-amber-50 text-amber-900" : "border-emerald-300 bg-white text-emerald-900"}>{isFinished ? "Encerrada" : suspended ? "Suspensa" : execution.status === "prepared" ? "Preparada" : "Em andamento"}</Badge>
      </div>
      <div className="mt-4">
        <div className="mb-1 flex justify-between text-xs text-slate-600"><span>Progresso do rito</span><span>{progress}%</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-emerald-800 transition-[width] duration-300" style={{ width: `${progress}%` }} /></div>
      </div>
    </CardHeader>
    <CardContent className="space-y-5 p-5">
      {blockers.length > 0 && <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-amber-950"><AlertTriangle className="h-4 w-4" />Pendências para esta etapa</p>
        <ul className="mt-1 list-inside list-disc text-sm text-amber-900">{blockers.map((blocker, index) => <li key={`${blocker}-${index}`}>{blocker}</li>)}</ul>
      </div>}
      <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-center">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Matéria em apreciação</p>
          <p className="mt-1 text-base font-semibold text-slate-900">{currentItem ? itemLabel(currentItem.item) : "Nenhuma matéria selecionada"}</p>
          <p className="mt-1 text-sm text-slate-600">{currentItem ? currentItem.section.title : control?.agenda?.status === "execucao" ? "Selecione um item na aba Pauta." : "Pauta ainda não está em execução."}</p>
        </div>
        <div className="rounded-md border border-slate-200 px-4 py-2 text-right"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Revisão oficial</p><p className="font-mono text-sm text-slate-900">{control?.runtime?.revision ?? "—"}</p></div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
        {execution.status === "running" && <Button variant="outline" disabled={!canControl || busy} onClick={onSuspend}><Pause className="mr-2 h-4 w-4" />Suspender</Button>}
        {!isFinished && <Button variant="outline" disabled={!canControl} onClick={onOccurrence}><FileClock className="mr-2 h-4 w-4" />Registrar ocorrência</Button>}
        {!isFinished && !suspended && <p className="text-xs text-slate-500">Use a ação principal no cabeçalho para avançar o rito.</p>}
        {isFinished && <p className="text-sm text-slate-600">Encerrada às {timeLabel(execution.endedAt)}. Os registros permanecem disponíveis para consulta.</p>}
      </div>
    </CardContent>
  </Card>;
}

function StatusRail({ snapshot, control, sessions, selected, timing }: { snapshot: ExecutionSnapshot; control: any; sessions: CommandSessionSummary[]; selected: CommandSessionSummary; timing: { wall: number; effective: number; suspended: number } }) {
  const queue = control?.speakers ?? [];
  const activeSpeaker = queue.find((speaker: any) => speaker.status === "speaking");
  return <>
    <Card>
      <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-sm"><ShieldCheck className="h-4 w-4 text-emerald-800" />Indicadores da sessão</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <Indicator icon={<Users className="h-4 w-4" />} label="Presenças confirmadas" value={`${control?.attendanceSummary?.confirmedPresent ?? "—"} / ${control?.attendanceSummary?.totalCouncilors ?? "—"}`} detail={snapshot.quorum ? `Mínimo ${snapshot.quorum.minimum} · ${snapshot.quorum.rule}` : "Quórum não definido"} />
        <Indicator icon={<Mic className="h-4 w-4" />} label="Oradores" value={activeSpeaker?.name ?? "Nenhum em fala"} detail={`${queue.filter((speaker: any) => speaker.status === "requested").length} aguardando inscrição`} />
        <Indicator icon={<Clock3 className="h-4 w-4" />} label="Duração da sessão" value={durationLabel(timing.effective)} detail={`Total ${durationLabel(timing.wall)} · suspensa ${durationLabel(timing.suspended)}`} />
        <Indicator icon={<CalendarDays className="h-4 w-4" />} label="Pauta" value={selected.agendaStatus || "Não preparada"} detail={`${selected.itemCount} ${selected.itemCount === 1 ? "item" : "itens"} cadastrados`} />
      </CardContent>
    </Card>
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">Mesa de operação</CardTitle><CardDescription>Comandos permanecem vinculados à sessão selecionada.</CardDescription></CardHeader>
      <CardContent className="space-y-2">
        <div className="flex items-center justify-between text-sm"><span className="text-slate-600">Pessoas conectadas</span><span className="font-medium text-slate-900">{control?.speakers?.length !== undefined ? "Atualizado" : "—"}</span></div>
        <div className="flex items-center justify-between text-sm"><span className="text-slate-600">Revisão do estado</span><span className="font-mono text-slate-900">{snapshot.revision}</span></div>
        <p className="border-t border-slate-100 pt-2 text-xs leading-5 text-slate-500">Horário oficial da consulta: {new Date(snapshot.serverTime).toLocaleTimeString("pt-BR")}</p>
      </CardContent>
    </Card>
    <Card className="hidden xl:block">
      <CardContent className="p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Sessões disponíveis</p><p className="mt-1 text-2xl font-semibold text-slate-900">{sessions.length}</p><p className="mt-1 text-xs text-slate-600">{sessions.filter((session) => session.ready).length} com pauta pronta</p></CardContent>
    </Card>
  </>;
}

function Indicator({ icon, label, value, detail }: { icon: ReactNode; label: string; value: string; detail: string }) {
  return <div className="flex gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
    <span className="mt-0.5 text-emerald-800">{icon}</span><div className="min-w-0"><p className="text-xs text-slate-500">{label}</p><p className="truncate text-sm font-semibold text-slate-900">{value}</p><p className="line-clamp-2 text-[11px] leading-4 text-slate-500">{detail}</p></div>
  </div>;
}

function AgendaPanel({ control, canControl, busy, onSelect }: { control: any; canControl: boolean; busy: boolean; onSelect: (id: string | null, reason?: string) => void }) {
  const [inversion, setInversion] = useState<{ id: string; title: string } | null>(null);
  const [inversionReason, setInversionReason] = useState("");
  const items = (control?.agenda?.sections ?? []).flatMap((section: any) => (section.items ?? []).map((item: any) => ({ section, item })));
  const currentId = control?.runtime?.currentItemId ?? null;
  function selectItem(value: string) {
    const id = value === "none" ? null : value;
    if (!id || id === currentId) {
      onSelect(id);
      return;
    }
    const currentIndex = items.findIndex(({ item }: any) => item.id === currentId);
    const nextIndex = items.findIndex(({ item }: any) => item.id === id);
    const isSequential = currentId ? nextIndex === currentIndex + 1 : nextIndex === 0;
    if (isSequential) {
      onSelect(id);
      return;
    }
    const selectedItem = items[nextIndex]?.item;
    setInversion({ id, title: itemLabel(selectedItem) });
    setInversionReason("");
  }
  return <Card>
    <CardHeader><CardTitle className="text-base">Pauta e matéria em apreciação</CardTitle><CardDescription>Seleção sincronizada com a sessão atualmente comandada.</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      <div className="space-y-2"><Label htmlFor="command-agenda-item">Matéria selecionada</Label><Select value={currentId ?? "none"} onValueChange={selectItem} disabled={!canControl || busy || control?.agenda?.status !== "execucao"}><SelectTrigger id="command-agenda-item"><SelectValue placeholder="Selecione matéria" /></SelectTrigger><SelectContent><SelectItem value="none">Nenhuma matéria selecionada</SelectItem>{items.map(({ section, item }: any) => <SelectItem key={item.id} value={item.id}>{section.title}: {itemLabel(item)}</SelectItem>)}</SelectContent></Select></div>
      {items.length ? <ol className="divide-y divide-slate-100 rounded-md border border-slate-200">{items.map(({ section, item }: any, index: number) => <li key={item.id} className={`p-3 ${control?.runtime?.currentItemId === item.id ? "bg-emerald-50" : ""}`}><div className="flex gap-3"><span className="font-mono text-xs text-slate-400">{String(index + 1).padStart(2, "0")}</span><div><p className="text-sm font-medium text-slate-900">{itemLabel(item)}</p><p className="text-xs text-slate-500">{section.title}</p></div></div></li>)}</ol> : <p className="rounded-md border border-dashed border-slate-300 p-5 text-center text-sm text-slate-600">Nenhum item de pauta disponível.</p>}
      <p className="text-xs leading-5 text-slate-500">A seleção sequencial segue a ordem da pauta. Uma seleção fora de sequência exige justificativa e fica registrada como inversão de ordem.</p>
    </CardContent>
    <Dialog open={Boolean(inversion)} onOpenChange={(open) => { if (!open) { setInversion(null); setInversionReason(""); } }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Confirmar inversão de ordem</DialogTitle><DialogDescription>O item selecionado não é o próximo na sequência. Informe a justificativa que será vinculada ao comando.</DialogDescription></DialogHeader>
        <div className="space-y-2"><p className="text-sm font-medium text-slate-800">{inversion?.title}</p><Label htmlFor="inversion-reason">Justificativa (mínimo de 5 caracteres)</Label><Textarea id="inversion-reason" value={inversionReason} onChange={(event) => setInversionReason(event.target.value)} maxLength={2000} rows={3} /></div>
        <DialogFooter><Button variant="outline" onClick={() => setInversion(null)}>Cancelar</Button><Button disabled={!canControl || busy || inversionReason.trim().length < 5} onClick={() => { if (!inversion) return; onSelect(inversion.id, inversionReason.trim()); setInversion(null); }}>Registrar inversão</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </Card>;
}

function OccurrencePanel({ onRecord, disabled }: { onRecord: () => void; disabled: boolean }) {
  return <Card><CardHeader><CardTitle className="text-base">Registro de ocorrência</CardTitle><CardDescription>Eventos extraordinários ficam no histórico oficial, sem alterar o fluxo da pauta.</CardDescription></CardHeader><CardContent className="space-y-3"><p className="text-sm leading-6 text-slate-700">Registre ocorrências, urgências, inversões, retiradas ou adiamentos com natureza e justificativa. Alterações operacionais de votação devem ser feitas nos controles da votação.</p><Button onClick={onRecord} disabled={disabled}><FileClock className="mr-2 h-4 w-4" />Nova ocorrência</Button></CardContent></Card>;
}

function CurrentItemMaterials({ eventId, currentItemId }: { eventId: number; currentItemId: string | null }) {
  const query = useQuery<ElectronicVotingSnapshot>({
    queryKey: ["command-center-current-item-materials", eventId, currentItemId],
    queryFn: () => requestJson(`/api/session-voting/events/${eventId}`),
    enabled: Boolean(currentItemId),
    refetchInterval: 10000,
    refetchOnWindowFocus: true,
  });
  const matchesSelectedItem = query.data?.currentItemId === currentItemId;
  const item = matchesSelectedItem ? query.data?.currentItem as any : null;
  const documents = useMemo(() => {
    const candidates = [
      ...(Array.isArray(item?.documentVersions) ? item.documentVersions : []),
      ...(item?.document ? [item.document] : []),
      ...(Array.isArray(item?.activity?.documents) ? item.activity.documents : []),
      ...(item?.activity && (item.activity.viewUrl || item.activity.downloadUrl) ? [item.activity] : []),
    ];
    const found = new Map<string, any>();
    candidates.forEach((document: any, index) => {
      if (!document) return;
      const key = String(document.id ?? document.viewUrl ?? document.downloadUrl ?? `${document.documentType ?? "arquivo"}-${index}`);
      if (!found.has(key)) found.set(key, document);
    });
    return Array.from(found.values());
  }, [item]);
  if (!currentItemId) return <Card><CardContent className="p-4 text-sm text-slate-600">Selecione uma matéria para consultar seus documentos vinculados.</CardContent></Card>;
  return <Card>
    <CardHeader className="pb-3"><CardTitle className="text-base">Documentos da matéria atual</CardTitle><CardDescription>Arquivos vinculados à matéria selecionada para leitura ou apreciação.</CardDescription></CardHeader>
    <CardContent className="space-y-3">
      {query.isLoading && <div className="h-14 animate-pulse rounded-md bg-slate-100" />}
      {query.isError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><span>{(query.error as Error).message || "Não foi possível consultar os documentos."}</span><Button variant="outline" size="sm" onClick={() => void query.refetch()}>Tentar novamente</Button></div>}
      {!query.isError && query.data && !matchesSelectedItem && <div role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">A matéria atual mudou. Atualizando os documentos vinculados ao item selecionado…</div>}
      {item && <div className="rounded-md bg-slate-50 p-3"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Item atual</p><p className="mt-1 font-medium text-slate-900">{item.title?.trim() || item.ementa?.trim() || "Matéria sem título"}</p></div>}
      {documents.length ? documents.map((document: any, index: number) => <div key={String(document.id ?? document.viewUrl ?? document.downloadUrl ?? index)} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 p-3">
        <div><p className="text-sm font-semibold text-slate-900">{document.documentType || document.activityType || "Documento"}{document.documentNumber ? ` nº ${document.documentNumber}` : ""}</p><p className="text-xs text-slate-500">{document.fileName || document.title || "Arquivo vinculado à matéria"}</p></div>
        <div className="flex flex-wrap gap-2">
          {document.viewUrl && <Button size="sm" variant="outline" asChild><a href={document.viewUrl} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Visualizar</a></Button>}
          {document.downloadUrl && <Button size="sm" variant="outline" asChild><a href={document.downloadUrl}><Download className="mr-2 h-4 w-4" />Baixar</a></Button>}
        </div>
      </div>) : !query.isLoading && !query.isError ? <p className="rounded-md border border-dashed border-slate-300 p-4 text-sm text-slate-600">Nenhum arquivo com endereço de visualização ou download está vinculado a esta matéria.</p> : null}
    </CardContent>
  </Card>;
}

function HistoryDialog({ open, onOpenChange, entries }: { open: boolean; onOpenChange: (open: boolean) => void; entries: ExecutionSnapshot["history"] }) {
  const ordered = [...entries].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>Histórico da condução</DialogTitle><DialogDescription>Registros cronológicos da sessão selecionada.</DialogDescription></DialogHeader>
    {ordered.length ? <ol className="space-y-2">{ordered.map((entry) => <li key={entry.id} className="border-l-2 border-emerald-300 py-2 pl-3"><div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-semibold text-slate-900">{entry.action.replaceAll("_", " ")}</p><time className="text-xs text-slate-500">{new Date(entry.createdAt).toLocaleString("pt-BR")}</time></div><p className="mt-1 text-xs text-slate-600">Responsável: {entry.actor}</p>{Object.entries(entry.details ?? {}).filter(([key]) => !/private|fingerprint|vote.?id/i.test(key)).map(([key, value]) => typeof value === "string" || typeof value === "number" ? <p key={key} className="mt-1 break-words text-xs text-slate-600">{key.replaceAll("_", " ")}: {String(value)}</p> : null)}</li>)}</ol> : <p className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">Nenhum registro de histórico disponível.</p>}
  </DialogContent></Dialog>;
}
