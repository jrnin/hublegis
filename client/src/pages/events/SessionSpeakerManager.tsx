import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, CalendarDays, Clock3, Download, Mic, Pause, Play, RefreshCw, WifiOff } from "lucide-react";
import type { SpeakerCommand, SpeakerRecord } from "@shared/sessionSpeakers";
import { MAX_SPEAKER_RECORDING_BYTES, speechContexts } from "@shared/sessionSpeakers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";

type Session = {
  event: { id: number; eventNumber: number; eventDate: string; eventTime: string; category: string; status: string; location: string; isActionable: boolean };
  agenda: { status: string; revision: number };
  runtime: { revision: number; currentItemId: string | null; speechRequestsOpen: boolean; activeSpeakerRequestId: string | null; timerStartedAt: string | null; timerElapsedSeconds: number; execution?: { status: string } | null };
  speakers?: Array<{ id: string; name: string; status: string; itemId: string | null }>;
};
type Snapshot = Session & {
  requests: SpeakerRecord[];
  eligibleCouncilors?: Array<{ id: string; name: string; photo: string | null }>;
  recordingsAvailable?: boolean;
  history: Array<{ id: string; action: string; details: Record<string, unknown>; created_at: string; operator: string }>;
  serverTime: string;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, credentials: "include", headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.message || `Falha na solicitação (${response.status}).`);
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }
  return data as T;
}

function formatDuration(value: number) {
  const seconds = Math.max(0, Math.floor(value));
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60].map((part) => String(part).padStart(2, "0")).join(":");
}
const actionLabels: Record<string, string> = {
  open_speech: "Inscrições abertas", close_speech: "Inscrições encerradas",
  grant_speaker: "Palavra concedida", assign_speaker: "Palavra atribuída diretamente pelo administrador",
  start_speaker: "Cronômetro iniciado",
  pause_speaker: "Fala pausada", extend_speaker: "Tempo prorrogado",
  finish_speaker: "Fala encerrada", cancel_speaker: "Inscrição ou fala cancelada",
  configure_speaker: "Contexto e duração configurados", reorder_speakers: "Fila reordenada",
  speaker_occurrence: "Ocorrência registrada", withdraw_speaker: "Inscrição retirada pelo vereador",
};
const statusLabels: Record<string, string> = {
  requested: "Aguardando", speaking: "Com a palavra", finished: "Encerrada", cancelled: "Cancelada",
};
function downloadSnapshot(snapshot: Snapshot) {
  const rows = [
    ["Tipo", "Orador", "Contexto", "Situação", "Início", "Fim", "Tempo decorrido", "Operador", "Detalhes"],
    ...snapshot.requests.map((r) => ["Inscrição", r.name, r.state.context ? speechContexts[r.state.context] : "", statusLabels[r.status] ?? r.status, r.state.startedAt ?? "", r.state.finishedAt ?? "", formatDuration(r.state.elapsedSeconds ?? 0), "", ""]),
    ...snapshot.history.map((h) => ["Histórico", "", "", actionLabels[h.action] ?? h.action, h.created_at, "", "", h.operator, JSON.stringify(h.details ?? {})]),
  ];
  const csv = `\uFEFF${rows.map((row) => row.map((cell) => {
    const value = String(cell);
    return `"${(/^[=+\-@\t\r]/.test(value) ? "'" + value : value).replace(/"/g, '""')}"`;
  }).join(";")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = `oradores-sessao-${snapshot.event.eventNumber}.csv`; anchor.click();
  URL.revokeObjectURL(url);
}

