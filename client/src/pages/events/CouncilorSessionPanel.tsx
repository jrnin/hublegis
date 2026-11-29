import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  Clock3,
  Download,
  FileText,
  Filter,
  Loader2,
  Mic,
  Search,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import type { SessionAgendaSection } from "@shared/sessionAgendas";
import type { SessionPanelFile, SessionPanelVoteReceipt } from "@shared/councilorPanel";
import type { BallotChoice } from "@shared/sessionElectronicVoting";
import { votingPhaseLabels } from "@shared/sessionVoting";
import type { VotingState } from "@shared/sessionVoting";
import type { ExecutionState } from "@shared/sessionExecution";
import { speechContexts } from "@shared/sessionSpeakers";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { generateSessionAgendaPdf } from "./sessionAgendaPdf";
import type { AgendaActivityOption, AgendaDocumentOption, AgendaEventOption } from "./sessionAgendaTypes";
import logoPath from "@assets/logo-camara-urania.png";

type Item = SessionAgendaSection["items"][number] & {
  sectionTitle: string;
  activity: {
    id: number;
    activityNumber: number;
    activityType: string;
    exercise: string;
    description: string;
    authors: string[];
    fileName: string | null;
    hasFile: boolean;
    downloadUrl: string | null;
    viewUrl: string | null;
    documents: SessionPanelFile[];
  } | null;
  document: SessionPanelFile | null;
  documentVersions: SessionPanelFile[];
};

type Session = {
  event: AgendaEventOption & { legislatureId: number; isActionable: boolean };
  agenda: {
    id: number;
    status: string;
    revision: number;
    sections: Array<Omit<SessionAgendaSection, "items"> & { items: Item[] }>;
    publishedDocument: SessionPanelFile | null;
  };
  runtime: {
    execution?: Pick<ExecutionState, "status" | "startedAt" | "endedAt" | "suspendedAt" | "suspendedSeconds"> | null;
    votingState?: VotingState | null;
    revision: number;
    currentItemId: string | null;
    attendanceCallOpen: boolean;
    speechRequestsOpen: boolean;
    activeSpeakerRequestId: string | null;
    activeVotingRound: { id: string; sequence: number; itemId: string } | null;
    timerStartedAt: string | null;
    timerElapsedSeconds: number;
    updatedAt: string | null;
  };
  attendance: { status: string; registeredAt: string | null } | null;
  activeRound: {
    eligible: boolean;
    id: string;
    sequence: number;
    itemId: string;
    ownVote: { id: string; choice: BallotChoice; receivedAt: string; voteRevision?: number; source?: "electronic" | "manual" } | null;
  } | null;
  ownSpeakerRequest: { id: string; status: string; itemId: string | null } | null;
};

type PanelResponse = {
  sessions: Session[];
  history: Array<{
    id: string;
    eventId: number;
    eventNumber: number;
    eventDate: string;
    itemId: string;
    itemTitle: string;
    roundSequence: number;
    choice: BallotChoice;
    receivedAt: string;
  }>;
  serverTime: string;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.message || `Falha na solicitação (${response.status}).`);
    (error as any).status = response.status;
    throw error;
  }
  return data as T;
}

function formatDate(value: string) {
  const date = value.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : date;
}

function formatTime(value: string | null | undefined) {
  if (!value) return "—";
  return value.slice(0, 5);
}

function itemTitle(item: Item) {
  if (item.title.trim()) return item.title.trim();
  if (item.activity) return item.activity.description;
  if (item.document) return `${item.document.documentType} nº ${item.document.documentNumber}`;
  return "Item avulso";
}

function allItems(session: Session) {
  return session.agenda.sections.flatMap((section) => section.items);
}

function fileLink(file: SessionPanelFile, eventId: number) {
  const baseUrl = `/api/councilor-panel/events/${eventId}/files/document/${file.id}`;
  return file.hasFile ? baseUrl : null;
}

function FileActions({ file, href }: { file: SessionPanelFile; href: string | null }) {
  if (!href) return <span className="text-xs text-slate-500">Arquivo não anexado</span>;
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild size="sm" variant="outline">
        <a href={href} target="_blank" rel="noreferrer">
          <FileText className="mr-2 h-4 w-4" aria-hidden="true" /> Visualizar
        </a>
      </Button>
      <Button asChild size="sm" variant="outline">
        <a href={`${href}${href.includes("?") ? "&" : "?"}download=true`}>
          <Download className="mr-2 h-4 w-4" aria-hidden="true" /> Baixar
        </a>
      </Button>
    </div>
  );
}

