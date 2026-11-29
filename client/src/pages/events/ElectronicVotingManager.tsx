import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, FileText, LockKeyhole, RefreshCw, Settings2, ShieldCheck, WifiOff } from "lucide-react";
import type { SessionAgendaSection } from "@shared/sessionAgendas";
import type { ElectronicVotingSnapshot, RoundPolicy, BallotChoice } from "@shared/sessionElectronicVoting";
import { votingPhaseLabels } from "@shared/sessionVoting";
import type { VotingCommand } from "@shared/sessionVoting";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isSessionTurnType, sessionTurnTypes } from "@shared/sessionTurns";
import { isSessionVotingRuleType, secretSessionVotingRule, sessionVotingRuleTypes } from "@shared/sessionVotingRules";
import SessionVotingControls from "./SessionVotingControls";
import SessionVotingRoundHistory from "./SessionVotingRoundHistory";

type Item = SessionAgendaSection["items"][number] & {
  sectionTitle: string;
  activity?: { documents?: Array<{ id: number; documentType: string; documentNumber: number; viewUrl?: string | null; downloadUrl?: string | null; hasFile?: boolean }> } | null;
  document?: { id: number; documentType: string; documentNumber: number; viewUrl?: string | null; downloadUrl?: string | null; hasFile?: boolean } | null;
  documentVersions?: Array<{ id: number; documentType: string; documentNumber: number; viewUrl?: string | null; downloadUrl?: string | null; hasFile?: boolean }>;
};
type ControlSession = {
  event: { id: number; eventNumber: number; eventDate: string; eventTime: string; category: string; status: string; location: string; isActionable: boolean };
  agenda: { status: string; revision: number; sections: Array<Omit<SessionAgendaSection, "items"> & { items: Item[] }> };
  runtime: { revision: number; currentItemId: string | null; activeVotingRound: { sequence: number; itemId: string } | null; execution?: { status: string } | null };
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "include",
    headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.message || `Falha na solicitação (${response.status}).`);
  return data as T;
}

const blankPolicy = (): RoundPolicy => ({
  mode: "nominal", turn: "", versionDocumentId: null, rule: "", basis: "",
  abstentionAllowed: false, abstentionBasis: "", correctionAllowed: false, correctionBasis: "",
});

function flattenItems(session: ControlSession | null) {
  return session?.agenda.sections.flatMap((section) => section.items.map((item) => ({ ...item, sectionTitle: section.title }))) ?? [];
}
function displayItemTitle(item: Item | null | undefined) {
  return item?.title?.trim() || item?.ementa?.trim() || "Matéria sem título";
}
function printable(value: unknown) {
  if (!value || typeof value !== "object") return "";
  return Object.entries(value as Record<string, unknown>)
    .filter(([key, content]) => !/choice|vote.?id|private|fingerprint/i.test(key) && ["string", "number", "boolean"].includes(typeof content))
    .map(([key, content]) => `${key.replace(/([A-Z])/g, " $1")}: ${String(content)}`).join(" · ");
}