function SpeakerAvatar({ name, photo, className = "" }: { name: string; photo: string | null; className?: string }) {
  return photo
    ? <img src={photo} alt={`Foto de ${name}`} className={`rounded-full object-cover ${className}`} />
    : <span aria-label={name} className={`flex items-center justify-center rounded-full bg-[#dcebe3] font-semibold text-[#28634e] ${className}`}>{name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>;
}

export default function SessionSpeakerManager({ embeddedEventId, readOnly = false }: { embeddedEventId?: number; readOnly?: boolean } = {}) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [extendSeconds, setExtendSeconds] = useState("60");
  const [directCouncilorId, setDirectCouncilorId] = useState("");
  const [directContext, setDirectContext] = useState<keyof typeof speechContexts>("discussao");
  const [directDuration, setDirectDuration] = useState("300");
  const [configure, setConfigure] = useState<{ id: string; context: keyof typeof speechContexts; duration: string } | null>(null);
  const [recordThisSpeech, setRecordThisSpeech] = useState(false);
  const [recordingStatus, setRecordingStatus] = useState<"idle" | "recording" | "paused" | "uploading" | "failed">("idle");
  const [recordingNotice, setRecordingNotice] = useState("");
  const [pendingRecording, setPendingRecording] = useState<Blob | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingBytesRef = useRef(0);
  const recordingEventIdRef = useRef<number | null>(null);
  const recordingRequestIdRef = useRef<string | null>(null);
  const recordingMimeTypeRef = useRef("audio/webm");
  const recordingLimitReachedRef = useRef(false);
  const stopRecordingPromiseRef = useRef<Promise<void> | null>(null);
  const recordingUploadBusyRef = useRef(false);
  const lastActiveRequestIdRef = useRef<string | null>(null);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update); window.addEventListener("offline", update);
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); window.clearInterval(tick); };
  }, []);
  const sessionsQuery = useQuery({
    queryKey: ["session-speaker-events"],
    queryFn: async () => {
      const sessions = await requestJson<Session[]>("/api/session-speakers/sessions");
      return { sessions, serverTime: new Date().toISOString() };
    },
    refetchInterval: online ? 5000 : false, refetchOnWindowFocus: true,
  });
  const sessions = sessionsQuery.data?.sessions ?? [];
  const selected = embeddedEventId
    ? sessions.find((s) => s.event.id === embeddedEventId) ?? null
    : sessions.find((s) => s.event.id === selectedId) ?? sessions.find((s) => s.agenda.status === "execucao") ?? sessions[0] ?? null;
  useEffect(() => { if (selected && selectedId !== selected.event.id) setSelectedId(selected.event.id); }, [selected, selectedId]);
  const snapshotQuery = useQuery({
    queryKey: ["session-speakers", selected?.event.id],
    queryFn: () => requestJson<Snapshot>(`/api/session-speakers/events/${selected!.event.id}`),
    enabled: Boolean(selected), refetchInterval: online ? 5000 : false, refetchOnWindowFocus: true,
  });
  const snapshot = snapshotQuery.data;
  const eligibleCouncilors = snapshot?.eligibleCouncilors ?? [];
  useEffect(() => {
    if (!eligibleCouncilors.some((councilor) => councilor.id === directCouncilorId)) {
      setDirectCouncilorId(eligibleCouncilors[0]?.id ?? "");
    }
  }, [eligibleCouncilors, directCouncilorId]);
  const anchor = snapshot?.serverTime ? Date.parse(snapshot.serverTime) : sessionsQuery.data?.serverTime ? Date.parse(sessionsQuery.data.serverTime) : now;
  const receivedAt = useMemo(() => Date.now(), [snapshot?.serverTime, sessionsQuery.data?.serverTime]);
  const serverNow = anchor + Math.max(0, now - receivedAt);
  const queue = useMemo(() => (snapshot?.requests ?? []).filter((r) => r.status === "requested"), [snapshot?.requests]);
  const active = snapshot?.requests.find((r) => r.id === snapshot.runtime.activeSpeakerRequestId) ?? snapshot?.requests.find((r) => r.status === "speaking") ?? null;
  const elapsed = (record: SpeakerRecord) => (snapshot?.runtime.timerElapsedSeconds ?? record.state.elapsedSeconds ?? 0) +
    (snapshot?.runtime.timerStartedAt ? Math.max(0, Math.floor((serverNow - Date.parse(snapshot.runtime.timerStartedAt)) / 1000)) : 0);
  const remaining = active ? (active.state.durationSeconds ?? 300) - elapsed(active) : 0;
  const eventClosed = Boolean(selected && !["Aberto", "Andamento"].includes(selected.event.status));
  const executionReadOnly = readOnly || ["suspended", "finished"].includes(selected?.runtime.execution?.status ?? "");
  const canOperate = Boolean(online && !executionReadOnly && selected?.event.isActionable && selected.agenda.status === "execucao" && !eventClosed);

  async function send(action: SpeakerCommand["action"], extras: Record<string, unknown> = {}) {
    if (!snapshot || !selected || busy || !canOperate) return false;
    setBusy(true);
    try {
      await requestJson(`/api/session-speakers/events/${selected.event.id}/commands`, {
        method: "POST", body: JSON.stringify({ action, expectedRevision: snapshot.runtime.revision, ...extras }),
      });
      await snapshotQuery.refetch(); setReason("");
      return true;
    } catch (error) {
      const status = (error as Error & { status?: number }).status;
      toast({ title: "Comando não concluído", description: status === 409 ? "A sessão foi atualizada. O painel foi recarregado; confira o estado antes de repetir." : error instanceof Error ? error.message : "Tente novamente.", variant: "destructive" });
      await snapshotQuery.refetch();
      return false;
    } finally { setBusy(false); }
  }
  async function uploadRecordingBlob(blob: Blob, eventId: number, requestId: string) {
    recordingUploadBusyRef.current = true;
    setRecordingStatus("uploading");
    try {
      const form = new FormData();
      const extension = blob.type.toLowerCase().includes("mp4") ? "mp4" : blob.type.toLowerCase().includes("ogg") ? "ogg" : "webm";
      form.append("file", blob, `fala-${requestId}.${extension}`);
      const response = await fetch(`/api/session-speakers/events/${eventId}/requests/${requestId}/recording`, {
        method: "POST", body: form, credentials: "include",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.message || "Não foi possível salvar a gravação.");
      await snapshotQuery.refetch();
      setPendingRecording(null);
      setRecordingStatus("idle");
      setRecordingNotice(recordingLimitReachedRef.current
        ? "O limite de 20 MiB foi atingido; o trecho gravado foi salvo."
        : "Gravação salva no histórico da fala.");
      setRecordThisSpeech(false);
      recordingLimitReachedRef.current = false;
      recordingEventIdRef.current = null;
      recordingRequestIdRef.current = null;
      return true;
    } catch (error) {
      setPendingRecording(blob);
      setRecordingStatus("failed");
      setRecordingNotice(error instanceof Error ? error.message : "Falha ao salvar a gravação.");
      return false;
    } finally {
      recordingUploadBusyRef.current = false;
    }
  }
  function releaseRecordingStream() {
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    mediaRecorderRef.current = null;
  }
  function stopAndUploadRecording(): Promise<void> {
    if (stopRecordingPromiseRef.current) return stopRecordingPromiseRef.current;
    const recorder = mediaRecorderRef.current;
    const eventId = recordingEventIdRef.current;
    const requestId = recordingRequestIdRef.current;
    if (!recorder || eventId == null || !requestId) return Promise.resolve();
    const operation = new Promise<void>((resolve) => {
      const finalize = async () => {
        const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || recordingMimeTypeRef.current });
        recordingChunksRef.current = [];
        recordingBytesRef.current = 0;
        releaseRecordingStream();
        if (blob.size > 0) await uploadRecordingBlob(blob, eventId, requestId);
        else {
          setRecordingStatus("idle");
          setRecordingNotice("Nenhum áudio foi capturado nesta fala.");
          setRecordThisSpeech(false);
          recordingEventIdRef.current = null;
          recordingRequestIdRef.current = null;
        }
        resolve();
      };
      if (recorder.state === "inactive") {
        void finalize();
      } else {
        recorder.addEventListener("stop", () => { void finalize(); }, { once: true });
        recorder.stop();
      }
    });
    stopRecordingPromiseRef.current = operation;
    void operation.finally(() => { stopRecordingPromiseRef.current = null; });
    return operation;
  }
  async function prepareRecording(requestId: string, eventId: number) {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      throw new Error("Este navegador não oferece gravação de áudio.");
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaStreamRef.current = stream;
    const candidates = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];
    const mimeType = candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate));
    let recorder: MediaRecorder;
    try {
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch {
      releaseRecordingStream();
      throw new Error("O navegador não conseguiu iniciar a gravação deste microfone.");
    }
    const baseMime = (recorder.mimeType || mimeType || "audio/webm").split(";")[0].toLowerCase();
    if (!["audio/webm", "audio/ogg", "audio/mp4"].includes(baseMime)) {
      releaseRecordingStream();
      throw new Error("O navegador não oferece um formato de áudio compatível.");
    }
    mediaRecorderRef.current = recorder;
    recordingEventIdRef.current = eventId;
    recordingRequestIdRef.current = requestId;
    recordingMimeTypeRef.current = recorder.mimeType || mimeType || "audio/webm";
    recordingChunksRef.current = [];
    recordingBytesRef.current = 0;
    recordingLimitReachedRef.current = false;
    setRecordingNotice("");
    recorder.addEventListener("dataavailable", (event) => {
      if (!event.data.size) return;
      if (recordingBytesRef.current + event.data.size > MAX_SPEAKER_RECORDING_BYTES) {
        recordingLimitReachedRef.current = true;
        setRecordingNotice("Limite de 20 MiB atingido. O trecho já capturado será salvo; o cronômetro continuará sem gravar.");
        setRecordThisSpeech(false);
        if (recorder.state !== "inactive") void stopAndUploadRecording();
        return;
      }
      recordingChunksRef.current.push(event.data);
      recordingBytesRef.current += event.data.size;
    });
  }
  async function startSpeaker(requestId: string) {
    if (!selected) return;
    let prepared = false;
    if (recordThisSpeech && snapshot?.recordingsAvailable !== false && !mediaRecorderRef.current) {
      try {
        await prepareRecording(requestId, selected.event.id);
        prepared = true;
      } catch (error) {
        setRecordThisSpeech(false);
        toast({ title: "A fala começará sem gravação", description: error instanceof Error ? error.message : "Não foi possível acessar o microfone." });
      }
    }
    const started = await send("start_speaker", { requestId });
    if (!started) {
      if (prepared) releaseRecordingStream();
      return;
    }
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    try {
      if (recorder.state === "inactive") recorder.start(1000);
      else if (recorder.state === "paused") recorder.resume();
      setRecordingStatus("recording");
      setRecordingNotice("Gravação ativa pelo microfone autorizado neste computador.");
    } catch {
      releaseRecordingStream();
      setRecordThisSpeech(false);
      setRecordingStatus("idle");
      toast({ title: "A fala começou sem gravação", description: "O cronômetro foi iniciado, mas o navegador não conseguiu começar a gravar." });
    }
  }
  async function pauseSpeaker(requestId: string) {
    if (!await send("pause_speaker", { requestId })) return;
    const recorder = mediaRecorderRef.current;
    if (recorder?.state === "recording") recorder.pause();
    if (recorder) setRecordingStatus("paused");
  }
  async function finishSpeaker(requestId: string, action: "finish_speaker" | "cancel_speaker" = "finish_speaker", extras: Record<string, unknown> = {}) {
    if (!await send(action, { requestId, ...extras })) return;
    if (mediaRecorderRef.current) await stopAndUploadRecording();
    else setRecordThisSpeech(false);
    setRecordThisSpeech(false);
  }
  async function retryRecordingUpload() {
    const blob = pendingRecording;
    const eventId = recordingEventIdRef.current;
    const requestId = recordingRequestIdRef.current;
    if (!blob || eventId == null || !requestId || recordingUploadBusyRef.current) return;
    await uploadRecordingBlob(blob, eventId, requestId);
  }
  useEffect(() => {
    if (snapshot?.recordingsAvailable === false) setRecordThisSpeech(false);
  }, [snapshot?.recordingsAvailable]);
  useEffect(() => {
    if (lastActiveRequestIdRef.current !== (active?.id ?? null)) {
      if (!mediaRecorderRef.current) setRecordThisSpeech(false);
      lastActiveRequestIdRef.current = active?.id ?? null;
    }
  }, [active?.id]);
  useEffect(() => {
    const recorder = mediaRecorderRef.current;
    const requestId = recordingRequestIdRef.current;
    if (!recorder || !requestId) return;
    if (active?.id !== requestId) {
      void stopAndUploadRecording();
      return;
    }
    if (snapshot?.runtime.timerStartedAt && recorder.state === "paused") recorder.resume();
    else if (!snapshot?.runtime.timerStartedAt && recorder.state === "recording") recorder.pause();
  }, [active?.id, snapshot?.runtime.timerStartedAt]);
  useEffect(() => {
    const preventClose = (event: BeforeUnloadEvent) => {
      if (mediaRecorderRef.current || pendingRecording) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", preventClose);
    return () => {
      window.removeEventListener("beforeunload", preventClose);
      void stopAndUploadRecording();
    };
  }, [pendingRecording]);
  async function reorder(index: number, direction: -1 | 1) {
    if (reason.trim().length < 3) { toast({ title: "Justificativa necessária", description: "Informe o motivo da alteração da fila.", variant: "destructive" }); return; }
    const next = [...queue]; const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    await send("reorder_speakers", { requestIds: next.map((r) => r.id), reason: reason.trim() });
  }
  async function toggleSpeechRequests() {
    if (!snapshot || !selected || !canOperate || busy) return;
    setBusy(true);
    try {
      await requestJson(`/api/councilor-panel/control/events/${selected.event.id}/commands`, {
        method: "POST",
        body: JSON.stringify({ action: snapshot.runtime.speechRequestsOpen ? "close_speech" : "open_speech", expectedRevision: snapshot.runtime.revision }),
      });
      await snapshotQuery.refetch();
    } catch (error) {
      toast({ title: "Não foi possível atualizar as inscrições", description: error instanceof Error ? error.message : "Atualize e tente novamente.", variant: "destructive" });
      await snapshotQuery.refetch();
    } finally {
      setBusy(false);
    }
  }
  function assignDirectly() {
    const durationSeconds = Number(directDuration);
    if (!directCouncilorId) {
      toast({ title: "Selecione um vereador", description: "Escolha quem receberá a palavra.", variant: "destructive" });
      return;
    }
    if (!Number.isInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > 14400) {
      toast({ title: "Duração inválida", description: "Informe um tempo entre 1 e 14.400 segundos.", variant: "destructive" });
      return;
    }
    void send("assign_speaker", { councilorId: directCouncilorId, context: directContext, durationSeconds });
  }
  const error = sessionsQuery.error ?? snapshotQuery.error;
  if (sessionsQuery.isLoading) return <div className="space-y-4"><div className="h-8 w-56 animate-pulse rounded bg-slate-200" /><div className="h-36 animate-pulse rounded-xl bg-slate-100" /><div className="h-64 animate-pulse rounded-xl bg-slate-100" /></div>;
  return (
    <section className="space-y-5 pb-10">
      <header className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="flex items-center gap-2 text-sm font-medium text-emerald-800"><Mic className="h-4 w-4" /> Gestão de Sessões</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">Gestão de Oradores</h1><p className="mt-2 text-sm text-slate-600">Inscrições, tempos de fala e registro de ocorrências em um só lugar.</p></div>
        {snapshot && <Button variant="outline" onClick={() => downloadSnapshot(snapshot)}><Download className="mr-2 h-4 w-4" /> Exportar para ata</Button>}
      </header>
      {!online && <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"><WifiOff className="h-4 w-4" /> Sem conexão. Os comandos estão desativados até a reconexão.</div>}
      {error && <Card className="border-amber-200"><CardContent className="flex items-center justify-between gap-4 p-4"><p className="text-sm text-slate-700">{error instanceof Error ? error.message : "Falha ao atualizar os dados."} A atualização automática tentará novamente.</p><Button variant="outline" onClick={() => { void sessionsQuery.refetch(); void snapshotQuery.refetch(); }}><RefreshCw className="mr-2 h-4 w-4" /> Atualizar</Button></CardContent></Card>}
      {!sessions.length ? <Card><CardContent className="p-6 text-sm text-slate-600">Não há sessões com pauta publicada ou em execução disponíveis para gestão de oradores.</CardContent></Card> : selected && <>
        {!embeddedEventId && <Card><CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-emerald-800"><CalendarDays className="h-4 w-4" /> Sessão selecionada</p><h2 className="mt-1 text-xl font-bold text-slate-950">{selected.event.category} nº {selected.event.eventNumber}</h2><p className="mt-1 text-sm text-slate-600">{selected.event.eventDate.slice(0, 10).split("-").reverse().join("/")} · {selected.event.location}</p></div>
          <div className="flex flex-wrap items-center gap-3"><Badge variant="outline">{selected.agenda.status === "execucao" ? "Em execução" : selected.agenda.status}</Badge><Select value={String(selected.event.id)} onValueChange={(v) => setSelectedId(Number(v))}><SelectTrigger className="w-[220px]"><SelectValue /></SelectTrigger><SelectContent>{sessions.map((s) => <SelectItem key={s.event.id} value={String(s.event.id)}>{s.event.category} nº {s.event.eventNumber}</SelectItem>)}</SelectContent></Select><Button variant="outline" size="icon" onClick={() => void snapshotQuery.refetch()} aria-label="Atualizar fila"><RefreshCw className="h-4 w-4" /></Button></div>
        </CardContent></Card>}
        {!selected.event.isActionable && <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">Sessão passada: registros disponíveis para consulta, sem comandos ao vivo.</p>}
        {executionReadOnly && <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">Os trabalhos estão suspensos ou encerrados. Os controles de oradores estão somente para consulta.</p>}
        {selected.agenda.status !== "execucao" && <p className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-950">Os comandos ao vivo serão habilitados quando a pauta estiver em execução.</p>}
        {snapshot?.recordingsAvailable === false && <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">A gravação opcional ainda não está configurada neste ambiente. Os demais controles de oradores continuam disponíveis.</p>}
        {recordingNotice && <div role="status" className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${recordingStatus === "failed" ? "border-rose-300 bg-rose-50 text-rose-950" : "border-emerald-200 bg-emerald-50 text-emerald-950"}`}><span>{recordingStatus === "uploading" ? "Salvando a gravação no armazenamento seguro…" : recordingNotice}</span>{pendingRecording && <Button size="sm" variant="outline" disabled={recordingUploadBusyRef.current} onClick={() => void retryRecordingUpload()}>Tentar enviar novamente</Button>}</div>}
        {snapshotQuery.isLoading && <div className="h-40 animate-pulse rounded-xl bg-slate-100" />}
        {snapshot && <>
          <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
            <Card className="overflow-hidden border-[#c7d9d1]">
              <CardHeader className="bg-[#edf4f0]"><CardTitle className="text-base">Orador com a palavra</CardTitle><CardDescription>Controle de fala e tempo restante, sincronizado com o servidor.</CardDescription></CardHeader>
              <CardContent className="p-5">
                {active ? <div className="grid gap-5 sm:grid-cols-[auto_1fr] sm:items-center">
                  <SpeakerAvatar name={active.name} photo={active.photo} className="h-24 w-24 text-2xl" />
                  <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">{active.state.context ? speechContexts[active.state.context] : "Contexto não definido"}</p><h3 className="mt-1 text-2xl font-bold text-slate-950">{active.name}</h3><p className="mt-1 text-sm text-slate-600">Tempo previsto {formatDuration(active.state.durationSeconds ?? 300)}</p></div>
                  <div className={`rounded-xl border px-4 py-5 text-center sm:col-span-2 ${remaining <= 0 ? "border-rose-200 bg-rose-50" : "border-slate-200 bg-slate-50"}`}><p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{remaining < 0 ? "Tempo excedido" : "Tempo restante"}</p><p className="mt-2 font-mono text-5xl font-semibold tabular-nums tracking-tight text-slate-950">{formatDuration(Math.abs(remaining))}</p><p className="mt-2 text-xs text-slate-500">{snapshot.runtime.timerStartedAt ? "Cronômetro em andamento" : "Cronômetro pausado"}</p></div>
                   <div className="rounded-lg border border-slate-200 bg-white p-3 sm:col-span-2">
                     <label className="flex items-start gap-2 text-sm font-medium text-slate-800">
                       <input
                         type="checkbox"
                         className="mt-1"
                         checked={recordThisSpeech}
                         disabled={!canOperate || busy || snapshot.recordingsAvailable === false || recordingStatus !== "idle" || Boolean(snapshot.runtime.timerStartedAt)}
                         onChange={(event) => { setRecordThisSpeech(event.target.checked); setRecordingNotice(""); }}
                       />
                       <span>Gravar esta fala (opcional)<span className="mt-1 block text-xs font-normal leading-5 text-slate-600">A gravação começa ao iniciar o cronômetro e é salva ao encerrar a fala. O navegador pedirá acesso ao microfone; avise os participantes antes de gravar.</span></span>
                     </label>
                     {recordingStatus === "recording" && <p className="mt-2 text-xs font-semibold text-rose-700">Gravando pelo microfone deste computador · máximo de 20 MiB.</p>}
                     {recordingStatus === "paused" && <p className="mt-2 text-xs text-amber-800">Gravação pausada; será salva ao encerrar a fala.</p>}
                   </div>
                  <div className="flex flex-wrap gap-2 sm:col-span-2">
                     {snapshot.runtime.timerStartedAt ? <Button variant="outline" disabled={!canOperate || busy} onClick={() => void pauseSpeaker(active.id)}><Pause className="mr-2 h-4 w-4" /> Pausar</Button> : <Button disabled={!canOperate || busy} onClick={() => void startSpeaker(active.id)}><Play className="mr-2 h-4 w-4" /> Iniciar / retomar</Button>}
                    <div className="flex min-w-[230px] flex-1 gap-2"><Input aria-label="Segundos para prorrogar" type="number" min="1" max="7200" value={extendSeconds} disabled={executionReadOnly} onChange={(e) => setExtendSeconds(e.target.value)} /><Button variant="outline" disabled={!canOperate || busy || Number(extendSeconds) < 1} onClick={() => { if (reason.trim().length < 3) { toast({ title: "Justificativa necessária", description: "Informe o motivo da prorrogação.", variant: "destructive" }); return; } void send("extend_speaker", { requestId: active.id, seconds: Number(extendSeconds), reason: reason.trim() }); }}>Prorrogar</Button></div>
                     <Button variant="destructive" disabled={!canOperate || busy} onClick={() => void finishSpeaker(active.id)}>Encerrar fala</Button>
                     <Button variant="ghost" disabled={!canOperate || busy} onClick={() => { if (reason.trim().length < 3) { toast({ title: "Justificativa necessária", description: "Informe o motivo do cancelamento.", variant: "destructive" }); return; } void finishSpeaker(active.id, "cancel_speaker", { reason: reason.trim() }); }}>Cancelar fala</Button>
                  </div>
                  <div className="sm:col-span-2"><Label htmlFor="speaker-reason">Justificativa de prorrogação, cancelamento ou reordenação</Label><Textarea id="speaker-reason" className="mt-1" value={reason} disabled={executionReadOnly} onChange={(e) => setReason(e.target.value)} placeholder="Registre o motivo (mínimo de 3 caracteres)." /></div>
                </div> : <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center"><Mic className="mx-auto h-8 w-8 text-slate-400" /><p className="mt-3 font-semibold text-slate-800">Nenhum orador está com a palavra</p><p className="mt-1 text-sm text-slate-600">Conceda a palavra a uma inscrição na fila para iniciar o controle.</p></div>}
              </CardContent>
            </Card>
          <Card><CardHeader><CardTitle className="text-base">Fila de inscrições</CardTitle><CardDescription>{queue.length} {queue.length === 1 ? "orador aguardando" : "oradores aguardando"} · Configure contexto e tempo antes de conceder.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
                  <div><p className="text-sm font-semibold text-slate-800">Inscrições {snapshot.runtime.speechRequestsOpen ? "abertas" : "fechadas"}</p><p className="text-xs text-slate-500">Controle da entrada de novos pedidos de palavra.</p></div>
                  <Button variant={snapshot.runtime.speechRequestsOpen ? "destructive" : "outline"} disabled={!canOperate || busy || (snapshot.runtime.speechRequestsOpen && Boolean(snapshot.runtime.activeSpeakerRequestId))} onClick={() => void toggleSpeechRequests()}>{snapshot.runtime.speechRequestsOpen ? "Encerrar inscrições" : "Abrir inscrições"}</Button>
                </div>
                {user?.role === "admin" && <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/50 p-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Concessão direta do administrador</p>
                    <p className="mt-1 text-xs leading-5 text-slate-600">Escolha um vereador para conceder a palavra sem pedido prévio. O cronômetro ficará pausado até ser iniciado.</p>
                  </div>
                  {eligibleCouncilors.length ? <>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="direct-speaker-councilor">Vereador</Label>
                        <Select value={directCouncilorId || undefined} onValueChange={setDirectCouncilorId}>
                          <SelectTrigger id="direct-speaker-councilor" className="mt-1"><SelectValue placeholder="Selecione um vereador" /></SelectTrigger>
                          <SelectContent>{eligibleCouncilors.map((councilor) => <SelectItem key={councilor.id} value={councilor.id}>{councilor.name}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="direct-speaker-context">Contexto da fala</Label>
                        <Select value={directContext} onValueChange={(value) => setDirectContext(value as keyof typeof speechContexts)}>
                          <SelectTrigger id="direct-speaker-context" className="mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>{Object.entries(speechContexts).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                      <div className="sm:w-48">
                        <Label htmlFor="direct-speaker-duration">Duração em segundos</Label>
                        <Input id="direct-speaker-duration" className="mt-1" type="number" min="1" max="14400" value={directDuration} onChange={(event) => setDirectDuration(event.target.value)} />
                      </div>
                      <Button disabled={!canOperate || busy || Boolean(snapshot.runtime.activeSpeakerRequestId) || !directCouncilorId} onClick={assignDirectly}>
                        <Mic className="mr-2 h-4 w-4" /> Conceder palavra diretamente
                      </Button>
                    </div>
                  </> : <p className="text-sm text-slate-600">Não há vereadores ativos vinculados à legislatura desta sessão.</p>}
                </div>}
                <div><Label htmlFor="queue-reason">Justificativa para reordenar ou cancelar inscrição</Label><Textarea id="queue-reason" className="mt-1" value={reason} disabled={executionReadOnly} onChange={(e) => setReason(e.target.value)} placeholder="Informe o motivo (mínimo de 3 caracteres)." /></div>
                {queue.length ? queue.map((record, index) => <div key={record.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center gap-3"><SpeakerAvatar name={record.name} photo={record.photo} className="h-10 w-10 text-sm" /><div className="min-w-0 flex-1"><p className="truncate font-semibold text-slate-900">{record.name}</p><p className="text-xs text-slate-500">{record.state.context ? speechContexts[record.state.context] : "Contexto pendente"} · {formatDuration(record.state.durationSeconds ?? 300)}</p></div><span className="text-xs font-semibold text-slate-400">#{index + 1}</span></div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" disabled={!canOperate || busy} onClick={() => setConfigure({ id: record.id, context: record.state.context ?? "discussao", duration: String(record.state.durationSeconds ?? 300) })}>Contexto e tempo</Button>
                    <Button size="sm" disabled={!canOperate || busy || !snapshot.runtime.speechRequestsOpen || Boolean(snapshot.runtime.activeSpeakerRequestId) || record.itemId !== snapshot.runtime.currentItemId} onClick={() => void send("grant_speaker", { requestId: record.id })}><Mic className="mr-2 h-4 w-4" /> Conceder</Button>
                    <Button size="icon" variant="ghost" aria-label="Mover inscrição para cima" disabled={!canOperate || busy || index === 0} onClick={() => void reorder(index, -1)}><ArrowUp className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label="Mover inscrição para baixo" disabled={!canOperate || busy || index === queue.length - 1} onClick={() => void reorder(index, 1)}><ArrowDown className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" disabled={!canOperate || busy || reason.trim().length < 3} onClick={() => void send("cancel_speaker", { requestId: record.id, reason: reason.trim() })}>Cancelar inscrição</Button>
                  </div>
                </div>) : <div className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center"><p className="font-medium text-slate-700">A fila está vazia</p><p className="mt-1 text-sm text-slate-500">As novas inscrições aparecerão aqui.</p></div>}
                {Boolean(queue.length) && <p className="text-xs leading-5 text-slate-500">A concessão fica disponível quando inscrições estão abertas e o item da inscrição é o item atual da pauta.</p>}
              </CardContent>
            </Card>
          </div>
          <Card><CardHeader><CardTitle className="text-base">Histórico e ocorrências</CardTitle><CardDescription>Registro de comandos e tempos efetivamente registrados pela sessão.</CardDescription></CardHeader><CardContent>
            {active && <div className="mb-4 flex flex-wrap items-center gap-2"><Button variant="outline" disabled={!canOperate || busy} onClick={() => { if (reason.trim().length < 3) { toast({ title: "Justificativa necessária", description: "Descreva a ocorrência.", variant: "destructive" }); return; } void send("speaker_occurrence", { requestId: active.id, reason: reason.trim() }); }}>Registrar ocorrência da fala ativa</Button></div>}
            {snapshot.history.length ? <div className="space-y-2">{[...snapshot.history].reverse().map((item) => <div key={item.id} className="flex flex-col gap-1 border-l-2 border-emerald-300 py-2 pl-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="font-medium text-slate-800">{actionLabels[item.action] ?? "Registro de oradores"}</p><p className="text-sm text-slate-700">{snapshot.requests.find(r => r.id === item.details?.requestId)?.name}</p><p className="text-xs text-slate-500">{item.operator} · {new Date(item.created_at).toLocaleString("pt-BR")}</p>{item.details && <p className="mt-1 break-words text-xs text-slate-600">{String(item.details.reason ?? "")}</p>}</div><Badge variant="outline">{item.action === "speaker_occurrence" ? "Ocorrência" : "Registro"}</Badge></div>)}</div> : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">Ainda não há eventos de oradores registrados nesta sessão.</p>}
          </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Falas encerradas</CardTitle><CardDescription>Tempos e horários efetivos disponíveis para conferência.</CardDescription></CardHeader><CardContent className="space-y-2">
             {snapshot.requests.filter((r) => r.status === "finished" || r.status === "cancelled").length ? snapshot.requests.filter((r) => r.status === "finished" || r.status === "cancelled").map((r) => <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"><div className="flex items-center gap-3"><SpeakerAvatar name={r.name} photo={r.photo} className="h-9 w-9 text-xs" /><div><p className="font-semibold text-slate-800">{r.name}</p><p className="text-xs text-slate-500">Início: {r.state.startedAt ? new Date(r.state.startedAt).toLocaleTimeString("pt-BR") : "não iniciado"} · Fim: {r.state.finishedAt ? new Date(r.state.finishedAt).toLocaleTimeString("pt-BR") : "—"}</p></div></div><div className="text-right"><Badge variant="outline">{r.status === "finished" ? "Encerrada" : "Cancelada"}</Badge><p className="mt-1 flex items-center justify-end gap-1 font-mono text-sm"><Clock3 className="h-3 w-3" />{formatDuration(r.state.elapsedSeconds ?? 0)}</p></div>{r.recording && <div className="w-full"><p className="mb-1 text-xs text-slate-500">Áudio da fala · {(r.recording.bytes / (1024 * 1024)).toFixed(1)} MiB</p><audio controls preload="none" className="h-10 w-full" aria-label={`Reproduzir fala de ${r.name}`} src={`/api/session-speakers/events/${selected.event.id}/requests/${r.id}/recording`} /></div>}</div>) : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">Nenhuma fala encerrada nesta sessão.</p>}
          </CardContent></Card>
        </>}
      </>}
      {configure && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="configure-title"><Card className="w-full max-w-md"><CardHeader><CardTitle id="configure-title">Configurar inscrição</CardTitle><CardDescription>Contexto e duração podem ser alterados somente enquanto aguarda.</CardDescription></CardHeader><CardContent className="space-y-4">
        <div><Label>Contexto da fala</Label><Select value={configure.context} onValueChange={(context) => setConfigure({ ...configure, context: context as keyof typeof speechContexts })} disabled={executionReadOnly}><SelectTrigger className="mt-1"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(speechContexts).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select></div>
        <div><Label htmlFor="speaker-duration">Duração em segundos</Label><Input id="speaker-duration" className="mt-1" type="number" min="1" max="14400" value={configure.duration} disabled={executionReadOnly} onChange={(e) => setConfigure({ ...configure, duration: e.target.value })} /></div>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setConfigure(null)}>Voltar</Button><Button disabled={busy || !canOperate || Number(configure.duration) < 1 || Number(configure.duration) > 14400} onClick={async () => { await send("configure_speaker", { requestId: configure.id, context: configure.context, durationSeconds: Number(configure.duration) }); setConfigure(null); }}>Salvar configuração</Button></div>
      </CardContent></Card></div>}
    </section>
  );
}
