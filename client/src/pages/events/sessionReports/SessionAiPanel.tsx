import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, AudioLines, Check, Clock3, FileAudio2, History, RefreshCw, Save, ShieldAlert, Sparkles, Upload } from "lucide-react";
import type { SessionAiDraft, SessionAiWorkspace, SessionAudio } from "@shared/sessionAi";
import { MAX_SESSION_AUDIO_BYTES } from "@shared/sessionAi";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const acceptedTypes = new Set(["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/wave", "audio/ogg", "audio/flac", "audio/x-flac", "audio/mp4", "audio/x-m4a", "audio/webm"]);
const acceptedExtensions = /\.(mp3|wav|ogg|flac|m4a|webm)$/i;
const maxTranscriptLength = 180000;
const maxSummaryLength = 20000;

function dateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(date);
}

function sizeLabel(bytes: number) {
  return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MiB`;
}

async function responseError(response: Response) {
  const text = await response.text().catch(() => "");
  let message = text || response.statusText;
  try {
    const json = JSON.parse(text);
    message = json.message || json.error || message;
  } catch { /* Plain-text API errors are shown as returned. */ }
  return new Error(`${response.status}: ${message || "Falha na solicitação."}`);
}

async function uploadAudio(eventId: number, file: File): Promise<SessionAudio> {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch(`/api/session-reports/${eventId}/audio`, { method: "POST", body: form, credentials: "include" });
  if (!response.ok) throw await responseError(response);
  return response.json() as Promise<SessionAudio>;
}

async function postJson<T>(url: string, payload: unknown, method = "POST"): Promise<T> {
  const response = await apiRequest(method, url, payload);
  return response.json() as Promise<T>;
}

export function SessionAiPanel({ eventId }: { eventId: number }) {
  const queryKey = useMemo(() => ["/api/session-reports", eventId, "ai"] as const, [eventId]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const initializedRef = useRef(false);
  const [selectedAudioId, setSelectedAudioId] = useState<number | null>(null);
  const [selectedDraftId, setSelectedDraftId] = useState<number | null>(null);
  const [loadedDraft, setLoadedDraft] = useState<SessionAiDraft | null>(null);
  const [transcript, setTranscript] = useState("");
  const [summary, setSummary] = useState("");
  const [baseline, setBaseline] = useState({ transcript: "", summary: "" });
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [showOriginal, setShowOriginal] = useState(false);

  const workspaceQuery = useQuery<SessionAiWorkspace>({
    queryKey,
    queryFn: () => apiRequest<SessionAiWorkspace>(`/api/session-reports/${eventId}/ai`),
  });
  const workspace = workspaceQuery.data;
  const audioRecords = workspace?.audio ?? [];
  const drafts = workspace?.drafts ?? [];
  const currentDraft = loadedDraft;
  const serverDraft = drafts.find((draft) => draft.id === selectedDraftId) ?? null;
  const serverHasNewRevision = Boolean(serverDraft && loadedDraft && serverDraft.revision !== loadedDraft.revision);
  const currentAudio = audioRecords.find((audio) => audio.id === selectedAudioId) ?? null;
  const dirty = transcript !== baseline.transcript || summary !== baseline.summary;

  const uploadMutation = useMutation({
    mutationFn: (selectedFile: File) => uploadAudio(eventId, selectedFile),
    onSuccess: async (audio) => {
      setFile(null);
      setFileError("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setSelectedAudioId(audio.id);
      setSelectedDraftId(null);
      setLoadedDraft(null);
      setTranscript("");
      setSummary("");
      setBaseline({ transcript: "", summary: "" });
      setConsent(false);
      setFeedback(`Áudio “${audio.fileName}” enviado com sucesso.`);
      await queryClient.invalidateQueries({ queryKey });
    },
  });
  const generateMutation = useMutation({
    mutationFn: ({ audioId }: { audioId: number }) => postJson<SessionAiDraft>(`/api/session-reports/${eventId}/audio/${audioId}/generate`, { consent: true }),
    onSuccess: async (draft) => {
      setSelectedDraftId(draft.id);
      setLoadedDraft(draft);
      setSelectedAudioId(draft.audioId);
      setTranscript(draft.transcript);
      setSummary(draft.summary);
      setBaseline({ transcript: draft.transcript, summary: draft.summary });
      setConsent(false);
      setFeedback(`Rascunho IA #${draft.id} · revisão ${draft.revision} gerado. Revise antes de salvar ou marcar como revisado.`);
      await queryClient.invalidateQueries({ queryKey });
    },
  });
  const saveMutation = useMutation({
    mutationFn: ({ draft, reviewed, transcript: savedTranscript, summary: savedSummary }: { draft: SessionAiDraft; reviewed: boolean; transcript: string; summary: string }) =>
      postJson<SessionAiDraft>(`/api/session-reports/${eventId}/ai/${draft.id}`, {
        expectedRevision: draft.revision, transcript: savedTranscript.trim(), summary: savedSummary.trim(), reviewed,
      }, "PUT"),
    onSuccess: async (updated) => {
      setLoadedDraft(updated);
      setSelectedDraftId(updated.id);
      setTranscript(updated.transcript);
      setSummary(updated.summary);
      setBaseline({ transcript: updated.transcript, summary: updated.summary });
      setFeedback(updated.reviewedAt
        ? `Versão ${updated.revision} marcada como revisada por ${updated.reviewedBy || "usuário autorizado"} em ${dateTime(updated.reviewedAt)}.`
        : `Rascunho IA #${updated.id} · revisão ${updated.revision} salvo.`);
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  const uploadMutationPending = uploadMutation.isPending;
  const generateMutationPending = generateMutation.isPending;
  const saveMutationPending = saveMutation.isPending;
  const busy = uploadMutationPending || generateMutationPending || saveMutationPending;
  const validDraftText = Boolean(currentDraft && transcript.trim() && summary.trim() &&
    transcript.length <= maxTranscriptLength && summary.length <= maxSummaryLength);
  const canSave = Boolean(validDraftText && dirty);
  const canMarkReviewed = Boolean(validDraftText && (dirty || !currentDraft?.reviewedAt));

  // Keep API mutations expressed with the existing JSON helper while preserving the required PUT method.
  function saveDraft(reviewed: boolean) {
    if (!currentDraft || !(reviewed ? canMarkReviewed : canSave)) return;
    saveMutation.mutate({ draft: currentDraft, reviewed, transcript, summary });
  }

  useEffect(() => {
    if (!workspace || initializedRef.current) return;
    initializedRef.current = true;
    const firstDraft = [...workspace.drafts].sort((a, b) => b.revision - a.revision || b.id - a.id)[0];
    if (firstDraft) {
      setSelectedDraftId(firstDraft.id);
      setLoadedDraft(firstDraft);
      setSelectedAudioId(firstDraft.audioId);
      setTranscript(firstDraft.transcript);
      setSummary(firstDraft.summary);
      setBaseline({ transcript: firstDraft.transcript, summary: firstDraft.summary });
    } else if (workspace.audio.length) {
      setSelectedAudioId(workspace.audio[0].id);
    }
  }, [workspace]);

  const draftsByAudio = useMemo(() => {
    const map = new Map<number, SessionAiDraft[]>();
    for (const draft of drafts) map.set(draft.audioId, [...(map.get(draft.audioId) ?? []), draft]);
    map.forEach((versions) => versions.sort((a, b) => b.revision - a.revision || b.id - a.id));
    return map;
  }, [drafts]);

  function confirmDiscard() {
    if (!dirty) return true;
    if (!window.confirm("Há alterações locais não salvas. Descartar essas alterações?")) return false;
    setTranscript(baseline.transcript);
    setSummary(baseline.summary);
    return true;
  }

  function selectAudio(audio: SessionAudio) {
    if (busy || !confirmDiscard()) return;
    generateMutation.reset();
    saveMutation.reset();
    setSelectedAudioId(audio.id);
    const latest = draftsByAudio.get(audio.id)?.[0];
    setSelectedDraftId(latest?.id ?? null);
    setLoadedDraft(latest ?? null);
    setTranscript(latest?.transcript ?? "");
    setSummary(latest?.summary ?? "");
    setBaseline({ transcript: latest?.transcript ?? "", summary: latest?.summary ?? "" });
    setConsent(false);
    setFeedback("");
  }

  function selectDraft(draft: SessionAiDraft) {
    if (busy || !confirmDiscard()) return;
    generateMutation.reset();
    saveMutation.reset();
    setSelectedDraftId(draft.id);
    setLoadedDraft(draft);
    setSelectedAudioId(draft.audioId);
    setTranscript(draft.transcript);
    setSummary(draft.summary);
    setBaseline({ transcript: draft.transcript, summary: draft.summary });
    setFeedback("");
    setShowOriginal(false);
  }

  function chooseFile(candidate?: File) {
    setFileError("");
    if (!candidate) { setFile(null); return; }
    const validType = acceptedTypes.has(candidate.type.toLowerCase()) || acceptedExtensions.test(candidate.name);
    if (!validType) {
      setFile(null);
      setFileError("Formato não aceito. Selecione MP3, WAV, OGG, FLAC, M4A ou WebM.");
      return;
    }
    if (candidate.size > MAX_SESSION_AUDIO_BYTES) {
      setFile(null);
      setFileError(`O arquivo excede o limite de 12 MiB (${sizeLabel(candidate.size)}).`);
      return;
    }
    setFile(candidate);
  }

  async function reloadServerDraft() {
    if (!selectedDraftId || busy) return;
    const result = await workspaceQuery.refetch();
    if (result.isError || !result.data) {
      setFeedback(`Não foi possível recarregar a versão do servidor: ${(result.error as Error | null)?.message || "falha na consulta."}`);
      return;
    }
    const latest = result.data.drafts.find((draft) => draft.id === selectedDraftId);
    if (!latest) {
      setFeedback("Esta versão não está mais disponível no servidor. Atualize a lista de rascunhos.");
      return;
    }
    if (!confirmDiscard()) return;
    saveMutation.reset();
    setLoadedDraft(latest);
    setTranscript(latest.transcript);
    setSummary(latest.summary);
    setBaseline({ transcript: latest.transcript, summary: latest.summary });
    setFeedback(`Versão do servidor ${latest.revision} carregada. As alterações locais anteriores foram descartadas.`);
  }

  const saveConflict = saveMutation.isError && /409|conflit|revision|conflict/i.test((saveMutation.error as Error).message);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty && !busy) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const handleBeforeLeave = (event: Event) => {
      if (busy) {
        event.preventDefault();
        setFeedback("Há uma ação em andamento. Aguarde a conclusão antes de sair desta aba.");
        return;
      }
      if (dirty && !window.confirm("Há edições de áudio ou IA não salvas. Sair e descartá-las?")) event.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("session-ai-before-leave", handleBeforeLeave);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("session-ai-before-leave", handleBeforeLeave);
    };
  }, [busy, dirty]);

  if (workspaceQuery.isLoading) return <Card aria-label="Carregando espaço de áudio e IA"><CardContent className="space-y-3 p-5"><div className="h-5 w-48 animate-pulse rounded bg-emerald-100" /><div className="h-20 animate-pulse rounded bg-slate-100" /><div className="h-36 animate-pulse rounded bg-slate-100" /></CardContent></Card>;
  if (workspaceQuery.isError && !workspace) return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"><span className="flex items-center gap-2"><AlertCircle className="h-5 w-5" />Não foi possível carregar áudio e IA: {(workspaceQuery.error as Error).message}</span><Button variant="outline" onClick={() => void workspaceQuery.refetch()} disabled={workspaceQuery.isFetching}><RefreshCw className="mr-2 h-4 w-4" />Tentar novamente</Button></div>;

  return <div className="space-y-4">
    <div role="note" className="flex gap-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <p><strong>Rascunhos auxiliares, não oficiais.</strong> Presenças, votos, proclamações e horários vêm somente do banco de dados. Estes rascunhos não alteram fatos, não aprovam, assinam ou publicam documentos e não são inseridos automaticamente em atas ou minutas. Todo conteúdo continua identificado como gerado por IA, inclusive após revisão humana.</p>
    </div>

    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><CardTitle className="flex items-center gap-2 text-base"><AudioLines className="h-4 w-4 text-emerald-800" />Áudios da sessão e rascunhos</CardTitle><CardDescription>Envie trechos de áudio independentes. A transcrição e o resumo só são solicitados mediante ação explícita.</CardDescription></div>
          <Button variant="outline" size="sm" onClick={() => { void workspaceQuery.refetch(); }} disabled={workspaceQuery.isFetching || busy}><RefreshCw className={`mr-2 h-4 w-4 ${workspaceQuery.isFetching ? "animate-spin" : ""}`} />{workspaceQuery.isFetching ? "Atualizando…" : "Atualizar"}</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {workspaceQuery.isError && <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">A atualização falhou: {(workspaceQuery.error as Error).message}. Os dados já carregados continuam disponíveis.</div>}
        {feedback && <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">{feedback}</p>}
        <form className="grid gap-3 rounded-md border border-dashed border-emerald-300 bg-emerald-50/40 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end" onSubmit={(event) => { event.preventDefault(); if (file && !busy && confirmDiscard()) { uploadMutation.reset(); uploadMutation.mutate(file); } }}>
          <div className="space-y-1.5">
            <Label htmlFor="session-ai-audio">Adicionar trecho de áudio</Label>
            <input ref={fileInputRef} id="session-ai-audio" type="file" accept=".mp3,.wav,.ogg,.flac,.m4a,.webm,audio/*" onChange={(event) => chooseFile(event.target.files?.[0])} disabled={busy} aria-describedby="audio-file-help audio-file-error" className="block w-full rounded-md border border-input bg-background px-3 py-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-emerald-900" />
            <p id="audio-file-help" className="text-xs text-slate-600">MP3, WAV, OGG, FLAC, M4A ou WebM · até 12 MiB por arquivo.</p>
            {file && <p className="text-xs font-medium text-slate-700">Selecionado: {file.name} · {sizeLabel(file.size)}</p>}
            {fileError && <p id="audio-file-error" role="alert" className="text-sm text-rose-800">{fileError}</p>}
            {uploadMutation.isError && <p role="alert" className="text-sm text-rose-800">Falha no envio: {(uploadMutation.error as Error).message}</p>}
          </div>
          <Button type="submit" disabled={!file || busy}><Upload className="mr-2 h-4 w-4" />{uploadMutation.isPending ? "Enviando áudio…" : "Enviar áudio"}</Button>
        </form>
      </CardContent>
    </Card>

    {!audioRecords.length && <Card><CardContent className="flex gap-3 p-5 text-sm text-slate-600"><FileAudio2 className="h-5 w-5 shrink-0 text-emerald-800" /><p>Nenhum áudio foi enviado para esta sessão. Use o formulário acima para adicionar o primeiro trecho.</p></CardContent></Card>}

    {audioRecords.length > 0 && <div className="grid gap-4 xl:grid-cols-[minmax(240px,0.72fr)_minmax(0,1.65fr)]">
      <Card>
        <CardHeader><CardTitle className="text-base">Arquivos de áudio</CardTitle><CardDescription>{audioRecords.length} {audioRecords.length === 1 ? "trecho registrado" : "trechos registrados"}</CardDescription></CardHeader>
        <CardContent className="space-y-2">
          {audioRecords.map((audio) => <button key={audio.id} type="button" onClick={() => selectAudio(audio)} disabled={busy} aria-pressed={selectedAudioId === audio.id} className={`w-full rounded-md border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 ${selectedAudioId === audio.id ? "border-emerald-600 bg-emerald-50" : "border-slate-200 hover:bg-slate-50"}`}>
            <span className="flex items-start gap-2"><FileAudio2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800" /><span className="min-w-0 flex-1"><span className="block break-all text-sm font-medium text-slate-900">{audio.fileName}</span><span className="mt-1 block text-xs text-slate-600">{sizeLabel(audio.bytes)} · {dateTime(audio.createdAt)}</span></span></span>
            <span className="mt-2 flex flex-wrap gap-1.5">{audio.generating && <Badge variant="secondary">Geração em andamento</Badge>}<Badge variant="outline">{draftsByAudio.get(audio.id)?.length ?? 0} versões IA</Badge></span>
          </button>)}
        </CardContent>
      </Card>

      <div className="min-w-0 space-y-4">
        {currentAudio && <Card>
          <CardHeader className="pb-3"><CardTitle className="break-all text-base">{currentAudio.fileName}</CardTitle><CardDescription>Enviado por {currentAudio.createdBy} · {dateTime(currentAudio.createdAt)} · {sizeLabel(currentAudio.bytes)}</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <audio controls preload="none" className="w-full" aria-label={`Reproduzir áudio ${currentAudio.fileName}`} src={`/api/session-reports/${eventId}/audio/${currentAudio.id}`} />
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3">
              <div className="flex items-start gap-2">
                <Checkbox id="session-ai-consent" checked={consent} disabled={busy || currentAudio.generating} onCheckedChange={(checked) => setConsent(checked === true)} />
                <div className="space-y-1"><Label htmlFor="session-ai-consent" className="cursor-pointer text-sm leading-5">Autorizo o envio deste áudio ao Google Gemini para gerar transcrição e resumo.</Label><p className="text-xs leading-5 text-amber-950">O processamento é externo e pode gerar custos. A solicitação será feita somente ao pressionar o botão abaixo.</p></div>
              </div>
              <Button className="mt-3" size="sm" disabled={!consent || busy || currentAudio.generating} onClick={() => { if (confirmDiscard()) { generateMutation.reset(); generateMutation.mutate({ audioId: currentAudio.id }); } }}><Sparkles className="mr-2 h-4 w-4" />{generateMutation.isPending || currentAudio.generating ? "Geração em andamento…" : "Gerar transcrição e resumo"}</Button>
              {generateMutation.isError && <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"><span>Não foi possível gerar: {(generateMutation.error as Error).message}. Nenhuma nova tentativa será feita automaticamente.</span><Button variant="outline" size="sm" disabled={busy} onClick={() => void workspaceQuery.refetch()}>Atualizar status</Button></div>}
              {currentAudio.generating && <p role="status" className="mt-2 text-sm text-amber-950">O servidor informa que a geração deste áudio está em andamento. Atualize para conferir o resultado; não é necessário solicitar outra geração.</p>}
            </div>
          </CardContent>
        </Card>}

        {currentAudio && (draftsByAudio.get(currentAudio.id)?.length ?? 0) > 0 && <Card>
          <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><History className="h-4 w-4 text-emerald-800" />Versões do rascunho</CardTitle><CardDescription>Selecione uma versão para consultar ou continuar sua edição local.</CardDescription></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {draftsByAudio.get(currentAudio.id)?.map((draft) => <Button key={draft.id} size="sm" variant={selectedDraftId === draft.id ? "default" : "outline"} disabled={busy} aria-pressed={selectedDraftId === draft.id} onClick={() => selectDraft(draft)}>Rascunho #{draft.id} · revisão {draft.revision}{draft.reviewedAt ? " · revisada" : ""}</Button>)}
          </CardContent>
        </Card>}

        {currentDraft ? <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle className="text-base">Rascunho IA #{currentDraft.id} · revisão {currentDraft.revision}</CardTitle><CardDescription>Gerado por {currentDraft.createdBy} · {dateTime(currentDraft.createdAt)}</CardDescription></div><Badge variant="secondary">Gerado por IA</Badge></div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 rounded-md bg-slate-50 p-3 text-xs text-slate-700 sm:grid-cols-2">
              <p><strong>Provedor:</strong> {currentDraft.provider}</p><p><strong>Modelo:</strong> {currentDraft.model}</p>
              {currentDraft.reviewedAt && <p className="flex items-center gap-1.5 text-emerald-900 sm:col-span-2"><Check className="h-4 w-4" />Revisado por <strong>{currentDraft.reviewedBy || "usuário"}</strong> · {dateTime(currentDraft.reviewedAt)} · conteúdo ainda identificado como gerado por IA.</p>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">{dirty ? "Há edições locais não salvas." : `Revisão ${currentDraft.revision} carregada.`}</p>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setShowOriginal((value) => !value)}>{showOriginal ? "Ocultar conteúdo original" : "Ver conteúdo original gerado"}</Button>
            </div>
            {(serverHasNewRevision || saveConflict) && <div role="alert" className="flex flex-col gap-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between">
              <p><strong>Há uma versão mais recente no servidor.</strong> Sua edição continua vinculada à revisão {currentDraft.revision}; salvar enviará essa revisão esperada, evitando sobrescrever silenciosamente a alteração concorrente.{saveConflict ? " O servidor rejeitou a gravação por conflito. Suas alterações locais foram mantidas." : ""}</p>
              <Button size="sm" variant="outline" disabled={busy || workspaceQuery.isFetching} onClick={() => void reloadServerDraft()}>{workspaceQuery.isFetching ? "Recarregando…" : "Recarregar versão do servidor"}</Button>
            </div>}
            {showOriginal && <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="text-sm font-semibold">Conteúdo original preservado pelo sistema</p>
              <div><p className="mb-1 text-xs font-semibold text-slate-700">Transcrição original</p><p className="max-h-52 overflow-y-auto whitespace-pre-wrap text-sm text-slate-700">{currentDraft.originalTranscript}</p></div>
              <div><p className="mb-1 text-xs font-semibold text-slate-700">Resumo original</p><p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-sm text-slate-700">{currentDraft.originalSummary}</p></div>
            </div>}
            <div className="space-y-2"><Label htmlFor={`session-ai-transcript-${currentDraft.id}`}>Transcrição editável</Label><Textarea id={`session-ai-transcript-${currentDraft.id}`} value={transcript} onChange={(event) => setTranscript(event.target.value)} disabled={busy} maxLength={maxTranscriptLength} rows={10} className="min-h-52 resize-y leading-6" /><p className="text-right text-xs text-slate-500">{transcript.length.toLocaleString("pt-BR")} / {maxTranscriptLength.toLocaleString("pt-BR")}</p></div>
            <div className="space-y-2"><Label htmlFor={`session-ai-summary-${currentDraft.id}`}>Resumo editável</Label><Textarea id={`session-ai-summary-${currentDraft.id}`} value={summary} onChange={(event) => setSummary(event.target.value)} disabled={busy} maxLength={maxSummaryLength} rows={6} className="min-h-32 resize-y leading-6" /><p className="text-right text-xs text-slate-500">{summary.length.toLocaleString("pt-BR")} / {maxSummaryLength.toLocaleString("pt-BR")}</p></div>
            {(saveMutation.isError) && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">Não foi possível salvar: {(saveMutation.error as Error).message}. Suas edições locais foram mantidas.</p>}
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy || !canSave} onClick={() => saveDraft(false)}><Save className="mr-2 h-4 w-4" />{saveMutation.isPending ? "Salvando…" : "Salvar rascunho"}</Button>
              <Button variant="outline" disabled={busy || !canMarkReviewed} onClick={() => saveDraft(true)}><Check className="mr-2 h-4 w-4" />{dirty ? "Salvar e marcar como revisado" : "Marcar como revisado"}</Button>
              {currentDraft.reviewedAt && <span className="flex items-center gap-1 text-xs text-slate-600"><Clock3 className="h-3.5 w-3.5" />Revisão registrada em {dateTime(currentDraft.reviewedAt)}</span>}
            </div>
            <div className="border-t pt-3"><h4 className="mb-2 text-sm font-semibold text-slate-800">Histórico de revisão</h4>
              {currentDraft.history.length ? <ol className="space-y-2">{[...currentDraft.history].sort((a, b) => b.revision - a.revision || b.at.localeCompare(a.at)).map((entry, index) => <li key={`${entry.revision}-${entry.at}-${index}`} className="rounded border border-slate-200 p-3 text-xs text-slate-700"><p><strong>Versão {entry.revision}</strong> · {entry.actor} · {dateTime(entry.at)} · {entry.reviewed ? "marcada como revisada" : "rascunho salvo"}</p><p className="mt-1">Transcrição: {entry.transcript.length > 180 ? `${entry.transcript.slice(0, 180)}…` : entry.transcript}</p><p className="mt-1">Resumo: {entry.summary.length > 180 ? `${entry.summary.slice(0, 180)}…` : entry.summary}</p></li>)}</ol> : <p className="text-xs text-slate-600">Ainda não há registros de revisão.</p>}
            </div>
          </CardContent>
        </Card> : currentAudio && <Card><CardContent className="space-y-3 p-5 text-sm text-slate-600"><p>Este áudio ainda não possui rascunho. A geração depende de consentimento explícito e ação manual.</p></CardContent></Card>}
      </div>
    </div>}
  </div>;
}

