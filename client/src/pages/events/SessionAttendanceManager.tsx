import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  CalendarDays,
  Check,
  Clock3,
  Download,
  FileText,
  History,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import type {
  SessionAttendanceCallType,
  SessionAttendanceControl,
  SessionAttendanceMovementType,
} from "@shared/sessionAttendance";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";

type AttendanceSession = SessionAttendanceControl["event"];
type MovementInput = {
  userId: string;
  movementType: SessionAttendanceMovementType;
  reason?: string;
  occurredAt?: string;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.message || `Falha na solicitação (${response.status}).`);
  return data as T;
}

const callOptions: Array<{ value: SessionAttendanceCallType; label: string }> = [
  { value: "initial", label: "Chamada inicial" },
  { value: "intermediate", label: "Chamada intermediária" },
  { value: "for_voting", label: "Chamada para votação" },
  { value: "after_suspension", label: "Após suspensão" },
  { value: "extraordinary", label: "Chamada extraordinária" },
  { value: "final", label: "Chamada final" },
];

const movementOptions: Array<{ value: SessionAttendanceMovementType; label: string }> = [
  { value: "present", label: "Presente" },
  { value: "late", label: "Chegada tardia" },
  { value: "temporary_exit", label: "Saída temporária" },
  { value: "permanent_exit", label: "Saída definitiva" },
  { value: "return", label: "Retorno" },
  { value: "absent", label: "Ausente" },
  { value: "justified", label: "Justificada" },
];

function dateLabel(value: string) {
  const date = value.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : date;
}