function SessionItemCard({ item, index, eventId }: { item: Item; index: number; eventId: number }) {
  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-sm font-semibold text-emerald-800">
              {index + 1}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{item.sectionTitle}</p>
              <h3 className="mt-1 break-words text-base font-semibold text-slate-950">{itemTitle(item)}</h3>
            </div>
          </div>
          <Badge variant="outline" className="shrink-0 border-emerald-200 bg-emerald-50 text-emerald-800">
            {item.appreciationType === "votacao" ? "Votação" : item.appreciationType === "discussao" ? "Discussão" : "Leitura"}
          </Badge>
        </div>

        {(item.author || item.turn || item.quorumRule) && (
          <div className="grid gap-2 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-3">
            {item.author && <p><span className="font-medium text-slate-700">Autoria:</span> {item.author}</p>}
            {item.turn && <p><span className="font-medium text-slate-700">Turno:</span> {item.turn}</p>}
            {item.quorumRule && <p><span className="font-medium text-slate-700">Regra informada:</span> {item.quorumRule}</p>}
          </div>
        )}

        {item.ementa && (
          <div>
            <h4 className="text-sm font-semibold text-slate-800">Ementa</h4>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.ementa}</p>
          </div>
        )}
        {item.legalBasis && (
          <div>
            <h4 className="text-sm font-semibold text-slate-800">Fundamento informado</h4>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.legalBasis}</p>
          </div>
        )}

        {item.activity && (
          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">
                {item.activity.activityType} nº {item.activity.activityNumber}/{item.activity.exercise}
              </h4>
              {item.activity.authors.length > 0 && (
                <p className="mt-1 text-xs text-slate-600">Autores: {item.activity.authors.join(", ")}</p>
              )}
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.activity.description}</p>
            </div>
            {item.activity.hasFile && (
              <FileActions
                file={{
                  id: item.activity.id,
                  documentNumber: item.activity.activityNumber,
                  documentType: item.activity.activityType,
                  category: null,
                  documentDate: "",
                  description: item.activity.description,
                  fileName: item.activity.fileName,
                  hasFile: true,
                  parentDocumentId: null,
                  downloadUrl: item.activity.downloadUrl,
                  viewUrl: item.activity.viewUrl,
                }}
                href={item.activity.viewUrl}
              />
            )}
          </div>
        )}

        {item.document && (
          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-semibold text-slate-900">
                {item.document.documentType} nº {item.document.documentNumber}
              </h4>
              {item.document.category && <Badge variant="secondary">{item.document.category}</Badge>}
            </div>
            <p className="text-xs text-slate-500">
              Data: {formatDate(item.document.documentDate)} · {item.document.fileName ?? "Sem arquivo"}
            </p>
            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.document.description}</p>
            <FileActions file={item.document} href={fileLink(item.document, eventId)} />
            {item.documentVersions.length > 1 && (
              <div className="border-t border-slate-100 pt-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Versões relacionadas</p>
                <div className="space-y-3">
                  {item.documentVersions.map((version) => (
                    <div key={version.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="text-slate-700">
                        {version.documentType} nº {version.documentNumber}
                        {version.id === item.document?.id ? " (vinculada à pauta)" : ""}
                        {version.category ? ` · ${version.category}` : ""}
                      </span>
                      <FileActions file={version} href={fileLink(version, eventId)} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!!item.activity?.documents.length && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-800">Documentos da matéria</h4>
            {item.activity.documents.map((document) => (
              <div key={document.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3">
                <p className="text-sm font-medium text-slate-800">
                  {document.documentType} nº {document.documentNumber}
                  {document.category ? ` · ${document.category}` : ""}
                </p>
                <FileActions file={document} href={fileLink(document, eventId)} />
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

async function loadLogoDataUrl() {
  const response = await fetch(logoPath);
  if (!response.ok) throw new Error("Não foi possível carregar a marca institucional para o PDF.");
  const reader = new FileReader();
  const result = new Promise<string>((resolve, reject) => {
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Não foi possível preparar a marca."));
    reader.onerror = () => reject(new Error("Não foi possível preparar a marca."));
  });
  reader.readAsDataURL(await response.blob());
  return result;
}

function useOnlineStatus() {
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

export default function CouncilorSessionPanel() {
  const { toast } = useToast();
  const online = useOnlineStatus();
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [documentType, setDocumentType] = useState("all");
  const [category, setCategory] = useState("all");
  const [pendingChoice, setPendingChoice] = useState<BallotChoice | null>(null);
  const [voteReceipt, setVoteReceipt] = useState<(Omit<SessionPanelVoteReceipt, "choice"> & { choice: BallotChoice; voteRevision?: number; source?: "electronic" | "manual" }) | null>(null);
  const [recoveringReceipt, setRecoveringReceipt] = useState(false);
  const [correctionMode, setCorrectionMode] = useState(false);
  const [correctionReason, setCorrectionReason] = useState("");
  const [justificationReason, setJustificationReason] = useState("");
  const [justificationDeadline, setJustificationDeadline] = useState("");
  const [justificationFile, setJustificationFile] = useState<File | null>(null);
  const [justificationBusy, setJustificationBusy] = useState(false);
  const [speakerContext, setSpeakerContext] = useState<keyof typeof speechContexts>("discussao");
  const [speakerRequestBusy, setSpeakerRequestBusy] = useState(false);

  const panelQuery = useQuery<PanelResponse>({
    queryKey: ["councilor-session-panel"],
    queryFn: () => requestJson<PanelResponse>("/api/councilor-panel"),
    refetchInterval: online ? 10000 : false,
    refetchOnWindowFocus: true,
  });
  const sessions = panelQuery.data?.sessions ?? [];
  const selectedSession = sessions.find((session) => session.event.id === selectedEventId) ?? sessions[0] ?? null;
  const canCastVote = Boolean(
    selectedSession?.event.isActionable &&
    ["Aberto", "Andamento"].includes(selectedSession.event.status) &&
    selectedSession?.runtime.votingState?.phase === "open" && selectedSession?.activeRound?.eligible === true &&
    selectedSession.activeRound &&
    selectedSession.runtime.activeVotingRound &&
    selectedSession.activeRound.id === selectedSession.runtime.activeVotingRound.id &&
    selectedSession.activeRound.itemId === selectedSession.runtime.currentItemId,
  );
  const canRequestWord = Boolean(
    selectedSession?.event.isActionable &&
    selectedSession.runtime.speechRequestsOpen &&
    !["suspended", "finished"].includes(selectedSession.runtime.execution?.status ?? ""),
  );
  const speakerRequestStatusText = selectedSession?.ownSpeakerRequest?.status === "speaking"
    ? "Você está com a palavra."
    : selectedSession?.ownSpeakerRequest?.status === "requested"
      ? "Seu pedido está aguardando atendimento."
      : canRequestWord
        ? "As inscrições estão abertas."
        : selectedSession?.runtime.execution?.status === "suspended"
          ? "As solicitações estão suspensas pela Mesa."
          : selectedSession && !selectedSession.event.isActionable
            ? "Esta sessão não aceita mais ações."
            : "As inscrições estão fechadas no momento.";

  useEffect(() => {
    if (selectedSession && selectedEventId !== selectedSession.event.id) {
      setSelectedEventId(selectedSession.event.id);
    }
  }, [selectedSession, selectedEventId]);

  useEffect(() => {
    if (!selectedSession || !online) return;
    const key = `session-vote-receipt:${selectedSession.event.id}`;
    const pendingRequestId = sessionStorage.getItem(key);
    if (!pendingRequestId) return;
    let cancelled = false;
    setRecoveringReceipt(true);
    requestJson<SessionPanelVoteReceipt>(
      `/api/councilor-panel/events/${selectedSession.event.id}/votes/receipts/${pendingRequestId}`,
    ).then((receipt) => {
      if (cancelled) return;
      setVoteReceipt(receipt);
      sessionStorage.removeItem(key);
      toast({ title: "Voto confirmado", description: "O comprovante foi recuperado do servidor." });
    }).catch(() => {
      if (!cancelled) {
        toast({
          title: "Não foi possível confirmar o envio",
          description: "O sistema não reenviou seu voto. Atualize o painel e confira se a rodada continua aberta.",
          variant: "destructive",
        });
      }
    }).finally(() => {
      if (!cancelled) setRecoveringReceipt(false);
    });
    return () => { cancelled = true; };
  }, [selectedSession?.event.id, online, toast]);

  const allDocumentTypes = useMemo(() => {
    const values = new Set<string>();
    sessions.forEach((session) => allItems(session).forEach((item) => {
      if (item.document?.documentType) values.add(item.document.documentType);
      item.documentVersions.forEach((document) => values.add(document.documentType));
      item.activity?.documents.forEach((document) => values.add(document.documentType));
    }));
    return Array.from(values).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [sessions]);
  const allCategories = useMemo(() => {
    const values = new Set<string>();
    sessions.forEach((session) => allItems(session).forEach((item) => {
      if (item.document?.category) values.add(item.document.category);
      item.documentVersions.forEach((document) => document.category && values.add(document.category));
      item.activity?.documents.forEach((document) => document.category && values.add(document.category));
    }));
    return Array.from(values).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [sessions]);

  const filteredSections = useMemo(() => {
    if (!selectedSession) return [];
    const normalizedSearch = search.trim().toLocaleLowerCase("pt-BR");
    return selectedSession.agenda.sections.map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        const sourceText = [
          item.title, item.ementa, item.author, item.legalBasis, section.title,
          item.activity?.description, item.activity?.activityType, ...(item.activity?.authors ?? []),
          item.document?.description, item.document?.documentType, item.document?.category,
          ...item.documentVersions.flatMap((file) => [file.description, file.documentType, file.category]),
          ...(item.activity?.documents.flatMap((file) => [file.description, file.documentType, file.category]) ?? []),
        ].filter(Boolean).join(" ").toLocaleLowerCase("pt-BR");
        const matchesSearch = !normalizedSearch || sourceText.includes(normalizedSearch);
        const files = [item.document, ...item.documentVersions, ...(item.activity?.documents ?? [])].filter(Boolean) as SessionPanelFile[];
        const matchesType = documentType === "all" || files.some((file) => file.documentType === documentType);
        const matchesCategory = category === "all" || files.some((file) => file.category === category);
        return matchesSearch && matchesType && matchesCategory;
      }),
    })).filter((section) => section.items.length > 0);
  }, [selectedSession, search, documentType, category]);

  const upcomingSession = useMemo(() => {
    const now = new Date();
    return sessions.find((session) => session.event.status === "Andamento") ??
      sessions.find((session) => new Date(session.event.eventDate) >= now) ??
      sessions[0] ?? null;
  }, [sessions]);

  const itemsForPdf = selectedSession ? allItems(selectedSession) : [];

  async function exportAgenda() {
    if (!selectedSession) return;
    try {
      const activities: AgendaActivityOption[] = itemsForPdf.flatMap((item) => item.activity ? [{
        id: item.activity.id,
        activityNumber: item.activity.activityNumber,
        activityType: item.activity.activityType,
        exercise: item.activity.exercise,
        date: selectedSession.event.eventDate,
        situation: selectedSession.event.status,
        description: item.activity.description,
        fileName: item.activity.fileName,
        hasFile: item.activity.hasFile,
        authors: item.activity.authors,
      }] : []);
      const documents: AgendaDocumentOption[] = itemsForPdf.flatMap((item) =>
        [item.document, ...(item.activity?.documents ?? [])]
          .filter(Boolean)
          .map((file) => ({
            id: file!.id,
            documentNumber: file!.documentNumber,
            documentType: file!.documentType,
            category: file!.category,
            documentDate: file!.documentDate,
            authorType: "",
            description: file!.description,
            status: "",
            eventId: selectedSession.event.id,
            parentDocumentId: file!.parentDocumentId,
            fileName: file!.fileName,
            hasFile: file!.hasFile,
          })),
      );
      const logo = await loadLogoDataUrl();
      const blob = await generateSessionAgendaPdf(
        selectedSession.event,
        selectedSession.agenda.sections,
        activities,
        documents,
        logo,
      );
      downloadBlob(blob, `pauta-sessao-${selectedSession.event.eventNumber}.pdf`);
    } catch (error) {
      toast({
        title: "Não foi possível exportar a pauta",
        description: error instanceof Error ? error.message : "Tente novamente.",
        variant: "destructive",
      });
    }
  }

  async function confirmPresence() {
    if (!selectedSession || !selectedSession.event.isActionable || !online) return;
    try {
      await requestJson(`/api/session-attendance/events/${selectedSession.event.id}/confirm`, { method: "POST" });
      await panelQuery.refetch();
      toast({ title: "Presença confirmada", description: "A confirmação foi registrada para esta sessão." });
    } catch (error) {
      toast({
        title: "Não foi possível confirmar a presença",
        description: error instanceof Error ? error.message : "Tente novamente.",
        variant: "destructive",
      });
    }
  }

  async function submitJustification() {
    if (!selectedSession || justificationReason.trim().length < 5 || !online) return;
    const body = new FormData();
    body.set("eventId", String(selectedSession.event.id));
    body.set("reason", justificationReason.trim());
    if (justificationDeadline) {
      body.set("deadlineAt", new Date(`${justificationDeadline}T23:59:00`).toISOString());
    }
    if (justificationFile) body.set("file", justificationFile);
    setJustificationBusy(true);
    try {
      const response = await fetch("/api/session-attendance/justifications", {
        method: "POST",
        credentials: "include",
        body,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.message || "Não foi possível enviar a justificativa.");
      setJustificationReason("");
      setJustificationDeadline("");
      setJustificationFile(null);
      await panelQuery.refetch();
      toast({ title: "Justificativa enviada", description: "O documento ficará acessível somente a você e aos operadores autorizados." });
    } catch (error) {
      toast({
        title: "Não foi possível enviar a justificativa",
        description: error instanceof Error ? error.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setJustificationBusy(false);
    }
  }

  async function requestWord() {
    if (!selectedSession || !selectedSession.event.isActionable || !online) return;
    setSpeakerRequestBusy(true);
    try {
      await requestJson(`/api/councilor-panel/events/${selectedSession.event.id}/speaker-requests`, {
        method: "POST",
        body: JSON.stringify({ requestId: crypto.randomUUID(), context: speakerContext }),
      });
      await panelQuery.refetch();
      toast({ title: "Solicitação enviada", description: "A Mesa Diretora verá seu pedido na fila de oradores." });
    } catch (error) {
      toast({
        title: "Não foi possível solicitar a palavra",
        description: error instanceof Error ? error.message : "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSpeakerRequestBusy(false);
    }
  }

  async function withdrawSpeakerRequest() {
    const request = selectedSession?.ownSpeakerRequest;
    if (!selectedSession || !request || request.status !== "requested" || !online) return;
    setSpeakerRequestBusy(true);
    try {
      await requestJson(`/api/councilor-panel/events/${selectedSession.event.id}/speaker-requests/${request.id}`, { method: "DELETE" });
      await panelQuery.refetch();
      toast({ title: "Inscrição retirada", description: "Seu pedido pendente foi retirado da fila." });
    } catch (error) {
      toast({ title: "Não foi possível retirar a inscrição", description: error instanceof Error ? error.message : "Atualize o painel e tente novamente.", variant: "destructive" });
      await panelQuery.refetch();
    } finally {
      setSpeakerRequestBusy(false);
    }
  }

  async function submitVote() {
    if (!selectedSession || !selectedSession.event.isActionable || !pendingChoice || !online) return;
    if (correctionMode) {
      const ownVote = selectedSession.activeRound?.ownVote;
      const policy = selectedSession.runtime.votingState?.policy;
      if (!ownVote || ownVote.voteRevision === undefined || !policy?.correctionAllowed || !correctionReason.trim()) return;
      setRecoveringReceipt(true);
      try {
        const receipt = await requestJson<NonNullable<typeof voteReceipt>>(
          `/api/councilor-panel/events/${selectedSession.event.id}/votes`,
          {
            method: "PATCH",
            body: JSON.stringify({
              requestId: crypto.randomUUID(),
              choice: pendingChoice,
              expectedVoteRevision: ownVote.voteRevision,
              reason: correctionReason.trim(),
            }),
          },
        );
        setVoteReceipt(receipt);
        setPendingChoice(null);
        setCorrectionMode(false);
        setCorrectionReason("");
        await panelQuery.refetch();
        toast({ title: "Correção confirmada", description: "A versão atualizada do seu comprovante foi recebida pelo servidor." });
      } catch (error) {
        toast({
          title: "Correção não confirmada",
          description: error instanceof Error ? error.message : "A versão do voto pode ter mudado. Atualize o painel antes de tentar novamente.",
          variant: "destructive",
        });
        await panelQuery.refetch();
      } finally {
        setRecoveringReceipt(false);
      }
      return;
    }
    const requestId = crypto.randomUUID();
    const key = `session-vote-receipt:${selectedSession.event.id}`;
    sessionStorage.setItem(key, requestId);
    setRecoveringReceipt(true);
    setPendingChoice(null);
    try {
      const receipt = await requestJson<SessionPanelVoteReceipt>(
        `/api/councilor-panel/events/${selectedSession.event.id}/votes`,
        { method: "POST", body: JSON.stringify({ requestId, choice: pendingChoice }) },
      );
      setVoteReceipt(receipt);
      sessionStorage.removeItem(key);
      await panelQuery.refetch();
      toast({ title: "Voto registrado", description: "O comprovante foi confirmado pelo servidor." });
    } catch (error) {
      try {
        const receipt = await requestJson<SessionPanelVoteReceipt>(
          `/api/councilor-panel/events/${selectedSession.event.id}/votes/receipts/${requestId}`,
        );
        setVoteReceipt(receipt);
        sessionStorage.removeItem(key);
        await panelQuery.refetch();
        toast({ title: "Voto confirmado", description: "O comprovante foi recuperado do servidor." });
      } catch {
        toast({
          title: "Envio não confirmado",
          description: error instanceof Error ? error.message : "O voto não foi reenviado; atualize o painel para conferir o estado.",
          variant: "destructive",
        });
      }
    } finally {
      setRecoveringReceipt(false);
    }
  }

  if (panelQuery.isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Carregando o painel do mandato…
      </div>
    );
  }

  if (panelQuery.isError) {
    const error = panelQuery.error as Error & { status?: number };
    return (
      <section className="space-y-5">
        <PageHeading />
        <Card className="border-amber-200">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">Acesso ao painel indisponível</h2>
              <p className="mt-1 text-sm text-slate-600">
                {error.status === 403
                  ? "Entre com a conta de vereador vinculada ao mandato correspondente."
                  : error.message}
              </p>
            </div>
            <Button variant="outline" onClick={() => panelQuery.refetch()}>Tentar novamente</Button>
          </CardContent>
        </Card>
      </section>
    );
  }

  return (
    <section className="space-y-5 pb-10">
      <PageHeading />
      {!online && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          Sem conexão. A consulta fica limitada aos dados já carregados; presença, fala e voto não funcionam offline.
        </div>
      )}

      {upcomingSession && (
        <Card className="overflow-hidden border-emerald-200 bg-gradient-to-r from-emerald-50 to-white">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800">Próxima sessão</p>
              <h2 className="mt-1 text-lg font-bold text-slate-950">{upcomingSession.event.category} nº {upcomingSession.event.eventNumber}</h2>
              <p className="mt-1 text-sm text-slate-700">
                {formatDate(upcomingSession.event.eventDate)} às {formatTime(upcomingSession.event.eventTime)}
                {upcomingSession.event.location ? ` · ${upcomingSession.event.location}` : ""}
              </p>
            </div>
            <Badge variant="outline" className="w-fit border-emerald-300 bg-white text-emerald-900">
              {upcomingSession.event.status}
            </Badge>
          </CardContent>
        </Card>
      )}

      {!sessions.length ? (
        <Card>
          <CardContent className="p-6 text-sm text-slate-600">
            Ainda não há pautas salvas para sessões da sua legislatura.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
          <div className="space-y-4">
            <Card className="h-fit">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Sessões</CardTitle>
                <CardDescription>Selecione a pauta que deseja consultar.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {sessions.map((session) => (
                  <button
                    key={session.event.id}
                    type="button"
                    onClick={() => {
                      setSelectedEventId(session.event.id);
                      setSearch("");
                      setDocumentType("all");
                      setCategory("all");
                      setVoteReceipt(null);
                    }}
                    className={`w-full rounded-lg border px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                      session.event.id === selectedSession?.event.id
                        ? "border-emerald-300 bg-emerald-50"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <span className="block text-sm font-semibold text-slate-900">{session.event.category}</span>
                    <span className="mt-1 block text-xs text-slate-600">
                      nº {session.event.eventNumber} · {formatDate(session.event.eventDate)}
                    </span>
                    <span className="mt-2 inline-flex rounded-full bg-white px-2 py-0.5 text-xs text-slate-600">
                      {session.agenda.status === "execucao" ? "Em execução" : session.agenda.status}
                    </span>
                  </button>
                ))}
              </CardContent>
            </Card>

          {selectedSession && (
              <Card className="h-fit border-emerald-200 bg-white shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Mic className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    Solicitar a palavra
                  </CardTitle>
                  <CardDescription>
                    {selectedSession.event.category} nº {selectedSession.event.eventNumber}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm font-medium text-slate-800">{speakerRequestStatusText}</p>

                  {selectedSession.ownSpeakerRequest?.status === "requested" ? (
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={withdrawSpeakerRequest}
                      disabled={!online || speakerRequestBusy}
                    >
                      {speakerRequestBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                      Retirar meu pedido
                    </Button>
                  ) : selectedSession.ownSpeakerRequest?.status !== "speaking" &&
                    canRequestWord ? (
                    <div className="space-y-2">
                      <Label htmlFor="sidebar-speaker-context">Contexto da fala</Label>
                      <Select
                        value={speakerContext}
                        onValueChange={(value) => setSpeakerContext(value as keyof typeof speechContexts)}
                      >
                        <SelectTrigger id="sidebar-speaker-context"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Object.entries(speechContexts).map(([key, label]) => (
                            <SelectItem key={key} value={key}>{label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        className="w-full"
                        onClick={requestWord}
                        disabled={!online || speakerRequestBusy}
                      >
                        {speakerRequestBusy
                          ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                          : <Mic className="mr-2 h-4 w-4" aria-hidden="true" />}
                        Solicitar a palavra
                      </Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            )}
          </div>

          {selectedSession && (
            <div className="min-w-0 space-y-4">
              {!selectedSession.event.isActionable && (
                <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                  Sessão passada: pauta e histórico seguem disponíveis, mas presença, fala e votação não podem ser registradas.
                </div>
              )}
              {selectedSession.runtime.execution?.status === "suspended" && (
                <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
                  Os trabalhos desta sessão estão suspensos pela Mesa Diretora. Os registros existentes continuam disponíveis; aguarde a retomada oficial.
                </div>
              )}
              {selectedSession.runtime.execution?.status === "finished" && (
                <div role="status" className="rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-sm font-medium text-slate-800">
                  Os trabalhos desta sessão foram oficialmente encerrados. A pauta permanece disponível para consulta.
                </div>
              )}
              <Card>
                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Pauta salva · revisão {selectedSession.agenda.revision}</p>
                    <h2 className="mt-1 text-xl font-bold text-slate-950">
                      {selectedSession.event.category} nº {selectedSession.event.eventNumber}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {formatDate(selectedSession.event.eventDate)} · {selectedSession.event.description}
                    </p>
                  </div>
                  <Button onClick={exportAgenda} variant="outline" className="shrink-0">
                    <Download className="mr-2 h-4 w-4" aria-hidden="true" /> Exportar pauta em PDF
                  </Button>
                </CardContent>
              </Card>

              <Tabs defaultValue="agenda">
                <TabsList className="grid h-auto w-full grid-cols-3">
                  <TabsTrigger value="agenda">Pauta e documentos</TabsTrigger>
                  <TabsTrigger value="live">Ao vivo</TabsTrigger>
                  <TabsTrigger value="history">Meu histórico</TabsTrigger>
                </TabsList>

                <TabsContent value="agenda" className="mt-4 space-y-4">
                  <Card>
                    <CardContent className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_190px_190px]">
                      <div className="space-y-2">
                        <Label htmlFor="panel-search">Pesquisar na pauta e nos documentos</Label>
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                          <Input id="panel-search" value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9" placeholder="Título, ementa, autoria…" />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>Tipo de documento</Label>
                        <Select value={documentType} onValueChange={setDocumentType}>
                          <SelectTrigger><SelectValue placeholder="Todos os tipos" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Todos os tipos</SelectItem>
                            {allDocumentTypes.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Categoria</Label>
                        <Select value={category} onValueChange={setCategory}>
                          <SelectTrigger><SelectValue placeholder="Todas as categorias" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Todas as categorias</SelectItem>
                            {allCategories.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    </CardContent>
                  </Card>

                  {selectedSession.agenda.publishedDocument && (
                    <Card className="border-blue-200 bg-blue-50/50">
                      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">Arquivo institucional publicado</p>
                          <p className="text-xs text-slate-600">{selectedSession.agenda.publishedDocument.fileName}</p>
                        </div>
                        <FileActions
                          file={selectedSession.agenda.publishedDocument}
                          href={fileLink(selectedSession.agenda.publishedDocument, selectedSession.event.id)}
                        />
                      </CardContent>
                    </Card>
                  )}

                  {filteredSections.length ? (
                    filteredSections.map((section) => (
                      <div key={section.id} className="space-y-3">
                        <h3 className="text-lg font-semibold text-slate-900">{section.title}</h3>
                        {section.items.map((item, index) => (
                          <SessionItemCard key={item.id} item={item} index={index} eventId={selectedSession.event.id} />
                        ))}
                      </div>
                    ))
                  ) : (
                    <Card><CardContent className="p-6 text-sm text-slate-600">Nenhum item corresponde aos filtros escolhidos.</CardContent></Card>
                  )}
                </TabsContent>

                <TabsContent value="live" className="mt-4 space-y-4">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <CalendarDays className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                        Situação da sessão
                      </CardTitle>
                      <CardDescription>O painel atualiza automaticamente quando a sessão muda.</CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 sm:col-span-2">
                        <p className="text-xs font-medium uppercase tracking-wide text-emerald-800">Fase da votação</p>
                        <p className="mt-1 font-semibold text-emerald-950">
                          {votingPhaseLabels[selectedSession.runtime.votingState?.phase ?? "waiting"]}
                        </p>
                        {selectedSession.runtime.votingState?.phase !== "proclaimed" && (
                          <p className="mt-1 text-xs text-emerald-900">As opções de voto ficam disponíveis somente durante uma votação oficialmente aberta.</p>
                        )}
                      </div>
                      <div className="rounded-lg border p-3">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Matéria em apreciação</p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {allItems(selectedSession).find((item) => item.id === selectedSession.runtime.currentItemId)
                            ? itemTitle(allItems(selectedSession).find((item) => item.id === selectedSession.runtime.currentItemId)!)
                            : "Nenhuma matéria selecionada"}
                        </p>
                      </div>
                      <div className="rounded-lg border p-3">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Cronômetro</p>
                        <p className="mt-1 flex items-center gap-2 font-mono text-lg font-semibold text-slate-900">
                          <Clock3 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                          <SessionTimer
                            startedAt={selectedSession.runtime.timerStartedAt}
                            elapsedSeconds={selectedSession.runtime.timerElapsedSeconds}
                            serverTime={panelQuery.data?.serverTime}
                          />
                        </p>
                      </div>
                      <div className="rounded-lg border p-3">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Chamada</p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {!selectedSession.event.isActionable ? "Ações bloqueadas (sessão passada)" : selectedSession.runtime.attendanceCallOpen ? "Aberta" : selectedSession.attendance?.status === "Presente" ? "Presença confirmada" : "Fechada"}
                        </p>
                        {selectedSession.event.isActionable && selectedSession.runtime.attendanceCallOpen && selectedSession.attendance?.status !== "Presente" && (
                          <Button className="mt-3 w-full" onClick={confirmPresence} disabled={!online || !selectedSession.event.isActionable}>
                            <Check className="mr-2 h-4 w-4" aria-hidden="true" /> Confirmar minha presença
                          </Button>
                        )}
                      </div>
                      <div className="rounded-lg border p-3">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Solicitação de palavra</p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {selectedSession.ownSpeakerRequest?.status === "speaking"
                            ? "Você está com a palavra"
                            : selectedSession.ownSpeakerRequest?.status === "requested"
                              ? "Pedido aguardando atendimento"
                              : selectedSession.runtime.speechRequestsOpen ? "Inscrições abertas" : "Inscrições fechadas"}
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  {selectedSession.attendance?.status !== "Presente" && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">Enviar justificativa de ausência</CardTitle>
                        <CardDescription>O anexo é privado e só fica visível para você e para os operadores autorizados da sessão.</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor="attendance-justification-reason">Motivo</Label>
                          <Textarea id="attendance-justification-reason" value={justificationReason} onChange={(event) => setJustificationReason(event.target.value)} minLength={5} maxLength={4000} placeholder="Descreva o motivo da ausência." />
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label htmlFor="attendance-justification-deadline">Prazo de análise, se definido</Label>
                            <Input id="attendance-justification-deadline" type="date" value={justificationDeadline} onChange={(event) => setJustificationDeadline(event.target.value)} />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="attendance-justification-file">Anexo privado (PDF, JPG ou PNG)</Label>
                            <Input id="attendance-justification-file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => setJustificationFile(event.target.files?.[0] ?? null)} />
                          </div>
                        </div>
                        <Button onClick={() => void submitJustification()} disabled={!online || justificationBusy || justificationReason.trim().length < 5}>
                          {justificationBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                          Enviar justificativa
                        </Button>
                      </CardContent>
                    </Card>
                  )}

                  {selectedSession.activeRound && !selectedSession.activeRound.eligible && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">Você não integra os aptos fixados na abertura desta rodada. A confirmação de presença posterior não altera essa lista.</p>
                  )}
                  {canCastVote && selectedSession.runtime.activeVotingRound && selectedSession.activeRound && (
                    <Card className="border-emerald-200">
                      <CardHeader>
                        <CardTitle className="text-base">
                          {selectedSession.event.isActionable ? "Votação aberta" : "Sessão passada · votação indisponível"} · rodada {selectedSession.runtime.activeVotingRound.sequence}
                        </CardTitle>
                          <CardDescription>Seu voto é individual e exige conexão. Correção própria aparece somente quando autorizada pela norma da rodada.</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {selectedSession.activeRound?.ownVote ? (
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                            <p className="flex items-center gap-2 font-semibold text-emerald-900">
                              <ShieldCheck className="h-5 w-5" aria-hidden="true" /> Seu voto foi registrado
                            </p>
                            <p className="mt-1 text-sm text-emerald-900">
                              {selectedSession.activeRound.ownVote.choice === "A_FAVOR" ? "A favor" : selectedSession.activeRound.ownVote.choice === "CONTRA" ? "Contra" : "Abstenção"} · recebido em {new Date(selectedSession.activeRound.ownVote.receivedAt).toLocaleString("pt-BR")} · {selectedSession.activeRound.ownVote.source === "manual" ? "registro contingencial" : "registro eletrônico"}
                            </p>
                            {selectedSession.runtime.votingState?.policy?.correctionAllowed && selectedSession.activeRound.ownVote.voteRevision !== undefined && (
                              <div className="mt-3 space-y-3 border-t border-emerald-200 pt-3">
                                <p className="text-xs leading-5 text-emerald-900">Correção própria permitida pela regra: {selectedSession.runtime.votingState.policy.correctionBasis}</p>
                                <Label htmlFor="own-vote-correction-reason">Motivo da correção</Label>
                                <Textarea id="own-vote-correction-reason" value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} rows={2} placeholder="Justifique a correção do seu voto." />
                                <div className="flex flex-wrap gap-2">
                                  <Button size="sm" variant="outline" disabled={!online || !selectedSession.event.isActionable || correctionReason.trim().length < 3 || recoveringReceipt} onClick={() => { setCorrectionMode(true); setPendingChoice("A_FAVOR"); }}>Corrigir para Sim</Button>
                                  <Button size="sm" variant="outline" disabled={!online || !selectedSession.event.isActionable || correctionReason.trim().length < 3 || recoveringReceipt} onClick={() => { setCorrectionMode(true); setPendingChoice("CONTRA"); }}>Corrigir para Não</Button>
                                  {selectedSession.runtime.votingState.policy.abstentionAllowed && <Button size="sm" variant="outline" disabled={!online || !selectedSession.event.isActionable || correctionReason.trim().length < 3 || recoveringReceipt} onClick={() => { setCorrectionMode(true); setPendingChoice("ABSTENCAO"); }}>Corrigir para abstenção</Button>}
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <Button onClick={() => { setCorrectionMode(false); setPendingChoice("A_FAVOR"); }} disabled={!online || !selectedSession.event.isActionable || recoveringReceipt} className="flex-1">
                              Sim
                            </Button>
                            <Button onClick={() => { setCorrectionMode(false); setPendingChoice("CONTRA"); }} disabled={!online || !selectedSession.event.isActionable || recoveringReceipt} variant="destructive" className="flex-1">
                              Não
                            </Button>
                            {selectedSession.runtime.votingState?.policy?.abstentionAllowed && <Button onClick={() => { setCorrectionMode(false); setPendingChoice("ABSTENCAO"); }} disabled={!online || !selectedSession.event.isActionable || recoveringReceipt} variant="outline" className="flex-1">Abstenção</Button>}
                          </div>
                        )}
                        {voteReceipt && voteReceipt.eventId === selectedSession.event.id && (
                          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                            <p className="font-semibold text-slate-900">Comprovante de registro</p>
                            <p className="mt-1 text-slate-700">
                              Rodada {voteReceipt.roundSequence} · {voteReceipt.choice === "A_FAVOR" ? "Sim" : voteReceipt.choice === "CONTRA" ? "Não" : "Abstenção"} · {new Date(voteReceipt.receivedAt).toLocaleString("pt-BR")}{voteReceipt.source ? ` · ${voteReceipt.source === "manual" ? "contingencial" : "eletrônico"}` : ""}
                            </p>
                            <p className="mt-1 break-all font-mono text-xs text-slate-500">Registro: {voteReceipt.id}</p>
                            {voteReceipt.voteRevision !== undefined && <p className="mt-1 text-xs text-slate-500">Versão do comprovante: {voteReceipt.voteRevision}</p>}
                          </div>
                        )}
                        {recoveringReceipt && <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Confirmando o estado com o servidor…</p>}
                      </CardContent>
                    </Card>
                  )}
                </TabsContent>

                <TabsContent value="history" className="mt-4 space-y-3">
                  {(panelQuery.data?.history ?? []).filter((entry) => entry.eventId === selectedSession.event.id).length ? (
                    panelQuery.data!.history.filter((entry) => entry.eventId === selectedSession.event.id).map((entry) => (
                      <Card key={entry.id}>
                        <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="font-semibold text-slate-900">{entry.itemTitle}</p>
                            <p className="text-sm text-slate-600">Rodada {entry.roundSequence} · {formatDate(entry.eventDate)}</p>
                          </div>
                          <Badge variant="outline">{entry.choice === "A_FAVOR" ? "Sim" : entry.choice === "CONTRA" ? "Não" : "Abstenção"}</Badge>
                        </CardContent>
                      </Card>
                    ))
                  ) : (
                    <Card><CardContent className="p-6 text-sm text-slate-600">Ainda não há votos registrados por você nesta sessão.</CardContent></Card>
                  )}
                </TabsContent>
              </Tabs>
            </div>
          )}
        </div>
      )}

      <p className="flex items-center gap-2 text-xs text-slate-500">
        <Filter className="h-3.5 w-3.5" aria-hidden="true" />
        Acesso individual do mandato. Ações ao vivo exigem conexão e são confirmadas pelo servidor.
      </p>

      <AlertDialog open={Boolean(pendingChoice)} onOpenChange={(open) => { if (!open) { setPendingChoice(null); setCorrectionMode(false); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{correctionMode ? "Confirmar correção do próprio voto" : "Confirmar voto"}</AlertDialogTitle>
            <AlertDialogDescription>
              {correctionMode
                ? `Você substituirá seu próprio voto por “${pendingChoice === "A_FAVOR" ? "Sim" : pendingChoice === "CONTRA" ? "Não" : "Abstenção"}”. O motivo e a revisão atual do comprovante serão registrados.`
                : `Você registrará “${pendingChoice === "A_FAVOR" ? "Sim" : pendingChoice === "CONTRA" ? "Não" : "Abstenção"}” nesta rodada. O recebimento será confirmado pelo servidor.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction disabled={correctionMode && correctionReason.trim().length < 3} onClick={(event) => { event.preventDefault(); void submitVote(); }}>
              {correctionMode ? "Confirmar correção" : "Confirmar voto"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function PageHeading() {
  return (
    <header>
      <p className="text-sm font-medium text-emerald-800">Gestão de Sessões</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">Painel do Vereador</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
        Consulte pautas e documentos do seu mandato e acompanhe as ações abertas na sessão.
      </p>
    </header>
  );
}

function SessionTimer({
  startedAt,
  elapsedSeconds,
  serverTime,
}: {
  startedAt: string | null;
  elapsedSeconds: number;
  serverTime?: string;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);
  const serverOffset = serverTime ? Date.parse(serverTime) - now : 0;
  const elapsed = elapsedSeconds + (startedAt ? Math.max(0, Math.floor((now + serverOffset - Date.parse(startedAt)) / 1000)) : 0);
  const hours = Math.floor(elapsed / 3600).toString().padStart(2, "0");
  const minutes = Math.floor((elapsed % 3600) / 60).toString().padStart(2, "0");
  const seconds = Math.floor(elapsed % 60).toString().padStart(2, "0");
  return <span>{hours}:{minutes}:{seconds}</span>;
}
