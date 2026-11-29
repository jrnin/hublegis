import "./_group.css";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "./_query";
import {
  AlertCircle, ArrowDownUp, CalendarClock, Check, ChevronLeft, ChevronRight,
  Clock3, FileText, Filter, FilterX, Inbox, LockKeyhole, RefreshCw, Search, ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "./_ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./_ui/card";
import { Input } from "./_ui/input";
import { Textarea } from "./_ui/textarea";
import { caseDeadline, caseMetrics, filterCases, sortCasesByDeadline, type CaseRow } from "./_caseOverview";

const API = "/api/ouvidoria-esic/staff/manifestations";
const PAGE_SIZE = 10;
type CaseDetails = CaseRow & {
  description: string;
  typeLabel: string;
  subjectName: string | null;
  categoryName: string | null;
  identity: { name: string; email: string | null; phone: string | null } | null;
  attachments: { id: string; originalName: string; verifiedMimeType: string; byteLength: number }[];
  availableTransitions: { toState: string; action: string }[];
  extension: { allowed: boolean; remainingDays: number };
  history: { action?: string; fromState: string | null; toState: string; internalNote: string | null; publicNote: string | null; actorId: string | null; previousDueAt?: string | null; newDueAt?: string | null; createdAt: string }[];
};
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
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!selectedId) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById("detalhes-manifestacao")?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById("manifestation-detail-title")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedId]);

  const queue = useQuery<CaseRow[]>({
    queryKey: [API],
    queryFn: async () => responseJson<CaseRow[]>(await fetch(API, { cache: "no-store" })),
  });
  const detail = useQuery<CaseDetails>({
    queryKey: [API, selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => responseJson<CaseDetails>(await fetch(`${API}/${selectedId}`, { cache: "no-store" })),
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
      setNotice("Andamento atualizado.");
      setInternalNote(""); setPublicNote(""); setToState("");
      await Promise.all([queue.refetch(), detail.refetch()]);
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

  const cases = queue.data ?? [];
  const metrics = useMemo(() => queue.data ? caseMetrics(queue.data, now) : null, [queue.data, now]);
  const stateOptions = useMemo(() => Array.from(new Map(cases.map((item) =>
    [`${item.domain}:${item.state}`, { value: `${item.domain}:${item.state}`, label: `${item.stateLabel} · ${item.domain === "ESIC" ? "e-SIC" : "Ouvidoria"}` }]
  )).values()).sort((a, b) => a.label.localeCompare(b.label, "pt-BR")), [cases]);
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
            <label className={`${filtersOpen ? "col-span-2" : "hidden"} sm:col-span-1 sm:block`}><span className="sr-only">Estado</span><select className={selectClass} value={state} onChange={(e) => { setState(e.target.value); setPage(1); }}><option value="all">Todos os estados</option>{stateOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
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
                return <button key={item.id} type="button" disabled={extension.isPending || transition.isPending} aria-pressed={isSelected} onClick={() => {
                  if (selectedId !== item.id) { setSelectedId(item.id); resetDrafts(); }
                }} className={`grid w-full gap-x-4 gap-y-2 px-4 py-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary md:grid-cols-[minmax(0,1fr)_180px_165px] md:items-center ${isSelected ? "bg-primary/[0.055] shadow-[inset_3px_0_0_hsl(var(--primary))]" : ""}`}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs font-semibold tracking-wide text-primary">{item.protocol}</span><span className="rounded-sm border bg-background px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{item.domain === "ESIC" ? "e-SIC" : "Ouvidoria"}</span><span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">{item.stateLabel}</span></div>
                    <p className="mt-1.5 truncate text-sm font-semibold text-foreground">{item.title}</p>
                    <p className="mt-1 truncate text-xs text-muted-foreground">{item.unitName ?? "Sem unidade"} · Recebida {formatDate(item.receivedAt)}{item.isAnonymous ? " · Anônima" : ""}</p>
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

      {selectedId && <Card className="scroll-mt-4" id="detalhes-manifestacao">
        <CardHeader className="border-b bg-muted/25">
          <div className="flex items-center justify-between gap-3"><CardTitle className="text-lg" id="manifestation-detail-title" tabIndex={-1}>Detalhes e tramitação</CardTitle><Button variant="ghost" size="sm" disabled={extension.isPending || transition.isPending} onClick={() => { setSelectedId(""); resetDrafts(); }}>Fechar detalhes</Button></div>
          <CardDescription>{selected ? `${selected.protocol} · ${selected.stateLabel}` : "Carregando dados autorizados da manifestação."}</CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          {detail.isLoading ? <div className="space-y-3"><div className="h-20 animate-pulse rounded-md bg-muted" /><div className="h-32 animate-pulse rounded-md bg-muted" /></div>
            : detail.error ? <div role="alert" className="flex items-center justify-between gap-3 rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"><span>{detail.error.message}</span><Button size="sm" variant="outline" onClick={() => void detail.refetch()}>Tentar novamente</Button></div>
            : detail.data && <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,.8fr)]">
              <div className="space-y-5">
                <section className="grid gap-x-6 gap-y-3 rounded-lg border bg-muted/25 p-4 text-sm sm:grid-cols-2">
                  <Info label="Tipo" value={detail.data.typeLabel} /><Info label="Assunto" value={`${detail.data.subjectName ?? "Não informado"}${detail.data.categoryName ? ` · ${detail.data.categoryName}` : ""}`} />
                  <Info label="Unidade responsável" value={detail.data.unitName ?? "Não atribuída"} /><Info label="Recebida" value={formatDate(detail.data.receivedAt)} />
                  <Info label="Prazo atual" value={formatDate(detail.data.currentDueAt)} /><Info label="Identificação" value={detail.data.isAnonymous ? "Anônima" : detail.data.identity?.name ?? "Não informada"} />
                  <Info label="Situação do prazo" value={caseDeadline(detail.data, now).label} />
                  {!detail.data.isAnonymous && detail.data.identity && <Info label="Contato" value={[detail.data.identity.email, detail.data.identity.phone].filter(Boolean).join(" · ") || "Não informado"} />}
                </section>
                <section><h3 className="font-semibold">{detail.data.title}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{detail.data.description}</p></section>
                {detail.data.attachments.length > 0 && <section className="space-y-2"><h3 className="font-semibold">Documentos anexados</h3><ul className="divide-y rounded-lg border">{detail.data.attachments.map((attachment) => <li key={attachment.id}><a className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm text-primary hover:bg-muted/40" href={`${API}/${selectedId}/attachments/${attachment.id}`}><span className="truncate">{attachment.originalName}</span><span className="shrink-0 text-xs text-muted-foreground">{(attachment.byteLength / (1024 * 1024)).toFixed(2)} MB</span></a></li>)}</ul></section>}
                {detail.data.history.length > 0 && <section className="space-y-3"><h3 className="font-semibold">Histórico</h3><div className="relative space-y-3 before:absolute before:bottom-3 before:left-[7px] before:top-2 before:w-px before:bg-border">{detail.data.history.map((entry, index) => <div key={`${entry.createdAt}-${index}`} className="relative pl-6"><span className="absolute left-1 top-1.5 h-2 w-2 rounded-full bg-primary ring-4 ring-background" /><div className="rounded-lg border p-3 text-sm">
                  <p className="font-medium">{entry.action === "MANIFESTATION_DEADLINE_EXTENDED" ? "Prorrogação de prazo" : <>{entry.fromState ? `${entry.fromState} → ` : ""}{entry.toState}</>}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(entry.createdAt)}{entry.actorId ? ` · Responsável: ${entry.actorId}` : ""}</p>
                  {entry.newDueAt && <p className="mt-2 text-xs">Prazo anterior: {formatDate(entry.previousDueAt ?? null)} · Novo prazo: {formatDate(entry.newDueAt)}</p>}
                  {entry.internalNote && <p className="mt-2 text-sm">{entry.internalNote}</p>}{entry.publicNote && <p className="mt-2 text-sm text-primary">Visível ao cidadão: {entry.publicNote}</p>}
                </div></div>)}</div></section>}
              </div>
              <div className="space-y-4">
                <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs leading-relaxed text-sky-950"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />Dados pessoais exibidos somente conforme as permissões e a unidade autorizada da equipe.</div>
                {extensionNotice && <p role="status" className="rounded-md bg-secondary p-3 text-sm">{extensionNotice}</p>}
                {notice && <p role="status" className="rounded-md bg-secondary p-3 text-sm">{notice}</p>}
                {detail.data.extension.allowed && <form className="space-y-3 rounded-lg border p-4" onSubmit={(event) => { event.preventDefault(); extension.mutate(); }}>
                  <div><h3 className="font-semibold">Prorrogar prazo</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Limite restante: {detail.data.extension.remainingDays} dia(s), conforme a regra registrada no recebimento. A justificativa é interna.</p></div>
                  <label className="block text-sm font-medium">Dias adicionais<Input className="mt-1" type="number" min={1} max={detail.data.extension.remainingDays} step={1} required value={extensionDays} onChange={(event) => setExtensionDays(event.target.value)} /></label>
                  <label className="block text-sm font-medium">Justificativa interna (obrigatória)<Textarea className="mt-1" required maxLength={5000} rows={3} value={extensionReason} onChange={(event) => setExtensionReason(event.target.value)} /></label>
                  <Button type="submit" disabled={extension.isPending || transition.isPending || !extensionReason.trim() || !Number.isInteger(Number(extensionDays)) || Number(extensionDays) < 1 || Number(extensionDays) > detail.data.extension.remainingDays}>{extension.isPending ? "Salvando…" : "Prorrogar e registrar"}</Button>
                </form>}
                {detail.data.availableTransitions.length > 0 ? <form className="space-y-3 rounded-lg border p-4" onSubmit={(event) => { event.preventDefault(); transition.mutate(); }}>
                  <div><h3 className="font-semibold">Atualizar andamento</h3><p className="mt-1 text-xs text-muted-foreground">As opções refletem as transições autorizadas para seu papel.</p></div>
                  <label className="block text-sm font-medium">Próximo estado<select className={`${selectClass} mt-1`} value={toState} onChange={(event) => setToState(event.target.value)} required><option value="">Selecione a transição</option>{detail.data.availableTransitions.map((item) => <option key={item.toState} value={item.toState}>{item.action}</option>)}</select></label>
                  <label className="block text-sm font-medium">Nota interna (não aparece para o cidadão)<Textarea className="mt-1" value={internalNote} onChange={(event) => setInternalNote(event.target.value)} maxLength={5000} rows={3} /></label>
                  <label className="block text-sm font-medium">Atualização pública (opcional)<Textarea className="mt-1" value={publicNote} onChange={(event) => setPublicNote(event.target.value)} maxLength={5000} rows={3} /></label>
                  <Button type="submit" disabled={transition.isPending || extension.isPending || !toState}>{transition.isPending ? "Salvando…" : "Salvar atualização"}</Button>
                </form> : <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Não há transições permitidas para este estado e seu papel.</p>}
              </div>
            </div>}
        </CardContent>
      </Card>}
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

function Info({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-0.5 break-words font-medium">{value}</p></div>;
}