function timeLabel(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value.slice(11, 16) || value
    : date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function localDateTimeInputValue(date = new Date()) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function statusLabel(status: SessionAttendanceMovementType | null) {
  if (!status) return "Ausente";
  return movementOptions.find((option) => option.value === status)?.label ?? status;
}

function statusClass(status: SessionAttendanceMovementType | null) {
  if (status === "present" || status === "late" || status === "return") return "text-emerald-700";
  if (status === "justified") return "text-amber-700";
  if (status === "temporary_exit") return "text-blue-700";
  return "text-red-600";
}

function StatCard({ label, value, tone = "slate" }: { label: string; value: string | number; tone?: "slate" | "green" | "red" | "amber" }) {
  const toneClass = tone === "green" ? "text-emerald-700" : tone === "red" ? "text-red-600" : tone === "amber" ? "text-amber-700" : "text-slate-900";
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-4 py-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tracking-tight ${toneClass}`}>{value}</p>
    </div>
  );
}

export default function SessionAttendanceManager({ embeddedEventId, readOnly = false }: { embeddedEventId?: number; readOnly?: boolean } = {}) {
  const { toast } = useToast();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [callType, setCallType] = useState<SessionAttendanceCallType>("initial");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [recordDraft, setRecordDraft] = useState<MovementInput>({ userId: "", movementType: "present", reason: "" });
  const [correction, setCorrection] = useState<SessionAttendanceControl["history"][number] | null>(null);
  const [correctionDraft, setCorrectionDraft] = useState({ movementType: "present" as SessionAttendanceMovementType, occurredAt: "", reason: "" });
  const [operatorId, setOperatorId] = useState("");
  const [partyFilter, setPartyFilter] = useState("all");
  const [personFilter, setPersonFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reportEventId, setReportEventId] = useState("all");
  const [legislatureFilter, setLegislatureFilter] = useState("all");
  const [busy, setBusy] = useState("");
  const [quorumDraft, setQuorumDraft] = useState({ minimum: "", rule: "", basis: "" });

  const sessionsQuery = useQuery<AttendanceSession[]>({
    queryKey: ["session-attendance-sessions"],
    queryFn: () => requestJson("/api/session-attendance/sessions"),
  });
  const sessions = sessionsQuery.data ?? [];
  const selectedSession = embeddedEventId
    ? sessions.find((session) => session.id === embeddedEventId) ?? null
    : sessions.find((session) => session.id === selectedEventId) ?? sessions[0] ?? null;
  useEffect(() => {
    if (selectedSession && selectedEventId !== selectedSession.id) setSelectedEventId(selectedSession.id);
  }, [selectedEventId, selectedSession]);

  const controlQuery = useQuery<SessionAttendanceControl>({
    queryKey: ["session-attendance-control", selectedSession?.id],
    enabled: Boolean(selectedSession),
    queryFn: () => requestJson(`/api/session-attendance/events/${selectedSession!.id}`),
    refetchInterval: (query) => query.state.data?.currentCall ? 5000 : false,
    refetchOnWindowFocus: true,
  });
  const control = controlQuery.data;
  const executionStatus = (control as any)?.runtime?.execution?.status ?? (control as any)?.execution?.status;
  const liveReadOnly = readOnly || executionStatus === "suspended" || executionStatus === "finished";
  const isCouncilor = user?.role === "councilor";
  const canRegisterOtherAttendance = !isAuthLoading && Boolean(user) && !isCouncilor;
  useEffect(() => {
    const config = control?.quorumConfiguration;
    setQuorumDraft(config
      ? { minimum: String(config.minimum), rule: config.rule, basis: config.basis }
      : { minimum: "", rule: "", basis: "" });
  }, [control?.event.id, control?.quorumConfiguration?.minimum, control?.quorumConfiguration?.rule, control?.quorumConfiguration?.basis]);
  const candidatesQuery = useQuery<Array<{ userId: string; name: string; role: string }>>({
    queryKey: ["session-attendance-operator-candidates", selectedSession?.id],
    enabled: Boolean(selectedSession && control?.canManageOperators),
    queryFn: () => requestJson(`/api/session-attendance/events/${selectedSession!.id}/operators/candidates`),
  });
  const reportOptionsQuery = useQuery<{ people: Array<{ userId: string; name: string; party: string | null }>; legislatures: Array<{ id: number; number: number }> }>({
    queryKey: ["session-attendance-report-options"],
    queryFn: () => requestJson("/api/session-attendance/report/options"),
  });
  const parties = useMemo(
    () => Array.from(new Set((reportOptionsQuery.data?.people ?? []).map((person) => person.party).filter(Boolean) as string[])).sort((a, b) => a.localeCompare(b, "pt-BR")),
    [reportOptionsQuery.data],
  );
  const reportQuery = useQuery<Array<any>>({
    queryKey: ["session-attendance-report", reportEventId, personFilter, partyFilter, startDate, endDate, legislatureFilter],
    enabled: Boolean(selectedSession),
    queryFn: () => {
      const params = new URLSearchParams();
      if (reportEventId !== "all") params.set("eventId", reportEventId);
      if (personFilter !== "all") params.set("userId", personFilter);
      if (partyFilter !== "all") params.set("party", partyFilter);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (legislatureFilter !== "all") params.set("legislatureId", legislatureFilter);
      return requestJson(`/api/session-attendance/report?${params.toString()}`);
    },
  });

  async function refresh() {
    await Promise.all([controlQuery.refetch(), sessionsQuery.refetch(), reportQuery.refetch()]);
  }

  async function sendAction(key: string, url: string, init: RequestInit) {
    if (liveReadOnly) return false;
    setBusy(key);
    try {
      await requestJson(url, init);
      toast({
        title: key === "quorum" ? "Quórum atualizado" : "Registro atualizado",
        description: key === "quorum" ? "A regra foi salva para esta sessão." : "A informação foi salva no histórico da sessão.",
      });
      await refresh();
      return true;
    } catch (error) {
      toast({
        title: "Não foi possível salvar",
        description: error instanceof Error ? error.message : "Tente novamente.",
        variant: "destructive",
      });
      return false;
    } finally {
      setBusy("");
    }
  }

  async function openCall() {
    if (!selectedSession) return;
    await sendAction("open-call", `/api/session-attendance/events/${selectedSession.id}/calls`, {
      method: "POST",
      body: JSON.stringify({ callType }),
    });
  }

  async function closeCall() {
    if (!selectedSession) return;
    await sendAction("close-call", `/api/session-attendance/events/${selectedSession.id}/calls/close`, { method: "POST" });
  }

  async function saveQuorum() {
    if (!selectedSession) return;
    const isClearing = !quorumDraft.minimum.trim() && !quorumDraft.rule.trim() && !quorumDraft.basis.trim();
    const minimum = isClearing ? null : Number(quorumDraft.minimum);
    if (!isClearing && (!Number.isInteger(minimum) || minimum! < 1 || !quorumDraft.rule.trim() || !quorumDraft.basis.trim())) {
      toast({ title: "Configuração incompleta", description: "Informe o mínimo, a regra e o fundamento; para remover, deixe todos os campos vazios.", variant: "destructive" });
      return;
    }
    const payload = {
      minimum,
      rule: quorumDraft.rule.trim(),
      basis: quorumDraft.basis.trim(),
    };
    await sendAction("quorum", `/api/session-attendance/events/${selectedSession.id}/quorum`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  async function saveMovement() {
    if (!selectedSession || !recordDraft.userId) return;
    const success = await sendAction("movement", `/api/session-attendance/events/${selectedSession.id}/movements`, {
      method: "POST",
      body: JSON.stringify({
        ...recordDraft,
        ...(recordDraft.occurredAt ? { occurredAt: new Date(recordDraft.occurredAt).toISOString() } : {}),
      }),
    });
    if (success) {
      setDialogOpen(false);
      setRecordDraft({ userId: "", movementType: "present", reason: "" });
    }
  }

  function openMovementDialog(userId: string) {
    setRecordDraft({
      userId,
      movementType: "present",
      reason: "",
      occurredAt: localDateTimeInputValue(),
    });
    setDialogOpen(true);
  }

  async function saveCorrection() {
    if (!selectedSession || !correction || correctionDraft.reason.trim().length < 5) return;
    const success = await sendAction("correction", `/api/session-attendance/events/${selectedSession.id}/movements/${correction.id}/correct`, {
      method: "POST",
      body: JSON.stringify({
        userId: correction.userId,
        movementType: correctionDraft.movementType,
        reason: correctionDraft.reason,
        ...(correctionDraft.occurredAt ? { occurredAt: new Date(correctionDraft.occurredAt).toISOString() } : {}),
      }),
    });
    if (success) setCorrection(null);
  }

  async function decideJustification(id: string, decision: "approved" | "rejected", reason: string) {
    if (!selectedSession || reason.trim().length < 5) {
      toast({ title: "Informe a fundamentação", description: "A decisão exige ao menos cinco caracteres.", variant: "destructive" });
      return;
    }
    await sendAction(`decision-${id}`, `/api/session-attendance/events/${selectedSession.id}/justifications/${id}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision, reason }),
    });
  }

  async function addOperator() {
    if (!selectedSession || !operatorId) return;
    const success = await sendAction("operator", `/api/session-attendance/events/${selectedSession.id}/operators/${encodeURIComponent(operatorId)}`, { method: "PUT" });
    if (success) {
      setOperatorId("");
      await candidatesQuery.refetch();
    }
  }

  async function revokeOperator(userId: string) {
    if (!selectedSession) return;
    await sendAction(`revoke-${userId}`, `/api/session-attendance/events/${selectedSession.id}/operators/${encodeURIComponent(userId)}`, { method: "DELETE" });
    await candidatesQuery.refetch();
  }

  function exportReport() {
    const rows = reportQuery.data ?? [];
    const headers = ["Sessão", "Data", "Vereador", "Partido", "Ocorrência", "Origem", "Horário", "Observação"];
    const csv = [headers, ...rows.map((row) => [
      `${row.category} nº ${row.eventNumber}`,
      dateLabel(row.eventDate),
      row.name,
      row.party ?? "",
      statusLabel(row.movementType),
      row.source === "self" ? "Autoconfirmação" : row.source === "operator" ? "Operador" : row.source === "system" ? "Sistema" : "Sem registro",
      timeLabel(row.occurredAt),
      row.reason ?? "",
    ])].map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(";")).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "frequencia-parlamentar.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (sessionsQuery.isLoading) {
    return <div className="flex min-h-64 items-center justify-center gap-3 text-slate-600"><Loader2 className="h-5 w-5 animate-spin" /> Carregando sessões…</div>;
  }

  if (sessionsQuery.isError) {
    return (
      <Card className="border-amber-200">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-700">{(sessionsQuery.error as Error).message}</p>
          <Button variant="outline" onClick={() => sessionsQuery.refetch()}>Tentar novamente</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <section className="space-y-5 pb-10">
      <header className="space-y-2">
        <p className="text-sm font-medium text-emerald-800">Gestão de Sessões</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Gestão de Presença</h1>
        <p className="max-w-3xl text-sm leading-6 text-slate-600">
          Registre chamadas, movimentações e justificativas sem apagar o histórico original.
        </p>
      </header>

      {!sessions.length ? (
        <Card><CardContent className="p-6 text-sm text-slate-600">Não há sessões disponíveis para sua conta.</CardContent></Card>
      ) : selectedSession && (
        <>
          {!embeddedEventId && <Card>
            <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-800"><Users className="h-5 w-5" aria-hidden="true" /></span>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Sessão selecionada</p>
                  <h2 className="font-semibold text-slate-950">{selectedSession.category} nº {selectedSession.eventNumber}</h2>
                  <p className="text-sm text-slate-600">{dateLabel(selectedSession.eventDate)} · {selectedSession.eventTime.slice(0, 5)}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Select value={String(selectedSession.id)} onValueChange={(value) => setSelectedEventId(Number(value))}>
                  <SelectTrigger className="min-w-64"><SelectValue placeholder="Selecionar sessão" /></SelectTrigger>
                  <SelectContent>
                    {sessions.map((session) => (
                      <SelectItem key={session.id} value={String(session.id)}>
                        {session.category} nº {session.eventNumber} · {dateLabel(session.eventDate)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="outline" size="icon" onClick={() => void refresh()} aria-label="Atualizar presença">
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </CardContent>
          </Card>}

          {!selectedSession.isActionable && (
            <div role="status" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Sessão passada: os dados permanecem disponíveis para consulta e retificação formal, mas não é possível abrir chamadas nem registrar novas movimentações ao vivo.
            </div>
          )}
          {liveReadOnly && (
            <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              Os trabalhos estão {executionStatus === "finished" ? "encerrados" : "suspensos"}. Os controles de presença estão somente para consulta.
            </div>
          )}

          {controlQuery.isError ? (
            <Card className="border-amber-200"><CardContent className="p-5 text-sm text-slate-700">{(controlQuery.error as Error).message}</CardContent></Card>
          ) : !control ? (
            <div className="flex min-h-40 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin" /></div>
          ) : (
            <>
              <Card>
                <CardContent className="space-y-5 p-4 sm:p-6">
                  <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      <CalendarDays className="h-5 w-5 text-emerald-800" aria-hidden="true" />
                      <div>
                        <h3 className="font-semibold text-slate-950">Chamada e quórum</h3>
                        <p className="text-sm text-slate-600">
                          {control.currentCall
                            ? `${callOptions.find((option) => option.value === control.currentCall?.callType)?.label} aberta ${timeLabel(control.currentCall.openedAt)}`
                            : "Nenhuma chamada aberta"}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Select value={callType} onValueChange={(value) => setCallType(value as SessionAttendanceCallType)}>
                        <SelectTrigger className="w-56" disabled={!selectedSession.isActionable || liveReadOnly || Boolean(control.currentCall)}>
                          <SelectValue placeholder="Tipo de chamada" />
                        </SelectTrigger>
                        <SelectContent>{callOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
                      </Select>
                      {control.currentCall ? (
                        <>
                          <Button variant="destructive" onClick={() => void closeCall()} disabled={!control.canCloseCall || !selectedSession.isActionable || liveReadOnly || busy === "close-call"}>
                            {busy === "close-call" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <X className="mr-2 h-4 w-4" />}
                            Encerrar chamada
                          </Button>
                          {!control.canCloseCall && <span className="max-w-48 text-xs text-slate-500">Somente o administrador ou o Presidente da Mesa atual pode encerrar.</span>}
                        </>
                      ) : (
                        <Button onClick={() => void openCall()} disabled={!selectedSession.isActionable || liveReadOnly || busy === "open-call"}>
                          {busy === "open-call" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                          Abrir chamada
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <StatCard label="Em exercício" value={control.totals.inExercise} />
                    <StatCard label="Presentes" value={control.totals.present} tone="green" />
                    <StatCard label="Ausentes" value={control.totals.absent} tone="red" />
                    <StatCard label="Justificadas" value={control.totals.justified} tone="amber" />
                    <StatCard label="Quórum mínimo" value={control.totals.quorum ?? "Não definido"} />
                    <StatCard
                      label="Quórum atingido"
                      value={control.totals.quorumReached === null ? "Não definido" : control.totals.quorumReached ? "Sim" : "Não"}
                      tone={control.totals.quorumReached === true ? "green" : control.totals.quorumReached === false ? "red" : "slate"}
                    />
                    <StatCard label="Presença" value={`${control.totals.percentage.toLocaleString("pt-BR")}%`} />
                  </div>
                  <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-4">
                    <div className="flex items-start gap-2 text-sm leading-5 text-slate-700">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                      <div>
                        {control.quorumConfiguration ? (
                          <>
                            <p><span className="font-medium">Regra aplicada:</span> {control.quorumConfiguration.rule}</p>
                            <p className="mt-1 whitespace-pre-wrap"><span className="font-medium">Fundamento informado:</span> {control.quorumConfiguration.basis}</p>
                            <p className="mt-1 text-xs text-slate-600">Mínimo de {control.quorumConfiguration.minimum} presentes; cálculo baseado nas presenças registradas nesta sessão.</p>
                          </>
                        ) : (
                          <p>Nenhum quórum foi configurado para esta sessão. Nenhum valor ou fundamento legal padrão foi presumido.</p>
                        )}
                      </div>
                    </div>
                    <div className="mt-4 grid gap-3 md:grid-cols-[minmax(8rem,0.5fr)_minmax(12rem,1fr)_minmax(14rem,1.5fr)]">
                      <div className="space-y-1.5">
                        <Label htmlFor="quorum-minimum">Mínimo de presentes</Label>
                        <Input id="quorum-minimum" type="number" min={1} max={2147483647} step={1} value={quorumDraft.minimum} onChange={(event) => setQuorumDraft((draft) => ({ ...draft, minimum: event.target.value }))} disabled={!selectedSession.isActionable || liveReadOnly || busy === "quorum"} placeholder="Opcional" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="quorum-rule">Regra aplicada (Descrição)</Label>
                        <Input id="quorum-rule" value={quorumDraft.rule} onChange={(event) => setQuorumDraft((draft) => ({ ...draft, rule: event.target.value }))} disabled={!selectedSession.isActionable || liveReadOnly || busy === "quorum"} maxLength={240} placeholder="Informe a regra da sessão" />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="quorum-basis">Fundamento informado</Label>
                        <Textarea id="quorum-basis" value={quorumDraft.basis} onChange={(event) => setQuorumDraft((draft) => ({ ...draft, basis: event.target.value }))} disabled={!selectedSession.isActionable || liveReadOnly || busy === "quorum"} rows={2} maxLength={2000} placeholder="Informe a fonte ou fundamento" />
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-500">A configuração é opcional e deve refletir a regra e a fonte informadas pela administração.</p>
                      <Button onClick={() => void saveQuorum()} disabled={!selectedSession.isActionable || liveReadOnly || busy === "quorum"}>
                        {busy === "quorum" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Salvar quórum
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Tabs defaultValue="presenca">
                <TabsList className="grid h-auto w-full grid-cols-2 lg:grid-cols-4">
                  <TabsTrigger value="presenca">Presença atual</TabsTrigger>
                  <TabsTrigger value="justificativas">Justificativas</TabsTrigger>
                  <TabsTrigger value="historico">Histórico</TabsTrigger>
                  <TabsTrigger value="relatorios">Relatórios</TabsTrigger>
                </TabsList>

                <TabsContent value="presenca" className="mt-4 space-y-4">
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between gap-4">
                      <div><CardTitle className="text-base">Vereadores em exercício</CardTitle><CardDescription>Lista baseada em contas ativas com perfil vereador vinculadas à legislatura.</CardDescription></div>
                      {canRegisterOtherAttendance && <Button variant="outline" onClick={() => openMovementDialog(control.roster[0]?.userId ?? "")} disabled={!control.roster.length || !selectedSession.isActionable || liveReadOnly}>
                        Registrar ocorrência
                      </Button>}
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[660px] text-sm">
                          <thead className="border-y bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                            <tr><th className="px-5 py-3">Vereador</th><th className="px-5 py-3">Registro</th><th className="px-5 py-3">Origem</th><th className="px-5 py-3">Situação</th><th className="px-5 py-3 text-right">Ação</th></tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {control.roster.map((person) => (
                              <tr key={person.userId}>
                                <td className="px-5 py-3">
                                  <div className="flex items-center gap-3">
                                    {person.photoUrl ? <img src={person.photoUrl} alt="" className="h-9 w-9 rounded-full object-cover" /> : <UserCircle className="h-9 w-9 text-slate-400" aria-hidden="true" />}
                                    <div><p className="font-medium text-slate-900">{person.name}</p><p className="text-xs text-slate-500">{person.party || "Partido não informado"}</p></div>
                                  </div>
                                </td>
                                <td className="px-5 py-3 text-slate-700">{timeLabel(person.registeredAt)}</td>
                                <td className="px-5 py-3 text-slate-600">{person.source === "self" ? "Vereador" : person.source === "operator" ? person.lastActorName || "Operador" : "—"}</td>
                                <td className={`px-5 py-3 font-medium ${statusClass(person.currentStatus)}`}>{statusLabel(person.currentStatus)}</td>
                                <td className="px-5 py-3 text-right">
                                  {isCouncilor ? (
                                    person.userId === user?.id && control.currentCall &&
                                    !["present", "late", "return"].includes(person.currentStatus ?? "") ? (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => void sendAction("self-confirm", `/api/session-attendance/events/${selectedSession.id}/confirm`, { method: "POST" })}
                                        disabled={!selectedSession.isActionable || liveReadOnly || busy === "self-confirm"}
                                      >
                                        {busy === "self-confirm" && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                                        Confirmar minha presença
                                      </Button>
                                    ) : <span className="text-slate-400">—</span>
                                  ) : canRegisterOtherAttendance ? (
                                    <Button size="sm" variant="outline" onClick={() => openMovementDialog(person.userId)} disabled={!selectedSession.isActionable || liveReadOnly}>
                                      Registrar
                                    </Button>
                                  ) : <span className="text-slate-400">—</span>}
                                </td>
                              </tr>
                            ))}
                            {!control.roster.length && <tr><td colSpan={5} className="px-5 py-8 text-center text-slate-500">Nenhum vereador ativo vinculado a esta legislatura.</td></tr>}
                          </tbody>
                        </table>
                      </div>
                    </CardContent>
                  </Card>
                  {(control.canManageOperators || control.authorizedOperators.length > 0) && <Card>
                    <CardHeader><CardTitle className="text-base">Operadores autorizados</CardTitle><CardDescription>O administrador ou a Mesa vigente pode delegar a operação para contas ativas.</CardDescription></CardHeader>
                    <CardContent className="space-y-4">
                      {control.canManageOperators && <div className="flex flex-col gap-2 sm:flex-row">
                          <Select value={operatorId} onValueChange={setOperatorId} disabled={liveReadOnly}>
                            <SelectTrigger className="flex-1"><SelectValue placeholder="Selecione uma pessoa autorizada" /></SelectTrigger>
                            <SelectContent>{(candidatesQuery.data ?? []).filter((candidate) => !control.authorizedOperators.some((operator) => operator.userId === candidate.userId)).map((candidate) => <SelectItem key={candidate.userId} value={candidate.userId}>{candidate.name} · {candidate.role === "executive" ? "equipe" : "vereador"}</SelectItem>)}</SelectContent>
                          </Select>
                          <Button variant="outline" onClick={() => void addOperator()} disabled={liveReadOnly || !operatorId || busy === "operator"}>Autorizar operador</Button>
                        </div>}
                      {control.authorizedOperators.length ? (
                        <div className="flex flex-wrap gap-2">
                          {control.authorizedOperators.map((operator) => <Badge key={operator.userId} variant="secondary" className="gap-2 py-1.5">{operator.name}{control.canManageOperators && <button type="button" disabled={liveReadOnly} aria-label={`Revogar autorização de ${operator.name}`} onClick={() => void revokeOperator(operator.userId)} className="rounded-full hover:text-red-700 disabled:opacity-40"><X className="h-3 w-3" /></button>}</Badge>)}
                        </div>
                      ) : <p className="text-sm text-slate-500">Nenhum operador adicional autorizado.</p>}
                    </CardContent>
                  </Card>}
                </TabsContent>

                <TabsContent value="justificativas" className="mt-4">
                  <Card>
                    <CardHeader><CardTitle className="text-base">Justificativas de ausência</CardTitle><CardDescription>Anexos ficam privados e só podem ser abertos pelo vereador autor ou por operador autorizado.</CardDescription></CardHeader>
                    <CardContent className="space-y-4">
                      {control.justifications.length ? control.justifications.map((justification) => (
                        <JustificationRow
                          key={justification.id}
                          justification={justification}
                          eventId={selectedSession.id}
                          busy={busy === `decision-${justification.id}`}
                          readOnly={liveReadOnly}
                          onDecide={(decision, reason) => void decideJustification(justification.id, decision, reason)}
                        />
                      )) : <p className="rounded-lg border border-dashed p-6 text-center text-sm text-slate-500">Nenhuma justificativa registrada.</p>}
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="historico" className="mt-4">
                  <Card>
                    <CardHeader><CardTitle className="flex items-center gap-2 text-base"><History className="h-4 w-4" /> Histórico imutável de movimentações</CardTitle><CardDescription>Retificações adicionam um lançamento vinculado; o original nunca é apagado.</CardDescription></CardHeader>
                    <CardContent className="space-y-3">
                      {control.history.length ? control.history.map((entry) => (
                        <div key={entry.id} className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900">{entry.name} · {statusLabel(entry.movementType)}</p>
                            <p className="mt-1 text-xs text-slate-600">{new Date(entry.occurredAt).toLocaleString("pt-BR")} · {entry.source === "self" ? "Autoconfirmação" : `Registrado por ${entry.actorName}`}</p>
                            {entry.reason && <p className="mt-2 text-sm text-slate-700">{entry.reason}</p>}
                            {entry.correctsMovementId && <Badge variant="outline" className="mt-2">Retificação de registro anterior</Badge>}
                          </div>
                          {canRegisterOtherAttendance && <Button size="sm" variant="outline" disabled={liveReadOnly} onClick={() => { setCorrection(entry); setCorrectionDraft({ movementType: entry.movementType, occurredAt: "", reason: "" }); }}>
                            Retificar
                          </Button>}
                        </div>
                      )) : <p className="rounded-lg border border-dashed p-6 text-center text-sm text-slate-500">Nenhuma movimentação registrada.</p>}
                      {control.calls.length > 0 && <div className="mt-5 border-t pt-4"><h4 className="mb-3 font-medium text-slate-900">Chamadas anteriores</h4><div className="space-y-2">{control.calls.map((call) => <div key={call.id} className="flex flex-wrap justify-between gap-2 rounded-md bg-slate-50 px-3 py-2 text-sm"><span>{callOptions.find((option) => option.value === call.callType)?.label}</span><span className="text-slate-500">{timeLabel(call.openedAt)} – {timeLabel(call.closedAt)} · {call.openedByName}</span></div>)}</div></div>}
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="relatorios" className="mt-4 space-y-4">
                  <Card>
                    <CardHeader><CardTitle className="text-base">Relatório de frequência</CardTitle><CardDescription>Filtre por sessão, vereador, partido e período; exporte o resultado em CSV.</CardDescription></CardHeader>
                    <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <div className="space-y-1"><Label>Sessão</Label><Select value={reportEventId} onValueChange={setReportEventId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todas as sessões</SelectItem>{sessions.map((session) => <SelectItem key={session.id} value={String(session.id)}>{session.category} nº {session.eventNumber}</SelectItem>)}</SelectContent></Select></div>
                      <div className="space-y-1"><Label>Legislatura</Label><Select value={legislatureFilter} onValueChange={setLegislatureFilter}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todas</SelectItem>{(reportOptionsQuery.data?.legislatures ?? []).map((legislature) => <SelectItem key={legislature.id} value={String(legislature.id)}>{legislature.number}ª Legislatura</SelectItem>)}</SelectContent></Select></div>
                      <div className="space-y-1"><Label>Vereador</Label><Select value={personFilter} onValueChange={setPersonFilter}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos</SelectItem>{(reportOptionsQuery.data?.people ?? []).map((person) => <SelectItem key={person.userId} value={person.userId}>{person.name}</SelectItem>)}</SelectContent></Select></div>
                      <div className="space-y-1"><Label>Partido</Label><Select value={partyFilter} onValueChange={setPartyFilter}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos</SelectItem>{parties.map((party) => <SelectItem key={party} value={party}>{party}</SelectItem>)}</SelectContent></Select></div>
                      <div className="space-y-1"><Label htmlFor="attendance-start">De</Label><Input id="attendance-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></div>
                      <div className="space-y-1"><Label htmlFor="attendance-end">Até</Label><Input id="attendance-end" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="space-y-3 p-4">
                      <div className="flex items-center justify-between gap-3"><p className="text-sm text-slate-600">{reportQuery.data?.length ?? 0} movimentações encontradas</p><Button variant="outline" onClick={exportReport} disabled={!reportQuery.data?.length}><Download className="mr-2 h-4 w-4" /> Exportar frequência</Button></div>
                      <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-sm"><thead className="border-y bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Sessão</th><th className="px-3 py-2">Vereador</th><th className="px-3 py-2">Ocorrência</th><th className="px-3 py-2">Horário</th><th className="px-3 py-2">Origem</th></tr></thead><tbody className="divide-y">{(reportQuery.data ?? []).map((row) => <tr key={row.id ?? `${row.eventId}-${row.userId}-${row.occurredAt}`}><td className="px-3 py-2">{row.category} nº {row.eventNumber}<span className="block text-xs text-slate-500">{dateLabel(row.eventDate)}</span></td><td className="px-3 py-2">{row.name}<span className="block text-xs text-slate-500">{row.party || "Partido não informado"}</span></td><td className="px-3 py-2">{statusLabel(row.movementType)}</td><td className="px-3 py-2">{timeLabel(row.occurredAt)}</td><td className="px-3 py-2">{row.source === "self" ? "Vereador" : row.source === "operator" ? "Operador" : "Sem registro"}</td></tr>)}</tbody></table></div>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </>
          )}
        </>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Registrar ocorrência de presença</DialogTitle><DialogDescription>O lançamento ficará disponível no histórico da sessão.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2"><Label>Vereador</Label><Select value={recordDraft.userId} onValueChange={(value) => setRecordDraft((draft) => ({ ...draft, userId: value }))} disabled={liveReadOnly}><SelectTrigger><SelectValue placeholder="Selecione o vereador" /></SelectTrigger><SelectContent>{control?.roster.map((person) => <SelectItem key={person.userId} value={person.userId}>{person.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label>Ocorrência</Label><Select value={recordDraft.movementType} onValueChange={(value) => setRecordDraft((draft) => ({ ...draft, movementType: value as SessionAttendanceMovementType }))} disabled={liveReadOnly}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{movementOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label htmlFor="attendance-reason">Observação ou fundamento</Label><Textarea id="attendance-reason" value={recordDraft.reason} onChange={(event) => setRecordDraft((draft) => ({ ...draft, reason: event.target.value }))} disabled={liveReadOnly} maxLength={2000} placeholder="Opcional para registro; obrigatório quando a ocorrência exigir justificativa." /></div>
            <div className="space-y-2"><Label htmlFor="attendance-time">Data e horário do registro</Label><Input id="attendance-time" type="datetime-local" value={recordDraft.occurredAt ?? ""} onChange={(event) => setRecordDraft((draft) => ({ ...draft, occurredAt: event.target.value }))} disabled={liveReadOnly} /><p className="text-xs text-slate-500">Preenchidos automaticamente ao abrir; ajuste apenas se a ocorrência aconteceu em outro horário.</p></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button><Button onClick={() => void saveMovement()} disabled={liveReadOnly || !recordDraft.userId || busy === "movement"}>{busy === "movement" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar ocorrência</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(correction)} onOpenChange={(open) => !open && setCorrection(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Retificar movimentação</DialogTitle><DialogDescription>Será criado um novo lançamento ligado ao original. O registro anterior não será alterado.</DialogDescription></DialogHeader>
          {correction && <div className="space-y-4">
            <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-700">{correction.name} · {statusLabel(correction.movementType)} · {new Date(correction.occurredAt).toLocaleString("pt-BR")}</p>
            <div className="space-y-2"><Label>Informação correta</Label><Select value={correctionDraft.movementType} onValueChange={(value) => setCorrectionDraft((draft) => ({ ...draft, movementType: value as SessionAttendanceMovementType }))} disabled={liveReadOnly}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{movementOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2"><Label htmlFor="correction-reason">Fundamentação da retificação</Label><Textarea id="correction-reason" value={correctionDraft.reason} onChange={(event) => setCorrectionDraft((draft) => ({ ...draft, reason: event.target.value }))} disabled={liveReadOnly} minLength={5} maxLength={2000} /></div>
          </div>}
          <DialogFooter><Button variant="outline" onClick={() => setCorrection(null)}>Cancelar</Button><Button onClick={() => void saveCorrection()} disabled={liveReadOnly || correctionDraft.reason.trim().length < 5 || busy === "correction"}>Registrar retificação</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function JustificationRow({
  justification,
  eventId,
  busy,
  readOnly,
  onDecide,
}: {
  justification: SessionAttendanceControl["justifications"][number];
  eventId: number;
  busy: boolean;
  readOnly: boolean;
  onDecide: (decision: "approved" | "rejected", reason: string) => void;
}) {
  const [decisionReason, setDecisionReason] = useState("");
  return (
    <div className="rounded-lg border p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-slate-900">{justification.name}</p><Badge variant={justification.status === "pending" ? "outline" : justification.status === "approved" ? "secondary" : "destructive"}>{justification.status === "pending" ? "Pendente" : justification.status === "approved" ? "Deferida" : "Indeferida"}</Badge></div>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{justification.reason}</p>
          <p className="mt-2 text-xs text-slate-500">Enviada {new Date(justification.createdAt).toLocaleString("pt-BR")}{justification.deadlineAt ? ` · Prazo ${new Date(justification.deadlineAt).toLocaleDateString("pt-BR")}` : ""}</p>
          {justification.decisionReason && <p className="mt-2 text-sm text-slate-600">Fundamentação: {justification.decisionReason}</p>}
        </div>
        {justification.hasAttachment && <Button asChild size="sm" variant="outline"><a href={`/api/session-attendance/events/${eventId}/justifications/${justification.id}/file`}><FileText className="mr-2 h-4 w-4" /> Abrir anexo privado</a></Button>}
      </div>
      {justification.status === "pending" && <div className="mt-4 space-y-3 border-t pt-4">
        <Label htmlFor={`decision-${justification.id}`}>Fundamentação da análise</Label>
        <Textarea id={`decision-${justification.id}`} value={decisionReason} onChange={(event) => setDecisionReason(event.target.value)} disabled={readOnly} minLength={5} maxLength={2000} placeholder="Registre o motivo do deferimento ou indeferimento." />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => onDecide("rejected", decisionReason)} disabled={readOnly || busy || decisionReason.trim().length < 5}>Indeferir</Button>
          <Button onClick={() => onDecide("approved", decisionReason)} disabled={readOnly || busy || decisionReason.trim().length < 5}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Deferir</Button>
        </div>
      </div>}
    </div>
  );
}
