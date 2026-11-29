import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertCircle, ArrowDownUp, CalendarClock, Check, ChevronDown, ChevronLeft, ChevronRight, Trash2,
  Clock3, FileText, Filter, FilterX, Inbox, LockKeyhole, RefreshCw, Search, ShieldCheck,
  Users, Upload, X, Send, CornerUpRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { caseDeadline, caseMetrics, filterCases, sortCasesByDeadline, type CaseRow } from "./ouvidoriaCaseOverview";
import { workflowStateOptions, type WorkflowState } from "./ouvidoriaWorkflow";
import { manifestationSituations, manifestationSituationLabel } from "@shared/manifestationWorkflow";
import AttachmentPreview from "@/components/AttachmentPreview";

const API = "/api/ouvidoria-esic/staff/manifestations";
const PAGE_SIZE = 10;
type CaseDetails = CaseRow & {
  canDelete?: boolean;
  description: string;
  typeLabel: string;
  subjectName: string | null;
  categoryName: string | null;
  identity: { name: string; email: string | null; phone: string | null } | null;
  priorityRequest: { reason: string; status: string } | null;
  attachments: { id: string; originalName: string; verifiedMimeType: string; byteLength: number; kind?: "response" | "citizen" }[];
  availableTransitions: { toState: string; action: string }[];
  extension: { allowed: boolean; remainingDays: number };
  history: { action?: string; fromState: string | null; toState: string; internalNote: string | null; publicNote: string | null; actorId: string | null; previousDueAt?: string | null; newDueAt?: string | null; createdAt: string }[];
};
type StagedResponseAttachment = { id: string; token: string; name: string; mimeType: string; byteLength: number };
type StaffUnit = { id: string; name: string };
type DeadlineFilter = "all" | "overdue" | "today" | "soon" | "on-time" | "no-deadline" | "unknown";

async function responseJson<T>(response: Response): Promise<T> {
  const body = await response.json();
  if (!response.ok) throw new Error(body.message || "Não foi possível concluir a operação.");
  return body as T;
}

function formatDate(value: string | null) {
  if (!value) return "Sem prazo cadastrado";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Data indisponível";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(date);
}

function deadlineTone(kind: ReturnType<typeof caseDeadline>["kind"]) {
  if (kind === "overdue") return "border-rose-200 bg-rose-50 text-rose-800";
  if (kind === "today" || kind === "soon") return "border-amber-200 bg-amber-50 text-amber-800";
  if (kind === "closed") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (kind === "on-time") return "border-teal-200 bg-teal-50 text-teal-800";
  return "border-slate-200 bg-slate-100 text-slate-600";
}

function situationTone(code: string) {
  const normalized = code.toUpperCase();
  if (["CONCLUIDO", "CONCLUIDA", "ACESSO_CONCEDIDO", "ACESSO_PARCIAL", "ACESSO_NEGADO", "FINALIZADO"].includes(normalized)) return "border-emerald-300 bg-emerald-50 text-emerald-800";
  if (["CANCELADO", "ARQUIVADA"].includes(normalized)) return "border-rose-300 bg-rose-50 text-rose-800";
  return "border-sky-300 bg-sky-50 text-sky-800";
}

const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground shadow-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring";