export default function ElectronicVotingManager({ embeddedEventId, readOnly = false }: { embeddedEventId?: number; readOnly?: boolean } = {}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [snapshot, setSnapshot] = useState<ElectronicVotingSnapshot | null>(null);
  const [snapshotError, setSnapshotError] = useState("");
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [policy, setPolicy] = useState<RoundPolicy>(blankPolicy);
  const [operatorId, setOperatorId] = useState("");
  const [reason, setReason] = useState("");
  const [basis, setBasis] = useState("");
  const [manualUserId, setManualUserId] = useState("");
  const [manualChoice, setManualChoice] = useState<BallotChoice>("A_FAVOR");
  const [manualReason, setManualReason] = useState("");
  const [manualConfirm, setManualConfirm] = useState(false);
  const [disclosureReason, setDisclosureReason] = useState("");
  const [roundReason, setRoundReason] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [orderChange, setOrderChange] = useState<{ itemId: string; title: string } | null>(null);
  const [orderChangeReason, setOrderChangeReason] = useState("");
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);

  const sessionsQuery = useQuery<ControlSession[]>({
    queryKey: ["electronic-voting-sessions"],
    queryFn: () => requestJson<ControlSession[]>("/api/session-voting/sessions"),
    refetchInterval: online ? 5000 : false,
    refetchOnWindowFocus: true,
  });
  const sessions = sessionsQuery.data ?? [];
  const selected = embeddedEventId
    ? sessions.find((entry) => entry.event.id === embeddedEventId) ?? null
    : sessions.find((entry) => entry.event.id === selectedEventId)
      ?? sessions.find((entry) => entry.agenda.status === "execucao") ?? sessions[0] ?? null;
  const items = useMemo(() => flattenItems(selected), [selected]);
  const runtimeItem = items.find((item) => item.id === selected?.runtime.currentItemId) ?? null;
  const activeRound = selected?.runtime.activeVotingRound ?? null;
  const executionReadOnly = readOnly || ["suspended", "finished"].includes(selected?.runtime.execution?.status ?? "");
  const canOperate = Boolean(online && !executionReadOnly && selected?.event.isActionable && selected?.agenda.status === "execucao"
    && ["Aberto", "Andamento"].includes(selected.event.status));
  const currentId = selected?.event.id;
  const activeEventRef = useRef(currentId);
  activeEventRef.current = currentId;

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  useEffect(() => {
    if (selected && selectedEventId !== selected.event.id) setSelectedEventId(selected.event.id);
  }, [selected, selectedEventId]);
  useEffect(() => {
    setPolicy(blankPolicy());
    setSettingsOpen(false);
    setOperatorId("");
    setReason("");
    setBasis("");
    setManualUserId("");
    setManualReason("");
    setManualChoice("A_FAVOR");
    setManualConfirm(false);
    setDisclosureReason("");
    setRoundReason("");
  }, [currentId]);

  const loadSnapshot = useCallback(async (quiet = false) => {
    if (!currentId) { setSnapshot(null); return; }
    if (!quiet) setSnapshotLoading(true);
    try {
      const next = await requestJson<ElectronicVotingSnapshot>(`/api/session-voting/events/${currentId}`);
      if (next.eventId === currentId && activeEventRef.current === currentId) {
        setSnapshot((previous) => previous?.eventId === currentId && previous.revision > next.revision ? previous : next);
        setSnapshotError("");
      }
    } catch (error) {
      if (activeEventRef.current === currentId) setSnapshotError(error instanceof Error ? error.message : "Não foi possível consultar o estado oficial.");
    } finally {
      if (!quiet && activeEventRef.current === currentId) setSnapshotLoading(false);
    }
  }, [currentId]);
  useEffect(() => {
    setSnapshot(null);
    setSnapshotError("");
    if (!currentId) return;
    void loadSnapshot();
    const timer = window.setInterval(() => { if (navigator.onLine) void loadSnapshot(true); }, 5000);
    return () => window.clearInterval(timer);
  }, [currentId, loadSnapshot]);

  const round = snapshot?.round ?? null;
  const activeRoundSummary = round ? snapshot?.rounds?.find((entry) => entry.id === round.id) : null;
  const roundContext = (round?.context ?? {}) as Record<string, any>;
  const frozenItem = round ? roundContext.item ?? null : snapshot?.currentItem ?? null;
  const activitySnapshot = round ? roundContext.activity ?? null : (snapshot?.currentItem as any)?.activity ?? null;
  const policyCandidate = roundContext.policy;
  const policySnapshot = policyCandidate && policyCandidate.mode === "nominal"
    && typeof policyCandidate.rule === "string" && typeof policyCandidate.basis === "string"
    ? policyCandidate as RoundPolicy : undefined;
  const canAuthorizeDisclosure = policySnapshot?.rule === secretSessionVotingRule
    ? user?.role === "admin"
    : snapshot?.canPreside === true;
  const hasFrozenItem = Boolean(roundContext.item && (roundContext.item.id || roundContext.item.title || roundContext.item.ementa));
  const eligible = Array.isArray(roundContext.eligible) ? roundContext.eligible as Array<{ userId: string; name: string; party: string | null }> : null;
  const electorate = Array.isArray((round as any)?.electorate) ? (round as any).electorate as NonNullable<ElectronicVotingSnapshot["round"]>["electorate"] : [];
  const frozenTitle = frozenItem?.title?.trim() || frozenItem?.ementa?.trim()
    || (round ? activeRoundSummary?.title?.trim() || "Snapshot da matéria indisponível nesta rodada legada" : "Matéria sem título");
  const phase = snapshot?.state.phase ?? "waiting";
  const unresolved = Boolean(round && !["proclaimed", "annulled"].includes(round.status) && !["proclaimed", "annulled"].includes(phase));
  const docs = useMemo(() => {
    const current: any = snapshot?.currentItem;
    const context: any = round?.context ?? {};
    const candidates = round
      ? [
          ...(Array.isArray(context.documents) ? context.documents : []),
          ...(Array.isArray(context.activity?.documents) ? context.activity.documents : []),
          ...(context.activity && (context.activity.viewUrl || context.activity.downloadUrl) ? [context.activity] : []),
        ]
      : [
          ...(current?.documentVersions ?? []),
          ...(current?.document ? [current.document] : []),
          ...(current?.activity?.documents ?? []),
          ...(current?.activity && (current.activity.viewUrl || current.activity.downloadUrl) ? [current.activity] : []),
        ];
    const byId = new Map<string, any>();
    candidates.forEach((doc: any, index: number) => {
      if (!doc) return;
      const key = String(doc.id ?? doc.downloadUrl ?? doc.viewUrl ?? `${doc.documentType ?? doc.activityType ?? "document"}-${doc.documentNumber ?? index}`);
      if (!byId.has(key)) byId.set(key, doc);
    });
    return Array.from(byId.values());
  }, [round, snapshot?.currentItem]);

  async function refreshAll() {
    await Promise.all([loadSnapshot(), sessionsQuery.refetch()]);
  }
  async function sendCommand(action: VotingCommand["action"], fields: Record<string, unknown> = {}) {
    if (!snapshot || snapshot.eventId !== currentId || activeEventRef.current !== currentId || !canOperate || busy) return;
    setBusy(action);
    try {
      const next = await requestJson<ElectronicVotingSnapshot>(`/api/session-voting/events/${snapshot.eventId}/commands`, {
        method: "POST", body: JSON.stringify({ action, expectedRevision: snapshot.revision, ...fields }),
      });
      if (activeEventRef.current !== next.eventId) return;
      setSnapshot(next);
      setReason("");
      await sessionsQuery.refetch();
    } catch (error) {
      toast({ title: "Ação não concluída", description: error instanceof Error ? error.message : "Confira o estado atualizado e tente novamente.", variant: "destructive" });
      await refreshAll();
    } finally { setBusy(""); }
  }
  async function selectItem(itemId: string, reason?: string) {
    if (!selected || !snapshot || snapshot.eventId !== currentId || activeEventRef.current !== currentId || !canOperate || unresolved || busy) return;
    setBusy("select_item");
    try {
      await requestJson(`/api/councilor-panel/control/events/${selected.event.id}/commands`, {
        method: "POST", body: JSON.stringify({ action: "select_item", itemId, expectedRevision: snapshot.revision, ...(reason ? { reason } : {}) }),
      });
      await sessionsQuery.refetch();
      await loadSnapshot();
    } catch (error) {
      toast({ title: "Matéria não selecionada", description: error instanceof Error ? error.message : "Atualize a pauta e tente novamente.", variant: "destructive" });
      await refreshAll();
    } finally { setBusy(""); }
  }
  function requestSelectItem(itemId: string) {
    if (!snapshot || itemId === snapshot.currentItemId) return;
    const votingItems = items.filter((item) => item.appreciationType === "votacao");
    const currentIndex = votingItems.findIndex((item) => item.id === snapshot.currentItemId);
    const targetIndex = votingItems.findIndex((item) => item.id === itemId);
    const sequential = currentIndex < 0 ? targetIndex === 0 : targetIndex === currentIndex + 1;
    if (sequential) {
      void selectItem(itemId);
      return;
    }
    const target = votingItems[targetIndex];
    setOrderChange({ itemId, title: target ? `${target.sectionTitle}: ${displayItemTitle(target)}` : "Matéria selecionada" });
    setOrderChangeReason("");
  }
  async function nextItem() {
    if (!snapshot || snapshot.eventId !== currentId || activeEventRef.current !== currentId || !canOperate || unresolved || busy) return;
    setBusy("next-item");
    try {
      const next = await requestJson<ElectronicVotingSnapshot>(`/api/session-voting/events/${snapshot.eventId}/next-item`, {
        method: "POST", body: JSON.stringify({ expectedRevision: snapshot.revision }),
      });
      if (activeEventRef.current !== next.eventId) return;
      setSnapshot(next);
      await sessionsQuery.refetch();
    } catch (error) {
      toast({ title: "Próxima matéria indisponível", description: error instanceof Error ? error.message : "A seleção segura não pôde ser concluída.", variant: "destructive" });
      await refreshAll();
    } finally { setBusy(""); }
  }
  async function configureRound() {
    await sendCommand("configure_round", { policy });
  }
  async function manualAuthorization(action: "authorize_manual" | "revoke_manual") {
    if (!snapshot || !snapshot.canPreside || !canOperate) return;
    const fields = action === "authorize_manual"
      ? { operatorId, reason: reason.trim(), basis: basis.trim() }
      : { reason: reason.trim() };
    await sendCommand(action, fields);
    setReason("");
    setBasis("");
  }
  async function manualVote() {
    if (!snapshot || snapshot.eventId !== currentId || activeEventRef.current !== currentId || !canOperate || !selected || !round || !manualUserId || manualReason.trim().length < 3 || !manualConfirm || busy) return;
    setBusy("manual-vote");
    try {
      await requestJson(`/api/session-voting/events/${selected.event.id}/manual-votes`, {
        method: "POST", body: JSON.stringify({ requestId: crypto.randomUUID(), userId: manualUserId, choice: manualChoice, reason: manualReason.trim() }),
      });
      setManualUserId("");
      setManualReason("");
      setManualChoice("A_FAVOR");
      setManualConfirm(false);
      await loadSnapshot();
      toast({ title: "Registro contingencial recebido", description: "A inclusão foi confirmada pelo servidor e não altera votos existentes." });
    } catch (error) {
      toast({ title: "Registro não concluído", description: error instanceof Error ? error.message : "Atualize o estado antes de tentar novamente.", variant: "destructive" });
      await loadSnapshot();
    } finally { setBusy(""); }
  }

  if (sessionsQuery.isLoading) return <section className="space-y-5"><Heading /><Card><CardContent className="space-y-3 p-6"><div className="h-5 w-56 animate-pulse rounded bg-slate-200" /><div className="h-4 w-full animate-pulse rounded bg-slate-100" /><div className="h-24 animate-pulse rounded bg-slate-100" /></CardContent></Card></section>;
  if (sessionsQuery.isError) return <section className="space-y-5"><Heading /><Card><CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between"><p role="alert" className="text-sm text-amber-950">{(sessionsQuery.error as Error).message}</p><Button variant="outline" onClick={() => sessionsQuery.refetch()}>Tentar novamente</Button></CardContent></Card></section>;

  return (
    <section className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Heading />
        {!embeddedEventId && selected && snapshot && <Button
          variant="outline"
          size="sm"
          className="shrink-0"
          aria-haspopup="dialog"
          onClick={() => setSettingsOpen(true)}
        >
          <Settings2 className="mr-2 h-4 w-4" />
          Configurações
        </Button>}
      </div>
      {executionReadOnly && <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">A execução da sessão está {selected?.runtime.execution?.status === "finished" ? "encerrada" : "suspensa"}. Os controles de votação estão somente para consulta.</div>}
      {!online && <div role="status" className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"><WifiOff className="h-4 w-4" />Sem conexão. Votos e comandos não podem ser enviados offline.</div>}
      {!sessions.length ? <Card><CardContent className="p-7"><h2 className="font-semibold text-slate-900">Nenhuma sessão disponível para votação</h2><p className="mt-2 text-sm text-slate-600">Uma pauta publicada ou em execução aparecerá aqui.</p></CardContent></Card> : selected && (
        <>
          {!selected.event.isActionable && <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">Sessão somente para consulta. As ações ao vivo estão bloqueadas.</div>}
          {!embeddedEventId && <Card className="overflow-hidden">
            <CardContent className="flex flex-col gap-4 border-l-4 border-l-emerald-700 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800">Plenário · votação nominal</p><h2 className="mt-1 text-xl font-bold text-slate-950">{selected.event.category} nº {selected.event.eventNumber}</h2><p className="mt-1 text-sm text-slate-600">{selected.event.eventDate.slice(0, 10)} · {selected.event.location}</p></div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-900">{selected.agenda.status === "execucao" ? "Em execução" : selected.agenda.status}</Badge>
                <Select value={String(selected.event.id)} onValueChange={(value) => setSelectedEventId(Number(value))}><SelectTrigger className="w-[240px]"><SelectValue /></SelectTrigger><SelectContent>{sessions.map((entry) => <SelectItem key={entry.event.id} value={String(entry.event.id)}>{entry.event.category} nº {entry.event.eventNumber}</SelectItem>)}</SelectContent></Select>
                <Button variant="outline" size="icon" aria-label="Atualizar dados" onClick={() => void refreshAll()} disabled={snapshotLoading || Boolean(busy)}><RefreshCw className={`h-4 w-4 ${snapshotLoading ? "animate-spin" : ""}`} /></Button>
              </div>
            </CardContent>
          </Card>}

          {snapshotError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><span>{snapshotError}</span><Button size="sm" variant="outline" onClick={() => void loadSnapshot()}>Tentar novamente</Button></div>}
          {!snapshot ? <Card><CardContent className="p-6 text-sm text-slate-600">Carregando estado da rodada…</CardContent></Card> : (
            <>
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(280px,.75fr)]">
                <Card>
                  <CardHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><CardDescription>Matéria selecionada · {snapshot.state.phase === "waiting" ? "aguardando início" : votingPhaseLabels[phase]}{round ? " · cópia congelada da rodada" : ""}</CardDescription><CardTitle className="mt-1 text-xl">{frozenTitle}</CardTitle></div><Badge className="bg-[#173c54] text-white hover:bg-[#173c54]">{round ? `Rodada ${round.sequence}` : "Sem rodada"}</Badge></div></CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-2">
                      <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Seção da pauta</p><p className="mt-1 text-sm font-medium text-slate-800">{frozenItem?.sectionTitle || "—"}</p></div>
                      <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Turno atual</p><p className="mt-1 text-sm font-medium text-slate-800">{policySnapshot?.turn || frozenItem?.turn || (round ? "Não preservado na cópia legada" : "Não informado")}</p></div>
                      <div className="sm:col-span-2"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ementa</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{frozenItem?.ementa || (round ? "Ementa não preservada nesta cópia legada." : "Sem ementa cadastrada.")}</p></div>
                    </div>
                    {round && (!hasFrozenItem || !policySnapshot || eligible === null) && <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><strong>Rodada legada:</strong> parte do contexto congelado não foi preservada. Os dados ausentes são exibidos como indisponíveis, não como ausência de eleitores.</div>}
                    <div className="flex flex-wrap items-center gap-2">
                      {snapshot.canPreside && <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-900"><ShieldCheck className="mr-1 h-3.5 w-3.5" />Presidência autenticada</Badge>}
                      <span className="text-xs text-slate-500">Revisão oficial {snapshot.revision} · modo nominal. Simbólico e secreto indisponíveis.</span>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="vote-item-select">Selecionar matéria inicial / pauta</Label>
                      <Select value={snapshot.currentItemId ?? "none"} onValueChange={(value) => value !== "none" && requestSelectItem(value)} disabled={!canOperate || unresolved || Boolean(busy)}>
                        <SelectTrigger id="vote-item-select"><SelectValue placeholder="Selecione item da pauta" /></SelectTrigger>
                        <SelectContent>{items.filter((item) => item.appreciationType === "votacao").map((item) => <SelectItem key={item.id} value={item.id}>{item.sectionTitle}: {displayItemTitle(item)}</SelectItem>)}</SelectContent>
                      </Select>
                      {unresolved && <p className="text-xs text-amber-900">A seleção e a fila ficam bloqueadas até resolver esta rodada.</p>}
                    </div>
                    {docs.length > 0 && <div className="space-y-2"><h3 className="text-sm font-semibold text-slate-800">Documentos vinculados e versões {round ? "· cópia congelada" : ""}</h3><div className="space-y-2">{docs.map((doc: any, index: number) => <div key={String(doc.id ?? doc.downloadUrl ?? doc.viewUrl ?? index)} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 px-3 py-2"><span className="flex items-center gap-2 text-sm text-slate-700"><FileText className="h-4 w-4 text-emerald-800" />{doc.documentType || doc.activityType || "Documento"}{doc.documentNumber ? ` nº ${doc.documentNumber}` : ""}{doc.id === policySnapshot?.versionDocumentId ? " · versão considerada" : ""}</span><span className="flex gap-2">{doc.viewUrl && <a className="text-sm font-medium text-emerald-800 underline" href={doc.viewUrl} target="_blank" rel="noreferrer">Visualizar</a>}{doc.downloadUrl && <a className="text-sm font-medium text-emerald-800 underline" href={doc.downloadUrl}>Baixar</a>}{!doc.viewUrl && !doc.downloadUrl && <span className="text-xs text-slate-500">Arquivo indisponível</span>}</span></div>)}</div></div>}
                    {activitySnapshot && <div className="rounded-lg border border-slate-200 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{round ? "Atividade congelada" : "Atividade vinculada"}</p><p className="mt-1 font-semibold text-slate-900">{activitySnapshot.activityType ? `${activitySnapshot.activityType}${activitySnapshot.activityNumber ? ` nº ${activitySnapshot.activityNumber}` : ""}` : activitySnapshot.title || "Atividade legislativa"}</p>{activitySnapshot.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{activitySnapshot.description}</p>}<div className="mt-3 flex flex-wrap gap-3">{activitySnapshot.viewUrl && <a className="text-sm font-medium text-emerald-800 underline" href={activitySnapshot.viewUrl} target="_blank" rel="noreferrer">Visualizar atividade</a>}{activitySnapshot.downloadUrl && <a className="text-sm font-medium text-emerald-800 underline" href={activitySnapshot.downloadUrl}>Baixar atividade</a>}</div></div>}
                    {snapshot.queue?.length > 0 && <div className="border-t border-slate-200 pt-4"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold text-slate-900">Fila de matérias</h3><Button variant="outline" size="sm" onClick={() => void nextItem()} disabled={!canOperate || unresolved || Boolean(busy)}><ArrowRight className="mr-2 h-4 w-4" />Próxima matéria</Button></div><ol className="mt-3 space-y-2">{snapshot.queue.map((entry, index) => <li key={entry.id} className={`rounded-md border p-3 ${entry.id === snapshot.currentItemId ? "border-emerald-300 bg-emerald-50" : "border-slate-200"}`}><div className="flex gap-3"><span className="font-mono text-xs text-slate-500">{String(index + 1).padStart(2, "0")}</span><div><p className="text-sm font-semibold text-slate-900">{entry.title}</p><p className="mt-1 text-xs text-slate-600">{entry.turn || "Turno não definido"} · {entry.phase}</p><p className="mt-1 text-sm text-slate-600">{entry.ementa}</p></div></div></li>)}</ol></div>}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader><CardTitle className="text-base">Eleitorado da rodada</CardTitle><CardDescription>Recebimento individual sem exibição da escolha.</CardDescription></CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-3 gap-2 text-center"><Count label="Elegíveis" value={eligible === null ? "—" : eligible.length} /><Count label="Recebidos" value={typeof round?.received === "number" ? round.received : "—"} /><Count label="Sem registro" value={typeof round?.notVoted === "number" ? round.notVoted : "—"} /></div>
                    {round ? electorate.length ? <ul className="max-h-[360px] space-y-2 overflow-y-auto">{electorate.map((person) => <li key={person.userId} className="flex items-center justify-between gap-3 rounded-md border border-slate-100 px-3 py-2"><span className="min-w-0"><span className="block truncate text-sm font-medium text-slate-800">{person.name}</span><span className="text-xs text-slate-500">{person.received ? `Recebido · ${person.source === "manual" ? "contingência" : "eletrônico"}` : "Aguardando"}</span></span><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${person.received ? "bg-emerald-600" : "bg-amber-500"}`} aria-label={person.received ? "Recebido" : "Aguardando"} /></li>)}</ul> : <div className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">{eligible === null ? "Rodada legada: lista de eleitores não preservada." : eligible.length ? "Lista de recebimentos indisponível para esta rodada." : "Nenhum eleitor elegível documentado nesta rodada."}</div> : <div className="rounded-lg border border-dashed border-slate-300 p-5 text-sm text-slate-600">A composição do eleitorado será congelada ao configurar a rodada.</div>}
                    {policySnapshot ? <div className="border-t border-slate-200 pt-3 text-xs leading-5 text-slate-600"><p><strong>Regra:</strong> {policySnapshot.rule}</p><p className="mt-1"><strong>Fundamento:</strong> {policySnapshot.basis}</p><p className="mt-1">Abstenção {policySnapshot.abstentionAllowed ? "permitida" : "não permitida"} · Correção própria {policySnapshot.correctionAllowed ? "permitida" : "não permitida"}.</p></div> : round && <p className="border-t border-slate-200 pt-3 text-xs text-amber-900">Política não preservada no contexto legado.</p>}
                  </CardContent>
                </Card>
              </div>

              <SessionVotingControls eventId={selected.event.id} itemId={selected.runtime.currentItemId} itemTitle={runtimeItem ? displayItemTitle(runtimeItem) : null} itemCanVote={runtimeItem?.appreciationType === "votacao"} activeRound={activeRound} canOperate={canOperate} busy={Boolean(busy)} canPreside={snapshot.canPreside} onChanged={refreshAll} />

              <SessionVotingRoundHistory key={selected.event.id} eventId={selected.event.id} rounds={snapshot.rounds ?? []} currentRoundId={round?.id ?? null} refreshSignal={`${snapshot.revision}:${round?.received ?? "legacy"}`} />

              <Card><CardHeader><CardTitle className="text-base">Histórico da votação</CardTitle><CardDescription>Trilha de comandos e responsáveis; escolhas individuais não são exibidas antes da liberação oficial.</CardDescription></CardHeader><CardContent>{snapshot.history.length ? <ol className="space-y-2">{snapshot.history.slice().reverse().map((entry) => <li key={entry.id} className="rounded-md border border-slate-100 px-3 py-2"><div className="flex flex-wrap justify-between gap-2 text-sm"><span className="font-medium text-slate-800">{entry.action.replace(/_/g, " ")}</span><time className="text-xs text-slate-500">{new Date(entry.createdAt).toLocaleString("pt-BR")}</time></div><p className="mt-1 text-xs text-slate-600">{entry.operator}{printable(entry.details) ? ` · ${printable(entry.details)}` : ""}</p></li>)}</ol> : <p className="text-sm text-slate-500">Nenhuma operação registrada.</p>}</CardContent></Card>
            </>
          )}
        </>
      )}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Configurações da votação</DialogTitle>
            <DialogDescription>Política da rodada, transparência e contingência. Cada ação mantém as autorizações já definidas para a sessão.</DialogDescription>
          </DialogHeader>
          {snapshot && selected && (
            <div className="space-y-4 pb-1">
              {!round && ["waiting", "presentation", "reading", "discussion", "quorum"].includes(phase) && (
                <Card>
                  <CardHeader><CardTitle className="text-base">Configuração imutável da rodada</CardTitle><CardDescription>Selecione o tipo de votação, o turno e o fundamento antes de abrir a rodada. Nenhuma regra legal ou quórum mínimo é presumido.</CardDescription></CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="policy-turn">Turno</Label>
                        <Select
                          value={policy.turn}
                          disabled={executionReadOnly}
                          onValueChange={(value) => setPolicy({ ...policy, turn: value })}
                        >
                          <SelectTrigger id="policy-turn"><SelectValue placeholder="Selecione o turno" /></SelectTrigger>
                          <SelectContent>
                            {policy.turn && !isSessionTurnType(policy.turn) && (
                              <SelectItem value={policy.turn} disabled>{policy.turn} · valor anterior</SelectItem>
                            )}
                            {sessionTurnTypes.map((turn) => <SelectItem key={turn} value={turn}>{turn}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2"><Label htmlFor="policy-version">Versão documental de referência</Label><Select value={policy.versionDocumentId ? String(policy.versionDocumentId) : "none"} onValueChange={(value) => setPolicy({ ...policy, versionDocumentId: value === "none" ? null : Number(value) })} disabled={executionReadOnly}><SelectTrigger id="policy-version"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Sem versão selecionada</SelectItem>{docs.map((doc: any) => <SelectItem key={doc.id} value={String(doc.id)}>{doc.documentType} nº {doc.documentNumber}</SelectItem>)}</SelectContent></Select></div>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="policy-rule">Regra de votação</Label>
                        <Select
                          value={policy.rule}
                          disabled={executionReadOnly}
                          onValueChange={(value) => setPolicy({ ...policy, rule: value })}
                        >
                          <SelectTrigger id="policy-rule"><SelectValue placeholder="Selecione o tipo de votação" /></SelectTrigger>
                          <SelectContent>
                            {policy.rule && !isSessionVotingRuleType(policy.rule) && (
                              <SelectItem value={policy.rule} disabled>{policy.rule} · valor anterior</SelectItem>
                            )}
                            {sessionVotingRuleTypes.map((rule) => <SelectItem key={rule} value={rule}>{rule}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="policy-basis">Fundamento da regra</Label>
                        <Textarea id="policy-basis" value={policy.basis} disabled={executionReadOnly} onChange={(e) => setPolicy({ ...policy, basis: e.target.value })} rows={2} />
                      </div>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <fieldset className="space-y-2 rounded-lg border border-slate-200 p-3" disabled={executionReadOnly}><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={policy.abstentionAllowed} onChange={(e) => setPolicy({ ...policy, abstentionAllowed: e.target.checked })} />Permitir abstenção</label>{policy.abstentionAllowed && <div className="space-y-2"><Label htmlFor="abstention-basis">Norma expressa</Label><Textarea id="abstention-basis" value={policy.abstentionBasis} onChange={(e) => setPolicy({ ...policy, abstentionBasis: e.target.value })} rows={2} /></div>}</fieldset>
                      <fieldset className="space-y-2 rounded-lg border border-slate-200 p-3" disabled={executionReadOnly}><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={policy.correctionAllowed} onChange={(e) => setPolicy({ ...policy, correctionAllowed: e.target.checked })} />Permitir correção do próprio voto</label>{policy.correctionAllowed && <div className="space-y-2"><Label htmlFor="correction-basis">Norma expressa</Label><Textarea id="correction-basis" value={policy.correctionBasis} onChange={(e) => setPolicy({ ...policy, correctionBasis: e.target.value })} rows={2} /></div>}</fieldset>
                    </div>
                    <Button onClick={() => void configureRound()} disabled={!canOperate || Boolean(busy) || !snapshot.currentItemId || !policy.turn.trim() || policy.turn.trim().length > 80 || policy.rule.trim().length < 3 || policy.basis.trim().length < 3 || (policy.abstentionAllowed && policy.abstentionBasis.trim().length < 3) || (policy.correctionAllowed && policy.correctionBasis.trim().length < 3)}><Check className="mr-2 h-4 w-4" />Salvar política da rodada</Button>
                  </CardContent>
                </Card>
              )}

              <div className="grid gap-4 xl:grid-cols-2">
                <Card>
                  <CardHeader><CardTitle className="text-base">Autoridade e transparência</CardTitle><CardDescription>A proclamação cabe exclusivamente à Presidência vigente. A divulgação nominal é uma autorização posterior e explícita.</CardDescription></CardHeader>
                  <CardContent className="space-y-3">
                    {phase === "proclaimed" && !snapshot.round?.disclosureAuthorized && <><Label htmlFor="disclosure-reason">Motivo para liberar os votos</Label><Textarea id="disclosure-reason" value={disclosureReason} onChange={(e) => setDisclosureReason(e.target.value)} rows={2} /><Button disabled={!canAuthorizeDisclosure || !canOperate || disclosureReason.trim().length < 3 || Boolean(busy)} onClick={() => { void sendCommand("authorize_disclosure", { reason: disclosureReason.trim() }).then(() => setDisclosureReason("")); }}><LockKeyhole className="mr-2 h-4 w-4" />Autorizar divulgação dos votos</Button></>}
                    {snapshot.round?.disclosureAuthorized && <p className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">Divulgação autorizada em {new Date(snapshot.state.disclosure?.authorizedAt ?? "").toLocaleString("pt-BR")}.</p>}
                    {["proclaimed", "annulled"].includes(phase) && <><Label htmlFor="new-round-reason">Motivo para iniciar nova rodada</Label><Textarea id="new-round-reason" value={roundReason} onChange={(e) => setRoundReason(e.target.value)} rows={2} /><Button variant="outline" disabled={!canOperate || roundReason.trim().length < 3 || Boolean(busy)} onClick={() => { void sendCommand("new_round", { reason: roundReason.trim() }).then(() => { setRoundReason(""); setPolicy(blankPolicy()); }); }}>Iniciar nova rodada</Button><p className="text-xs text-slate-500">Rodadas e votos anteriores permanecem no histórico.</p></>}
                    {phase === "proclaimed" && !canAuthorizeDisclosure && <p className="text-xs text-slate-500">A divulgação desta regra só pode ser autorizada por {policySnapshot?.rule === secretSessionVotingRule ? "um administrador" : "a Presidência vigente"}.</p>}
                    {phase !== "proclaimed" && !snapshot.canPreside && <p className="text-xs text-slate-500">A proclamação do resultado cabe exclusivamente à Presidência vigente.</p>}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader><CardTitle className="text-base">Contingência de registro</CardTitle><CardDescription>Somente a Presidência autoriza um operador ativo. Inclusão apenas para eleitor elegível sem recebimento; nunca altera voto.</CardDescription></CardHeader>
                  <CardContent className="space-y-3">
                    {snapshot.state.manualAuthorization ? <><div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">Autorização ativa · {snapshot.operators.find((entry) => entry.id === snapshot.state.manualAuthorization?.operatorId)?.name || "Operador autorizado"}<p className="mt-1 text-xs">Motivo: {snapshot.state.manualAuthorization.reason}</p></div><Label htmlFor="revoke-reason">Motivo para revogar</Label><Input id="revoke-reason" value={reason} onChange={(e) => setReason(e.target.value)} /><Button variant="outline" disabled={!snapshot.canPreside || phase !== "open" || !canOperate || reason.trim().length < 3 || Boolean(busy)} onClick={() => void manualAuthorization("revoke_manual")}>Revogar autorização</Button></> :
                      <><Label htmlFor="operator">Operador autorizado ativo</Label><Select value={operatorId} onValueChange={setOperatorId}><SelectTrigger id="operator"><SelectValue placeholder="Selecione operador" /></SelectTrigger><SelectContent>{snapshot.operators.map((entry) => <SelectItem key={entry.id} value={entry.id}>{entry.name}</SelectItem>)}</SelectContent></Select><Label htmlFor="manual-auth-reason">Motivo da autorização</Label><Input id="manual-auth-reason" value={reason} onChange={(e) => setReason(e.target.value)} /><Label htmlFor="manual-auth-basis">Fundamento da contingência</Label><Textarea id="manual-auth-basis" value={basis} onChange={(e) => setBasis(e.target.value)} rows={2} /><Button disabled={!snapshot.canPreside || phase !== "open" || !canOperate || !operatorId || !policySnapshot || eligible === null || reason.trim().length < 3 || basis.trim().length < 3 || Boolean(busy)} onClick={() => void manualAuthorization("authorize_manual")}>Autorizar operador</Button></>}
                    {phase !== "open" && <p className="text-xs text-slate-500">A autorização contingencial só pode ser concedida ou utilizada com a votação aberta.</p>}
                    {snapshot.state.manualAuthorization?.operatorId === String(user?.id) && round && phase === "open" && (!policySnapshot || eligible === null) && <p className="border-t border-slate-200 pt-3 text-xs text-amber-900">O formulário contingencial não está disponível: a política e a lista congelada de recebimentos desta rodada precisam estar documentadas.</p>}
                    {snapshot.state.manualAuthorization?.operatorId === String(user?.id) && round && phase === "open" && policySnapshot && eligible !== null && !electorate.length && <p className="border-t border-slate-200 pt-3 text-xs text-slate-600">Nenhum recebimento pendente está disponível para inclusão contingencial.</p>}
                    {snapshot.state.manualAuthorization?.operatorId === String(user?.id) && round && policySnapshot && eligible !== null && electorate.length > 0 && phase === "open" && <div className="space-y-3 border-t border-slate-200 pt-4"><p className="text-sm font-semibold text-slate-900">Incluir recebimento contingencial</p><Label htmlFor="manual-elector">Eleitor sem recebimento</Label><Select value={manualUserId} onValueChange={setManualUserId} disabled={executionReadOnly}><SelectTrigger id="manual-elector"><SelectValue placeholder="Selecione eleitor elegível" /></SelectTrigger><SelectContent>{electorate.filter((entry) => !entry.received).map((entry) => <SelectItem key={entry.userId} value={entry.userId}>{entry.name}</SelectItem>)}</SelectContent></Select><Label htmlFor="manual-choice">Escolha informada</Label><Select value={manualChoice} onValueChange={(value) => setManualChoice(value as BallotChoice)} disabled={executionReadOnly}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="A_FAVOR">Sim</SelectItem><SelectItem value="CONTRA">Não</SelectItem>{policySnapshot.abstentionAllowed && <SelectItem value="ABSTENCAO">Abstenção</SelectItem>}</SelectContent></Select><Label htmlFor="manual-vote-reason">Motivo e evidência do registro</Label><Textarea id="manual-vote-reason" value={manualReason} onChange={(e) => setManualReason(e.target.value)} disabled={executionReadOnly} rows={2} /><label className="flex items-start gap-2 text-xs leading-5 text-slate-600"><input type="checkbox" checked={manualConfirm} disabled={executionReadOnly} onChange={(e) => setManualConfirm(e.target.checked)} />Confirmo que este é um novo recebimento para eleitor sem voto registrado. Não será possível editar ou substituir voto.</label><Button disabled={!canOperate || !manualUserId || manualReason.trim().length < 3 || !manualConfirm || Boolean(busy)} onClick={() => void manualVote()}>Registrar voto contingencial</Button></div>}
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(orderChange)} onOpenChange={(open) => { if (!open) { setOrderChange(null); setOrderChangeReason(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Confirmar seleção fora de sequência</DialogTitle><DialogDescription>A mudança de ordem da pauta exige justificativa. O registro será enviado ao comando oficial de seleção.</DialogDescription></DialogHeader>
          <div className="space-y-2"><p className="text-sm font-medium text-slate-800">{orderChange?.title}</p><Label htmlFor="voting-order-reason">Justificativa (mínimo de 5 caracteres)</Label><Textarea id="voting-order-reason" value={orderChangeReason} onChange={(event) => setOrderChangeReason(event.target.value)} disabled={executionReadOnly || Boolean(busy)} maxLength={2000} rows={3} /></div>
          <DialogFooter><Button variant="outline" onClick={() => setOrderChange(null)}>Cancelar</Button><Button disabled={!canOperate || unresolved || Boolean(busy) || orderChangeReason.trim().length < 5} onClick={() => { if (!orderChange) return; void selectItem(orderChange.itemId, orderChangeReason.trim()).then(() => { setOrderChange(null); setOrderChangeReason(""); }); }}>Confirmar seleção</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function Count({ label, value }: { label: string; value: number | string }) {
  return <div className="rounded-lg bg-slate-50 p-3"><p className="font-mono text-2xl font-semibold tabular-nums text-slate-900">{value}</p><p className="mt-1 text-[0.65rem] font-semibold uppercase tracking-wide text-slate-500">{label}</p></div>;
}
function Heading() {
  return <header><p className="text-sm font-medium text-emerald-800">Gestão de Sessões</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">Votação Eletrônica</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Rito nominal do plenário, com eleitorado conferível, integridade das rodadas e divulgação pública sob autorização presidencial.</p></header>;
}