export default function OuvidoriaEsicCases() {
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [service, setService] = useState("all");
  const [state, setState] = useState("all");
  const [unit, setUnit] = useState("all");
  const [status, setStatus] = useState("all");
  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilter>("all");
  const [sort, setSort] = useState("deadline");
  const [page, setPage] = useState(1);
  const [toState, setToState] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [publicNote, setPublicNote] = useState("");
  const [notice, setNotice] = useState("");
  const [extensionDays, setExtensionDays] = useState("");
  const [extensionReason, setExtensionReason] = useState("");
  const [extensionNotice, setExtensionNotice] = useState("");
  const [responseText, setResponseText] = useState("");
  const [responseFiles, setResponseFiles] = useState<StagedResponseAttachment[]>([]);
  const [responseNotice, setResponseNotice] = useState("");
  const [forwardUnitId, setForwardUnitId] = useState("");
  const [forwardReason, setForwardReason] = useState("");
  const [forwardNotice, setForwardNotice] = useState("");
  const [extensionOpen, setExtensionOpen] = useState(false);
  const [transitionOpen, setTransitionOpen] = useState(false);
  const [forwardOpen, setForwardOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [removalNotice, setRemovalNotice] = useState("");
  const [now, setNow] = useState(() => new Date());
  const selectedRowRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    setExtensionOpen(false);
    setTransitionOpen(false);
    setForwardOpen(false);
  }, [selectedId]);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const queue = useQuery<CaseRow[]>({
    queryKey: [API],
    queryFn: async () => responseJson<CaseRow[]>(await fetch(API, { cache: "no-store" })),
  });
  const workflow = useQuery<WorkflowState[]>({
    queryKey: ["/api/admin/ouvidoria-esic/workflow-states"],
    queryFn: async () => responseJson<WorkflowState[]>(await fetch("/api/admin/ouvidoria-esic/workflow-states", { cache: "no-store" })),
  });
  const detail = useQuery<CaseDetails>({
    queryKey: [API, selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => responseJson<CaseDetails>(await fetch(`${API}/${selectedId}`, { cache: "no-store" })),
  });
  const units = useQuery<StaffUnit[]>({
    queryKey: ["/api/ouvidoria-esic/staff/units"],
    queryFn: async () => responseJson<StaffUnit[]>(await fetch("/api/ouvidoria-esic/staff/units", { cache: "no-store" })),
    enabled: Boolean(selectedId),
  });
  const transition = useMutation({
    mutationFn: async () => {
      if (!selectedId || !toState) return;
      return responseJson<CaseDetails>(await fetch(`${API}/${selectedId}/transitions`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ toState, internalNote, publicNote }),
      }));
    },
    onSuccess: async () => {
      setNotice("Situação atualizada.");
      setInternalNote(""); setPublicNote("");
      await Promise.all([queue.refetch(), detail.refetch()]);
      setToState("");
    },
    onError: (error: Error) => setNotice(error.message),
  });
  const extension = useMutation({
    mutationFn: async () => responseJson<CaseDetails>(await fetch(`${API}/${selectedId}/extensions`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ days: Number(extensionDays), reason: extensionReason }),
    })),
    onSuccess: async () => {
      setExtensionNotice("Prazo prorrogado e registrado no histórico.");
      setExtensionDays(""); setExtensionReason("");
      await Promise.all([queue.refetch(), detail.refetch()]);
    },
    onError: (error: Error) => setExtensionNotice(error.message),
  });
  const uploadResponse = useMutation({
    mutationFn: async (files: File[]) => {
      if (!selectedId) throw new Error("Selecione uma manifestação.");
      if (responseFiles.length + files.length > 5) throw new Error("É permitido anexar até 5 documentos.");
      const accepted = files;
      if (accepted.some((file) => !["application/pdf", "image/jpeg", "image/png"].includes(file.type))) throw new Error("Envie somente documentos PDF, JPEG ou PNG.");
      if (accepted.some((file) => file.size > 5 * 1024 * 1024)) throw new Error("Cada documento pode ter no máximo 5 MB.");
      if (responseFiles.reduce((sum, item) => sum + item.byteLength, 0) + accepted.reduce((sum, file) => sum + file.size, 0) > 10 * 1024 * 1024) throw new Error("O total dos documentos pode ter no máximo 10 MB.");
      const form = new FormData();
      accepted.forEach((file) => form.append("files", file));
      const result = await responseJson<{ attachments: StagedResponseAttachment[] }>(await fetch(`${API}/${selectedId}/response-attachments`, { method: "POST", body: form }));
      return result.attachments;
    },
    onSuccess: (items) => { setResponseFiles((current) => [...current, ...items]); setResponseNotice(""); },
    onError: (error: Error) => setResponseNotice(error.message),
  });
  const discardResponseFile = useMutation({
    mutationFn: async (file: StagedResponseAttachment) => responseJson<{ message?: string }>(await fetch(`${API}/${selectedId}/response-attachments/${file.id}`, {
      method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: file.token }),
    })),
    onSuccess: (_, file) => setResponseFiles((current) => current.filter((item) => item.id !== file.id)),
    onError: (error: Error) => setResponseNotice(error.message),
  });
  const sendResponse = useMutation({
    mutationFn: async () => responseJson<CaseDetails>(await fetch(`${API}/${selectedId}/responses`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ publicNote: responseText.trim(), attachments: responseFiles.map(({ id, token }) => ({ id, token })) }),
    })),
    onSuccess: async () => {
      setResponseText(""); setResponseFiles([]); setResponseNotice("Resposta enviada ao cidadão.");
      await Promise.all([queue.refetch(), detail.refetch()]);
    },
    onError: (error: Error) => setResponseNotice(error.message),
  });
  const forward = useMutation({
    mutationFn: async () => responseJson<{ message: string }>(await fetch(`${API}/${selectedId}/forward`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ unitId: forwardUnitId, reason: forwardReason.trim() }),
    })),
    onSuccess: async (result) => {
      setForwardNotice(result.message || "Manifestação encaminhada.");
      await queue.refetch();
      setSelectedId("");
      resetDrafts();
    },
    onError: (error: Error) => setForwardNotice(error.message),
  });
  const deleteManifestation = useMutation({
    mutationFn: async () => {
      if (!selectedId || !detail.data?.canDelete) throw new Error("Você não tem permissão para excluir esta manifestação.");
      return responseJson<{ deleted: boolean }>(await fetch(`${API}/${selectedId}`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: deleteReason.trim() }),
      }));
    },
    onSuccess: async () => {
      setDeleteOpen(false);
      setDeleteReason("");
      setRemovalNotice("Manifestação retirada da fila e da consulta pública. O histórico foi preservado.");
      await queue.refetch();
      setSelectedId("");
      resetDrafts();
    },
  });
  const collaborationPending = sendResponse.isPending || forward.isPending || uploadResponse.isPending || discardResponseFile.isPending;
  const mutationPending = extension.isPending || transition.isPending || collaborationPending || deleteManifestation.isPending;

  const cases = queue.data ?? [];
  const metrics = useMemo(() => queue.data ? caseMetrics(queue.data, now) : null, [queue.data, now]);
  const stateOptions = useMemo(() => workflowStateOptions(workflow.data ?? []), [workflow.data]);
  const unitOptions = useMemo(() => Array.from(new Map(cases.map((item) =>
    [item.unitId, { value: item.unitId, label: item.unitName ?? "Sem unidade" }]
  )).values()).sort((a, b) => a.label.localeCompare(b.label, "pt-BR")), [cases]);
  const filtered = useMemo(() => {
    const matches = filterCases(cases, { search, service, state, unit, status, deadline: deadlineFilter }, now);
    if (sort === "deadline") return sortCasesByDeadline(matches, now);
    if (sort === "recent") return [...matches].sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime());
    return [...matches].sort((a, b) => a.protocol.localeCompare(b.protocol, "pt-BR"));
  }, [cases, search, service, state, unit, status, deadlineFilter, sort, now]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const selected = cases.find((item) => item.id === selectedId);

  function resetDrafts() {
    setToState(""); setInternalNote(""); setPublicNote(""); setNotice("");
    setExtensionDays(""); setExtensionReason(""); setExtensionNotice("");
    setResponseText(""); setResponseNotice(""); setForwardUnitId(""); setForwardReason(""); setForwardNotice("");
    setExtensionOpen(false); setTransitionOpen(false); setForwardOpen(false);
    if (selectedId && responseFiles.length) {
      responseFiles.forEach((file) => void fetch(`${API}/${selectedId}/response-attachments/${file.id}`, {
        method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: file.token }),
      }));
    }
    setResponseFiles([]);
  }
  function closeDetails() {
    if (mutationPending) return;
    setSelectedId("");
    resetDrafts();
  }
  function clearFilters() {
    setSearch(""); setService("all"); setState("all"); setUnit("all");
    setStatus("all"); setDeadlineFilter("all"); setSort("deadline"); setPage(1);
  }

  return (
    <div className="space-y-5 pb-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-medium text-primary"><ShieldCheck className="h-4 w-4" /> Área da equipe · Câmara Municipal de Espinosa</p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Atendimento de manifestações</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Acompanhe a fila autorizada, os prazos e os encaminhamentos da Ouvidoria e do e-SIC.</p>
        </div>
        <Button variant="outline" onClick={() => void queue.refetch()} disabled={queue.isFetching} aria-label="Atualizar manifestações">
          <RefreshCw className={`mr-2 h-4 w-4 ${queue.isFetching ? "animate-spin" : ""}`} /> Atualizar
        </Button>
      </header>

      {queue.error && <div role="alert" className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><div className="flex-1"><p className="font-semibold">Não foi possível carregar a fila</p><p className="mt-1">{queue.error.message}</p></div>
        <Button size="sm" variant="outline" onClick={() => void queue.refetch()}>Tentar novamente</Button>
      </div>}
      {removalNotice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{removalNotice}</p>}

      {!queue.error && (
        <section aria-label="Métricas da fila autorizada">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">Visão geral da sua área</h2>
            <p className="text-xs text-muted-foreground">Indicadores da lista completa autorizada · {metrics?.total ?? "—"} registros</p>
          </div>
          <div className="grid auto-cols-[155px] grid-flow-col gap-3 overflow-x-auto pb-1 lg:auto-cols-auto lg:grid-flow-row lg:grid-cols-5">
            <Metric label="Na área autorizada" value={metrics?.total} icon={<Inbox />} />
            <Metric label="Em andamento" value={metrics?.active} icon={<Users />} />
            <Metric label="Prazo vencido" value={metrics?.overdue} icon={<AlertCircle />} emphasis="rose" />
            <Metric label="Vence em até 7 dias" value={metrics?.dueSoon} icon={<CalendarClock />} emphasis="amber" />
            <Metric label="Encerradas" value={metrics?.closed} icon={<Check />} emphasis="green" />
          </div>
          {metrics && (metrics.withoutDeadline > 0 || metrics.unknownState > 0) && (
            <p className="mt-2 text-xs text-muted-foreground">{metrics.withoutDeadline > 0 ? `${metrics.withoutDeadline} sem prazo cadastrado` : ""}{metrics.withoutDeadline > 0 && metrics.unknownState > 0 ? " · " : ""}{metrics.unknownState > 0 ? `${metrics.unknownState} com situação de prazo indisponível` : ""}</p>
          )}
        </section>
      )}

      <Card className="overflow-hidden">
        <CardHeader className="border-b bg-muted/35 pb-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg"><FileText className="h-5 w-5 text-primary" /> Manifestações</CardTitle>
              <CardDescription className="mt-1">{queue.error ? "Relação indisponível" : queue.isLoading ? "Carregando relação autorizada…" : `${filtered.length} correspondência(s) · ${cases.length} registro(s) na área autorizada`}</CardDescription>
            </div>
            <span className="rounded-full border bg-background px-3 py-1 text-xs font-medium text-muted-foreground">Escopo: seus papéis e unidades</span>
          </div>
          <div id="case-list-filters" className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1.5fr)_repeat(5,minmax(125px,1fr))]">
            <label className="relative sm:col-span-2 lg:col-span-1">
              <span className="sr-only">Buscar manifestação</span><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-9" placeholder="Buscar protocolo, título ou unidade" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            </label>
            <Button variant="outline" className="sm:hidden" aria-expanded={filtersOpen} aria-controls="case-list-filters" onClick={() => setFiltersOpen((open) => !open)}><Filter className="mr-1.5 h-4 w-4" />Filtros</Button>
            <label className={`${filtersOpen ? "col-span-2" : "hidden"} sm:col-span-1 sm:block`}><span className="sr-only">Serviço</span><select className={selectClass} value={service} onChange={(e) => { setService(e.target.value); setPage(1); }}><option value="all">Todos os serviços</option><option value="OUVIDORIA">Ouvidoria</option><option value="ESIC">e-SIC</option></select></label>
            <label className={`${filtersOpen ? "col-span-2" : "hidden"} sm:col-span-1 sm:block`}>
              <span className="sr-only">Situação</span>
              <select className={selectClass} value={state} disabled={workflow.isPending || workflow.isError} onChange={(e) => { setState(e.target.value); setPage(1); }}>
                <option value="all">{workflow.isPending ? "Carregando situações…" : workflow.isError ? "Situações indisponíveis" : "Todas as situações"}</option>
                {stateOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
              {workflow.isError && <span role="alert" className="mt-1 block text-xs text-red-700">Não foi possível carregar as situações. <button type="button" className="underline" onClick={() => void workflow.refetch()}>Tentar novamente</button></span>}
            </label>
            <label className={`${filtersOpen ? "col-span-2" : "hidden"} sm:col-span-1 sm:block`}><span className="sr-only">Unidade</span><select className={selectClass} value={unit} onChange={(e) => { setUnit(e.target.value); setPage(1); }}><option value="all">Todas as unidades</option>{unitOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
            <label className={`${filtersOpen ? "col-span-2" : "hidden"} sm:col-span-1 sm:block`}><span className="sr-only">Situação</span><select className={selectClass} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="active">Em andamento</option><option value="closed">Encerradas</option><option value="unknown">Situação não informada</option><option value="all">Todas as situações</option></select></label>
            <label className={`${filtersOpen ? "col-span-2" : "hidden"} sm:col-span-1 sm:block`}><span className="sr-only">Filtrar por prazo</span><select className={selectClass} value={deadlineFilter} onChange={(e) => { setDeadlineFilter(e.target.value as DeadlineFilter); setPage(1); }}><option value="all">Todos os prazos</option><option value="overdue">Em atraso</option><option value="today">Vence hoje</option><option value="soon">Vence em até 7 dias</option><option value="on-time">No prazo</option><option value="no-deadline">Sem prazo cadastrado</option><option value="unknown">Prazo indisponível</option></select></label>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            {!queue.error && !queue.isLoading && <p className="text-xs text-muted-foreground"><strong className="text-foreground">{filtered.length}</strong> de {cases.length} manifestações autorizadas correspondem aos filtros atuais</p>}
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 text-xs text-muted-foreground"><ArrowDownUp className="h-3.5 w-3.5" /><span>Ordenar</span>
                <select className="h-8 rounded-md border bg-background px-2 text-xs text-foreground" value={sort} onChange={(e) => setSort(e.target.value)}><option value="deadline">Prazo mais urgente</option><option value="recent">Mais recentes</option><option value="protocol">Protocolo</option></select>
              </label>
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={clearFilters}><FilterX className="mr-1.5 h-3.5 w-3.5" />Limpar filtros</Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {queue.isLoading ? <div className="space-y-3 p-5" aria-label="Carregando manifestações">{[0, 1, 2, 3].map((n) => <div key={n} className="h-[76px] animate-pulse rounded-md bg-muted" />)}</div>
            : !queue.error && cases.length === 0 ? <div className="px-6 py-12 text-center"><Inbox className="mx-auto h-8 w-8 text-muted-foreground/60" /><h3 className="mt-3 font-semibold">Nenhuma manifestação disponível</h3><p className="mt-1 text-sm text-muted-foreground">Não há registros para os papéis e unidades atribuídos à sua conta.</p></div>
            : !queue.error && filtered.length === 0 ? <div className="px-6 py-12 text-center"><Search className="mx-auto h-8 w-8 text-muted-foreground/60" /><h3 className="mt-3 font-semibold">Nenhum resultado com estes filtros</h3><p className="mt-1 text-sm text-muted-foreground">Altere a busca ou limpe os filtros para ver outras manifestações.</p><Button className="mt-4" variant="outline" onClick={clearFilters}>Limpar filtros</Button></div>
            : !queue.error && <div className="divide-y">
              {visible.map((item) => {
                const deadline = caseDeadline(item, now);
                const isSelected = item.id === selectedId;
                return <button key={item.id} type="button" ref={isSelected ? selectedRowRef : undefined} disabled={mutationPending} aria-pressed={isSelected} onClick={(event) => {
                  selectedRowRef.current = event.currentTarget;
                  if (selectedId !== item.id) { setSelectedId(item.id); resetDrafts(); }
                }} className={`grid w-full gap-x-4 gap-y-2 px-4 py-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary md:grid-cols-[minmax(0,1fr)_180px_165px] md:items-center ${isSelected ? "bg-primary/[0.055] shadow-[inset_3px_0_0_hsl(var(--primary))]" : ""}`}>
                  <div className="min-w-0">
                     <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs font-semibold tracking-wide text-primary">{item.protocol}</span><span className="rounded-sm border bg-background px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{item.domain === "ESIC" ? "e-SIC" : "Ouvidoria"}</span><span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${situationTone(item.state)}`}>{item.stateLabel}</span></div>
                    <p className="mt-1.5 truncate text-sm font-semibold text-foreground">{item.title}</p>
                    <p className="mt-1 truncate text-xs text-muted-foreground">{item.unitName ?? "Sem unidade"} · Recebida {formatDate(item.receivedAt)}{item.isAnonymous ? " · Anônima" : ""}</p>
                     {item.forwarding && <p className="mt-1 min-w-0 break-words text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                       Encaminhada: {item.forwarding.fromUnitName ?? "Unidade não disponível"} → {item.forwarding.toUnitName ?? "Unidade não disponível"}
                     </p>}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground"><Users className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{item.unitName ?? "Sem unidade"}</span></div>
                  <div className="flex flex-wrap items-center justify-between gap-2 md:flex-col md:items-end"><span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${deadlineTone(deadline.kind)}`}><Clock3 className="h-3 w-3" />{deadline.label}</span><span className="text-[11px] text-muted-foreground">{item.currentDueAt ? formatDate(item.currentDueAt) : ""}</span></div>
                </button>;
              })}
            </div>}
          {!queue.error && filtered.length > PAGE_SIZE && <div className="flex items-center justify-between border-t px-4 py-3">
            <p className="text-xs text-muted-foreground">Página {currentPage} de {pages}</p><div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={currentPage <= 1} onClick={() => setPage(Math.max(1, currentPage - 1))}><ChevronLeft className="mr-1 h-4 w-4" />Anterior</Button>
              <Button size="sm" variant="outline" disabled={currentPage >= pages} onClick={() => setPage(Math.min(pages, currentPage + 1))}>Próxima<ChevronRight className="ml-1 h-4 w-4" /></Button>
            </div>
          </div>}
        </CardContent>
      </Card>

      <Dialog open={Boolean(selectedId)} onOpenChange={(open) => { if (!open) closeDetails(); }}>
        <DialogContent
          hideCloseButton
          overlayClassName="bg-slate-950/35 backdrop-blur-[1px]"
          className="flex max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-6xl flex-col gap-0 overflow-hidden p-0 sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100%-2rem)]"
          onEscapeKeyDown={(event) => { if (mutationPending) event.preventDefault(); }}
          onInteractOutside={(event) => { if (mutationPending) event.preventDefault(); }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            selectedRowRef.current?.focus();
          }}
        >
          <header className="flex shrink-0 items-start justify-between gap-4 border-b bg-muted/25 px-4 py-4 sm:px-6">
            <div className="min-w-0">
              <DialogTitle className="text-lg">Detalhes e tramitação</DialogTitle>
               <DialogDescription className="mt-1">{selected ? <><span className="mr-2">{selected.protocol}</span><span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${situationTone(selected.state)}`}>{selected.stateLabel}</span></> : "Carregando dados autorizados da manifestação."}</DialogDescription>
            </div>
            <Button type="button" variant="outline" size="sm" className="shrink-0" disabled={mutationPending} onClick={closeDetails}>Fechar detalhes</Button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {detail.isLoading ? <div className="space-y-3"><div className="h-20 animate-pulse rounded-md bg-muted" /><div className="h-32 animate-pulse rounded-md bg-muted" /></div>
            : detail.error ? <div role="alert" className="flex items-center justify-between gap-3 rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"><span>{detail.error.message}</span><Button size="sm" variant="outline" onClick={() => void detail.refetch()}>Tentar novamente</Button></div>
             : detail.data && <div className="space-y-6">
               <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,.8fr)]">
              <div className="space-y-5">
                <section className="grid gap-x-6 gap-y-3 rounded-lg border bg-muted/25 p-4 text-sm sm:grid-cols-2">
                  <Info label="Tipo" value={detail.data.typeLabel} /><Info label="Assunto" value={`${detail.data.subjectName ?? "Não informado"}${detail.data.categoryName ? ` · ${detail.data.categoryName}` : ""}`} />
                  <Info label="Unidade responsável" value={detail.data.unitName ?? "Não atribuída"} /><Info label="Recebida" value={formatDate(detail.data.receivedAt)} />
                  <Info label="Prazo atual" value={formatDate(detail.data.currentDueAt)} /><Info label="Identificação" value={detail.data.isAnonymous ? "Anônima" : detail.data.identity?.name ?? "Não informada"} />
                  <Info label="Situação do prazo" value={caseDeadline(detail.data, now).label} />
                  {!detail.data.isAnonymous && detail.data.identity && <Info label="Contato" value={[detail.data.identity.email, detail.data.identity.phone].filter(Boolean).join(" · ") || "Não informado"} />}
                </section>
                <section><h3 className="font-semibold">{detail.data.title}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{detail.data.description}</p></section>
                {detail.data.priorityRequest && <section className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                  <h3 className="font-semibold">Pedido de prioridade — sujeito à análise</h3>
                  <p className="whitespace-pre-wrap">{detail.data.priorityRequest.reason}</p>
                </section>}
                 {detail.data.attachments.length > 0 && <section className="space-y-2"><h3 className="font-semibold">Documentos anexados</h3><ul className="divide-y rounded-lg border">{detail.data.attachments.map((attachment) => <li key={attachment.id} className="px-3 py-2.5"><div className="min-w-0"><AttachmentPreview name={attachment.originalName} label={attachment.originalName} mimeType={attachment.verifiedMimeType} url={`${API}/${selectedId}/attachments/${attachment.id}`} /><p className="mt-1 text-xs text-muted-foreground">{attachment.kind === "response" ? "Documento da resposta" : "Documento enviado pelo cidadão"} · {(attachment.byteLength / (1024 * 1024)).toFixed(2)} MB</p></div></li>)}</ul></section>}
                {detail.data.state === "EM_ANALISE" && !detail.data.isTerminal && <form className="space-y-3 rounded-lg border border-primary/25 bg-primary/[.025] p-4" onSubmit={(event) => { event.preventDefault(); if (!mutationPending) sendResponse.mutate(); }}>
                  <div><h3 className="flex items-center gap-2 font-semibold"><Send className="h-4 w-4 text-primary" />Responder ao cidadão</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">A resposta será publicada no acompanhamento pelo protocolo. A situação da manifestação não será alterada.</p></div>
                  <label className="block text-sm font-medium">Resposta pública<Textarea className="mt-1" required maxLength={5000} rows={5} value={responseText} onChange={(event) => setResponseText(event.target.value)} placeholder="Escreva uma resposta objetiva para o cidadão." /><span className="mt-1 block text-right text-xs text-muted-foreground">{responseText.length}/5000</span></label>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">Documentos da resposta <span className="font-normal text-muted-foreground">(PDF, JPEG ou PNG; até 5 arquivos)</span></p><label className={`inline-flex h-9 cursor-pointer items-center rounded-md border border-input bg-background px-3 text-sm font-medium hover:bg-accent ${responseFiles.length >= 5 || mutationPending ? "pointer-events-none opacity-50" : ""}`}><Upload className="mr-2 h-4 w-4" />{uploadResponse.isPending ? "Enviando…" : "Anexar documento"}<input className="sr-only" type="file" accept="application/pdf,image/jpeg,image/png" multiple disabled={responseFiles.length >= 5 || mutationPending} onChange={(event) => { const files = Array.from(event.currentTarget.files ?? []); if (files.length) uploadResponse.mutate(files); event.currentTarget.value = ""; }} /></label></div>
                    {responseFiles.length > 0 && <ul className="space-y-2">{responseFiles.map((file) => <li key={file.id} className="flex min-w-0 items-center justify-between gap-2 rounded-md border bg-background p-2 text-xs"><span className="truncate">{file.name} · {(file.byteLength / (1024 * 1024)).toFixed(2)} MB</span><Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`Remover ${file.name}`} disabled={mutationPending} onClick={() => discardResponseFile.mutate(file)}><X className="h-4 w-4" /></Button></li>)}</ul>}
                    <p className="text-xs text-muted-foreground">{responseFiles.length}/5 arquivo(s) · limite total de 10 MB</p>
                  </div>
                  {responseNotice && <p role="status" className={`rounded-md p-3 text-sm ${sendResponse.isError || uploadResponse.isError || discardResponseFile.isError ? "bg-rose-50 text-rose-800" : "bg-secondary"}`}>{responseNotice}</p>}
                  <Button type="submit" disabled={mutationPending || !responseText.trim()}>{sendResponse.isPending ? "Enviando resposta…" : "Enviar resposta"}</Button>
                </form>}
              </div>
              <div className="space-y-4">
                <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs leading-relaxed text-sky-950"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />Dados pessoais exibidos somente conforme as permissões e a unidade autorizada da equipe.</div>
                {extensionNotice && <p role="status" className="rounded-md bg-secondary p-3 text-sm">{extensionNotice}</p>}
                {notice && <p role="status" className="rounded-md bg-secondary p-3 text-sm">{notice}</p>}
                 {detail.data.extension.allowed && <ActionDisclosure title="Prorrogar prazo" open={extensionOpen} onOpenChange={setExtensionOpen} disabled={mutationPending}>
                   <form className="space-y-3 px-4 pb-4" onSubmit={(event) => { event.preventDefault(); extension.mutate(); }}>
                   <p className="text-xs leading-relaxed text-muted-foreground">Limite restante: {detail.data.extension.remainingDays} dia(s), conforme a regra registrada no recebimento. A justificativa é interna.</p>
                   <label className="block text-sm font-medium">Dias adicionais<Input className="mt-1" type="number" min={1} max={detail.data.extension.remainingDays} step={1} required value={extensionDays} onChange={(event) => setExtensionDays(event.target.value)} /></label>
                   <label className="block text-sm font-medium">Justificativa interna (obrigatória)<Textarea className="mt-1" required maxLength={5000} rows={3} value={extensionReason} onChange={(event) => setExtensionReason(event.target.value)} /></label>
                   <Button type="submit" disabled={mutationPending || !extensionReason.trim() || !Number.isInteger(Number(extensionDays)) || Number(extensionDays) < 1 || Number(extensionDays) > detail.data.extension.remainingDays}>{extension.isPending ? "Salvando…" : "Prorrogar e registrar"}</Button>
                   </form>
                 </ActionDisclosure>}
                 {detail.data.availableTransitions.length > 0 ? <ActionDisclosure title="Alterar situação" open={transitionOpen} onOpenChange={setTransitionOpen} disabled={mutationPending}>
                   <form className="space-y-3 px-4 pb-4" onSubmit={(event) => { event.preventDefault(); transition.mutate(); }}>
                   <p className="text-xs text-muted-foreground">Escolha a situação da manifestação.</p>
                  <label className="block text-sm font-medium">Situação<select className={`${selectClass} mt-1`} value={toState || detail.data.state} onChange={(event) => setToState(event.target.value)} required>
                    {manifestationSituations.map((item) => <option key={item.code} value={item.code} disabled={item.code !== detail.data.state && !detail.data.availableTransitions.some((transition) => transition.toState === item.code)}>{item.label}</option>)}
                  </select></label>
                  <label className="block text-sm font-medium">Nota interna (não aparece para o cidadão)<Textarea className="mt-1" value={internalNote} onChange={(event) => setInternalNote(event.target.value)} maxLength={5000} rows={3} /></label>
                  <label className="block text-sm font-medium">Atualização pública (opcional)<Textarea className="mt-1" value={publicNote} onChange={(event) => setPublicNote(event.target.value)} maxLength={5000} rows={3} /></label>
                  <Button type="submit" disabled={mutationPending || !toState || toState === detail.data.state}>{transition.isPending ? "Salvando…" : "Salvar atualização"}</Button>
                   </form>
                 </ActionDisclosure> : <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Esta manifestação está encerrada. Somente administradores podem alterar a situação.</p>}
                   {detail.data.state === "EM_ANALISE" && !detail.data.isTerminal && <ActionDisclosure title="Encaminhar para outra unidade" icon={<CornerUpRight className="h-4 w-4 text-primary" />} open={forwardOpen} onOpenChange={setForwardOpen} disabled={mutationPending}>
                    <form className="space-y-3 px-4 pb-4" onSubmit={(event) => { event.preventDefault(); if (!mutationPending) forward.mutate(); }}>
                    <p className="text-xs leading-relaxed text-muted-foreground">A equipe vinculada ao destino poderá atuar nesta manifestação. O acesso restrito à unidade de origem será transferido; administradores e gestores gerais continuam acompanhando.</p>
                   <label className="block text-sm font-medium">Unidade de destino<select className={`${selectClass} mt-1`} value={forwardUnitId} onChange={(event) => setForwardUnitId(event.target.value)} required disabled={units.isLoading || units.isError}>
                     <option value="">{units.isLoading ? "Carregando unidades…" : units.isError ? "Unidades indisponíveis" : "Selecione uma unidade"}</option>
                     {(units.data ?? []).filter((item) => item.id !== detail.data.unitId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                   </select>{units.isError && <span role="alert" className="mt-1 block text-xs text-rose-700">{units.error.message} <button type="button" className="underline" onClick={() => void units.refetch()}>Tentar novamente</button></span>}</label>
                   <label className="block text-sm font-medium">Motivo do encaminhamento<Textarea className="mt-1" required maxLength={5000} rows={3} value={forwardReason} onChange={(event) => setForwardReason(event.target.value)} placeholder="Explique por que outra unidade deve tratar esta manifestação." /></label>
                   {forwardNotice && <p role="status" className={`rounded-md p-3 text-sm ${forward.isError ? "bg-rose-50 text-rose-800" : "bg-secondary"}`}>{forwardNotice}</p>}
                   <Button type="submit" variant="outline" disabled={mutationPending || !forwardUnitId || !forwardReason.trim()}>{forward.isPending ? "Encaminhando…" : "Encaminhar manifestação"}</Button>
                    </form>
                  </ActionDisclosure>}
                 {detail.data.history.length > 0 && <section className="space-y-3"><h3 className="font-semibold">Histórico</h3><div className="relative space-y-3 before:absolute before:bottom-3 before:left-[7px] before:top-2 before:w-px before:bg-border">{detail.data.history.map((entry, index) => <div key={`${entry.createdAt}-${index}`} className="relative pl-6"><span className="absolute left-1 top-1.5 h-2 w-2 rounded-full bg-primary ring-4 ring-background" /><div className="rounded-lg border p-3 text-sm">
                    <p className="font-medium">{entry.action === "MANIFESTATION_DEADLINE_EXTENDED" ? "Prorrogação de prazo" : entry.action === "MANIFESTATION_RESPONSE_SENT" ? "Resposta enviada ao cidadão" : entry.action === "MANIFESTATION_FORWARDED" ? "Manifestação encaminhada" : !entry.fromState ? "Manifestação registrada" : `Situação: ${manifestationSituationLabel(entry.toState)}`}</p>
                   <p className="text-xs text-muted-foreground">{formatDate(entry.createdAt)}{entry.actorId ? ` · Responsável: ${entry.actorId}` : ""}</p>
                   {entry.newDueAt && <p className="mt-2 text-xs">Prazo anterior: {formatDate(entry.previousDueAt ?? null)} · Novo prazo: {formatDate(entry.newDueAt)}</p>}
                   {entry.internalNote && <p className="mt-2 text-sm">{entry.internalNote}</p>}{entry.publicNote && <p className="mt-2 text-sm text-primary">Visível ao cidadão: {entry.publicNote}</p>}
                 </div></div>)}</div></section>}
                  {detail.data.canDelete && <section className="space-y-2 rounded-lg border border-rose-200 bg-rose-50 p-4">
                    <h3 className="font-semibold text-rose-900">Excluir manifestação</h3>
                    <p className="text-xs leading-relaxed text-rose-800">Remove o protocolo da fila e do acompanhamento público. O registro, os anexos e a auditoria são mantidos.</p>
                    <Button type="button" variant="destructive" disabled={mutationPending} onClick={() => { setDeleteReason(""); deleteManifestation.reset(); setDeleteOpen(true); }}>
                      <Trash2 className="mr-2 h-4 w-4" />Excluir manifestação
                    </Button>
                  </section>}
               </div>
                 </div>
             </div>}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={deleteOpen} onOpenChange={(open) => { if (!deleteManifestation.isPending) setDeleteOpen(open); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogTitle>Confirmar exclusão da manifestação</DialogTitle>
          <DialogDescription className="mt-2">
            Esta ação retira o protocolo da fila e da consulta pública. Os dados e anexos permanecem preservados para manter o histórico auditável.
          </DialogDescription>
          <form className="mt-4 space-y-4" onSubmit={(event) => { event.preventDefault(); if (deleteReason.trim().length >= 5) deleteManifestation.mutate(); }}>
            <label className="block text-sm font-medium">Justificativa da exclusão
              <Textarea className="mt-1" required minLength={5} maxLength={1000} rows={4} value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} placeholder="Informe por que a manifestação está sendo retirada." />
            </label>
            {deleteManifestation.error && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{deleteManifestation.error.message}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={deleteManifestation.isPending} onClick={() => setDeleteOpen(false)}>Cancelar</Button>
              <Button type="submit" variant="destructive" disabled={deleteManifestation.isPending || deleteReason.trim().length < 5}>
                {deleteManifestation.isPending ? "Excluindo…" : "Confirmar exclusão"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Metric({ label, value, icon, emphasis = "default" }: { label: string; value?: number; icon: ReactNode; emphasis?: "default" | "rose" | "amber" | "green" }) {
  const colors = {
    default: "text-primary bg-primary/10",
    rose: "text-rose-700 bg-rose-100",
    amber: "text-amber-800 bg-amber-100",
    green: "text-emerald-800 bg-emerald-100",
  };
  return <Card className="border shadow-none"><CardContent className="flex min-h-[82px] items-center gap-3 p-3.5">
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${colors[emphasis]}`}>{icon}</span>
    <div className="min-w-0"><p className="text-2xl font-bold leading-none tabular-nums">{value === undefined ? <span className="inline-block h-6 w-9 animate-pulse rounded bg-muted" /> : value}</p><p className="mt-1.5 text-[11px] leading-tight text-muted-foreground">{label}</p></div>
  </CardContent></Card>;
}

function ActionDisclosure({ title, icon, open, onOpenChange, disabled, children }: {
  title: string;
  icon?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled: boolean;
  children: ReactNode;
}) {
  const contentId = useId();
  const titleId = useId();
  return (
    <section className="overflow-hidden rounded-lg border bg-background">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60"
        aria-expanded={open}
        aria-controls={contentId}
        disabled={disabled}
        onClick={() => onOpenChange(!open)}
      >
        <span id={titleId} className="flex min-w-0 items-center gap-2 font-semibold">{icon}{title}</span>
        <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <div id={contentId} role="region" aria-labelledby={titleId} hidden={!open} className="border-t">
        {children}
      </div>
    </section>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-0.5 break-words font-medium">{value}</p></div>;
}