import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownRight,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  ExternalLink,
  FileText,
  History,
  Landmark,
  Paperclip,
  RefreshCw,
  Scale,
  Vote,
} from "lucide-react";
import type { CouncilorDashboardResponse } from "@shared/councilorDashboard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Link } from "wouter";

const PANEL_PATH = "/gestao-sessoes/painel-vereador";

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Data não informada"
    : new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).format(date);
}

function formatTime(value: string) {
  return value?.slice(0, 5) || "Horário não informado";
}

function sessionTimestamp(eventDate: string, eventTime: string) {
  const dateValue = eventDate.includes("T")
    ? eventDate
    : `${eventDate.slice(0, 10)}T${formatTime(eventTime)}:00`;
  const timestamp = new Date(dateValue).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    presente: "Presente",
    ausente: "Ausente",
    justificada: "Justificada",
    justificado: "Justificada",
    publicada: "Pauta publicada",
    publicado: "Pauta publicada",
    execucao: "Em andamento",
    encerrada: "Encerrada",
    concluida: "Concluída",
    cancelada: "Cancelada",
  };
  return labels[status.toLocaleLowerCase("pt-BR")] ?? status;
}

function attendanceTone(status: string) {
  const value = status.toLocaleLowerCase("pt-BR");
  if (value.includes("presen")) return "border-teal-200 bg-teal-50 text-teal-800";
  if (value.includes("ausent")) return "border-rose-200 bg-rose-50 text-rose-800";
  if (value.includes("just")) return "border-amber-200 bg-amber-50 text-amber-800";
  return "border-stone-200 bg-stone-50 text-stone-700";
}

function voteLabel(choice: string) {
  const labels: Record<string, string> = {
    a_favor: "A favor",
    contra: "Contra",
    abstencao: "Abstenção",
    abstenção: "Abstenção",
    sim: "Sim",
    nao: "Não",
    não: "Não",
    obstrucao: "Obstrução",
    obstrução: "Obstrução",
  };
  return labels[choice.toLocaleLowerCase("pt-BR")] ?? choice;
}

function Metric({
  label,
  value,
  note,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof FileText;
  accent: string;
}) {
  return (
    <div className="group rounded-xl border border-[#dedfd5] bg-[#fffefa] p-4 transition-transform duration-200 hover:-translate-y-0.5 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-[#69746d]">{label}</p>
          <p className="mt-2 font-mono text-[1.8rem] font-semibold leading-none tracking-tight text-[#172d25]">{value}</p>
        </div>
        <span className={`rounded-lg p-2.5 ${accent}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-[#777e77]">{note}</p>
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
  icon: Icon,
  trailing,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  icon: typeof CalendarDays;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e9eee8] text-[#315b48]">
          <Icon className="h-[17px] w-[17px]" aria-hidden="true" />
        </span>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#758078]">{eyebrow}</p>
          <h2 className="mt-1 font-semibold tracking-tight text-[#1c3028]">{title}</h2>
          {description && <p className="mt-1 text-sm text-[#737b74]">{description}</p>}
        </div>
      </div>
      {trailing}
    </div>
  );
}

export default function CouncilorDashboard() {
  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const url = `/api/councilor-panel/dashboard?exercise=${selectedYear}`;
  const { data, isLoading, isError, refetch, isFetching } = useQuery<CouncilorDashboardResponse>({
    queryKey: [url],
  });

  const years = useMemo(() => data?.exerciseYears ?? [], [data?.exerciseYears]);

  useEffect(() => {
    if (years.length > 0 && !years.includes(Number(selectedYear))) {
      setSelectedYear(String(years[0]));
    }
  }, [years, selectedYear]);

  if (isLoading || (!data && isFetching)) {
    return (
      <main className="min-h-[100dvh] bg-[#f4f3ed] px-4 py-7 sm:px-7 lg:px-10">
        <div className="mx-auto max-w-7xl animate-pulse space-y-6">
          <div className="h-36 rounded-2xl bg-[#e5e6dd]" />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((item) => <div key={item} className="h-28 rounded-xl bg-[#e5e6dd]" />)}
          </div>
          <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="h-80 rounded-xl bg-[#e5e6dd]" />
            <div className="h-80 rounded-xl bg-[#e5e6dd]" />
          </div>
          <p className="text-center text-sm text-[#737b74]">Carregando seus registros legislativos…</p>
        </div>
      </main>
    );
  }

  if (isError || !data) {
    return (
      <main className="flex min-h-[70dvh] items-center justify-center bg-[#f4f3ed] px-4 py-10">
        <Card className="w-full max-w-lg border-[#dedfd5] bg-[#fffefa] shadow-sm">
          <CardContent className="flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f6e9df] text-[#8a5132]">
              <CircleHelp className="h-5 w-5" aria-hidden="true" />
            </span>
            <h1 className="mt-5 text-lg font-semibold text-[#1c3028]">Não foi possível carregar seu painel</h1>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#737b74]">
              Seus registros não estão disponíveis neste momento. Tente novamente; nenhum dado foi presumido.
            </p>
            <Button onClick={() => refetch()} className="mt-6 bg-[#315b48] text-white hover:bg-[#254a39]">
              <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" /> Tentar novamente
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  const { metrics } = data;
  const sessions = data.calendar;
  const serverTimestamp = new Date(data.serverTime).getTime();
  const nextSession = sessions
    .filter((session) => {
      const timestamp = sessionTimestamp(session.eventDate, session.eventTime);
      return timestamp !== null && (Number.isNaN(serverTimestamp) || timestamp >= serverTimestamp);
    })
    .sort((left, right) =>
      (sessionTimestamp(left.eventDate, left.eventTime) ?? Infinity) -
      (sessionTimestamp(right.eventDate, right.eventTime) ?? Infinity)
    )[0];
  const nextPanelSession = nextSession
    ? data.sessions.find((session) => session.event.id === nextSession.id)
    : undefined;
  const nextAgendaItems = nextPanelSession?.agenda.sections.flatMap((section) =>
    section.items.map((item) => ({ ...item, agendaSectionTitle: section.title }))
  ) ?? [];
  const noYearData = years.length === 0 && metrics.sessionsWithAttendance === 0 &&
    metrics.activitiesAuthored === 0 && metrics.associatedDocuments === 0 &&
    data.attendanceHistory.length === 0 && data.recentVotes.length === 0 && sessions.length === 0;

  return (
    <main className="min-h-[100dvh] bg-[#f4f3ed] px-4 py-6 text-[#24332c] sm:px-7 sm:py-8 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="relative overflow-hidden rounded-2xl bg-[#173b2d] px-5 py-6 text-[#f5f2e8] shadow-[0_12px_32px_-20px_rgba(22,56,42,0.65)] sm:px-8 sm:py-8">
          <div className="pointer-events-none absolute -right-7 -top-16 h-64 w-64 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -right-1 -top-10 h-48 w-48 rounded-full border border-white/10" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#c3d0c5]">
                <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
                Área do vereador
              </div>
              <h1 className="mt-3 font-semibold tracking-tight text-3xl sm:text-[2.45rem]">Seu trabalho, em pauta.</h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#d3ddd3] sm:text-[15px]">
                Acompanhe sessões, consulte seus registros e siga direto para as ações parlamentares.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {years.length > 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-3 py-2">
                  <span className="text-xs text-[#d3ddd3]">Exercício</span>
                  <Select value={selectedYear} onValueChange={setSelectedYear}>
                    <SelectTrigger aria-label="Selecionar exercício" className="h-7 w-[88px] border-0 bg-transparent px-1 text-sm font-semibold text-white shadow-none focus:ring-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {years.map((year) => <SelectItem key={year} value={String(year)}>{year}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <Link href={PANEL_PATH} className="inline-flex h-10 items-center justify-center rounded-lg bg-[#e0c47c] px-4 text-sm font-semibold text-[#253a2d] transition-colors hover:bg-[#ebd69e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                Abrir painel da sessão <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="relative mt-6 flex items-center gap-2 border-t border-white/15 pt-4 text-xs text-[#cbd7cd]">
            <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
            Dados do exercício {metrics.exerciseYear}
            {data.serverTime && <span className="text-white/50">· atualização {new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(data.serverTime))}</span>}
          </div>
        </header>

        {noYearData ? (
          <section className="mt-6 rounded-xl border border-dashed border-[#c9cec4] bg-[#fbfaf5] px-6 py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#e9eee8] text-[#52715d]">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-semibold text-[#26382e]">Ainda não há registros neste exercício</h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-[#777e77]">
              Quando houver sessões ou registros associados a este exercício, eles aparecerão aqui.
            </p>
          </section>
        ) : (
          <>
            <section aria-label="Resumo do exercício" className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Metric label="Atividades de autoria" value={String(metrics.activitiesAuthored)} note="Atividades registradas em seu nome" icon={FileText} accent="bg-[#e9eee8] text-[#3d684f]" />
              <Metric label="Documentos associados" value={String(metrics.associatedDocuments)} note="Documentos vinculados aos seus registros" icon={Scale} accent="bg-[#f2eddd] text-[#8b7135]" />
              <Metric label="Presença nas sessões" value={metrics.attendanceRate === null ? "—" : `${metrics.attendanceRate}%`} note={`${metrics.presentSessions} presença${metrics.presentSessions === 1 ? "" : "s"} · ${metrics.sessionsWithAttendance} registro${metrics.sessionsWithAttendance === 1 ? "" : "s"} de presença`} icon={Check} accent="bg-[#e3efeb] text-[#2c6b58]" />
              <Metric label="Matérias votadas" value={String(metrics.votedMatters)} note="Votos registrados por você neste exercício" icon={Vote} accent="bg-[#f1e8e2] text-[#8b5d3c]" />
            </section>

            <section aria-label="Próxima sessão" className="mt-5">
              <Card className="overflow-hidden border-[#cfd8c9] bg-[#fffefa] shadow-none">
                <div className="border-l-[3px] border-[#b69b58]">
                  <CardHeader className="px-5 py-5 sm:px-6">
                    <SectionHeading
                      eyebrow="Preparação para a sessão"
                      title="Próxima sessão"
                      description={nextSession
                        ? `${nextSession.category} nº ${nextSession.eventNumber} · ${formatDate(nextSession.eventDate)} às ${formatTime(nextSession.eventTime)} · ${nextSession.location || "Local não informado"}`
                        : "Não há sessão futura informada para este exercício."}
                      icon={CalendarDays}
                      trailing={nextSession ? (
                        <Link href={PANEL_PATH} className="inline-flex h-9 items-center justify-center rounded-lg bg-[#315b48] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#254a39] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#557c60]">
                          Abrir painel para ações <ArrowRight className="ml-2 h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      ) : undefined}
                    />
                  </CardHeader>
                  {nextSession && (
                    <CardContent className="border-t border-[#e8e7df] bg-[#faf9f3] px-5 py-5 sm:px-6">
                      {!nextPanelSession || !["publicada", "execucao", "concluida"].includes(nextPanelSession.agenda.status) || nextAgendaItems.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-[#d6d7cd] bg-[#fffefa] px-4 py-4 text-sm text-[#737b74]">
                          A pauta ou seus itens ainda não estão disponíveis para consulta nos dados desta sessão.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#758078]">
                            Itens na pauta para conferência · {nextAgendaItems.length}
                          </p>
                          <div className="grid gap-3 md:grid-cols-2">
                            {nextAgendaItems.slice(0, 4).map((item) => {
                              const itemFiles = [
                                ...(item.activity ? [item.activity] : []),
                                ...(item.activity?.documents ?? []),
                                ...(item.document ? [item.document] : []),
                                ...item.documentVersions,
                              ];
                              const fileLinks = itemFiles.flatMap((file) =>
                                [
                                  file.viewUrl ? { href: file.viewUrl, label: file.fileName || file.description || "documento", kind: "Visualizar" } : null,
                                  file.downloadUrl ? { href: file.downloadUrl, label: file.fileName || file.description || "documento", kind: "Baixar" } : null,
                                ].filter((link): link is { href: string; label: string; kind: string } => Boolean(link))
                              );
                              const uniqueFileLinks = Array.from(
                                new Map(fileLinks.map((link) => [`${link.href}|${link.kind}`, link])).values()
                              );
                              return (
                                <article key={item.id} className="rounded-lg border border-[#e1e2d9] bg-[#fffefa] p-4">
                                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#788078]">
                                    {item.agendaSectionTitle} · {item.kind === "activity" ? "Matéria" : item.kind === "document" ? "Documento" : "Item"}
                                  </p>
                                  <h3 className="mt-1.5 text-sm font-semibold leading-snug text-[#2d4035]">
                                    {item.title || item.activity?.description || item.document?.description || "Item sem título informado"}
                                  </h3>
                                  {item.ementa && <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#747c74]">{item.ementa}</p>}
                                  {uniqueFileLinks.length ? (
                                    <div className="mt-3 flex flex-wrap gap-2">
                                      {uniqueFileLinks.map((file) => (
                                        <a
                                          key={`${item.id}-${file.href}-${file.kind}`}
                                          href={file.href}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[#d9e1d7] bg-[#f3f6f0] px-2.5 py-1.5 text-xs font-medium text-[#315b48] transition-colors hover:bg-[#e8efe5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#557c60]"
                                        >
                                          {file.kind === "Baixar" ? <Paperclip className="h-3 w-3 shrink-0" aria-hidden="true" /> : <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />}
                                          <span className="truncate">{file.kind}: {file.label}</span>
                                        </a>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="mt-3 text-xs text-[#878c84]">Nenhum arquivo para este item está disponível nos dados da pauta.</p>
                                  )}
                                </article>
                              );
                            })}
                          </div>
                          {nextAgendaItems.length > 4 && (
                            <p className="text-xs text-[#737b74]">Exibindo 4 de {nextAgendaItems.length} itens. Consulte a pauta completa no painel.</p>
                          )}
                        </div>
                      )}
                      <p className="mt-4 text-[11px] text-[#858a82]">A consulta não registra confirmação de leitura.</p>
                    </CardContent>
                  )}
                </div>
              </Card>
            </section>

            <section className="mt-7 grid items-start gap-5 lg:grid-cols-[minmax(0,1.18fr)_minmax(300px,0.82fr)]">
              <Card className="overflow-hidden border-[#dedfd5] bg-[#fffefa] shadow-none">
                <CardHeader className="border-b border-[#e8e7df] px-5 py-5 sm:px-6">
                  <SectionHeading
                    eyebrow="Agenda legislativa"
                    title="Sessões no calendário"
                    description="Consulte a programação e acesse o painel para agir."
                    icon={CalendarDays}
                    trailing={<span className="rounded-full bg-[#edf0e9] px-2.5 py-1 text-xs font-medium text-[#5d6d60]">{sessions.length} {sessions.length === 1 ? "sessão" : "sessões"}</span>}
                  />
                </CardHeader>
                <CardContent className="p-0">
                  {sessions.length ? (
                    <div className="divide-y divide-[#ecebe4]">
                      {sessions.map((session) => (
                        <article key={session.id} className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#faf9f3] sm:flex-row sm:items-center sm:justify-between sm:px-6">
                          <div className="flex min-w-0 gap-3">
                            <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-[#edf0e9] text-[#315b48]">
                              <span className="text-[9px] font-bold uppercase">{new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(new Date(session.eventDate)).replace(".", "")}</span>
                              <span className="font-mono text-lg font-semibold leading-5">{new Date(session.eventDate).getDate()}</span>
                            </div>
                            <div className="min-w-0">
                              <h3 className="truncate text-sm font-semibold text-[#26382e]">{session.category} nº {session.eventNumber}</h3>
                              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[#727b73]">
                                <span>{formatTime(session.eventTime)}</span><span aria-hidden="true">·</span><span>{session.location || "Local não informado"}</span>
                              </p>
                              <p className="mt-1.5 text-xs text-[#81877f]">
                                {session.itemCount} {session.itemCount === 1 ? "item" : "itens"} na pauta
                                {session.agendaStatus ? ` · ${statusLabel(session.agendaStatus)}` : " · Pauta ainda não publicada"}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-3 sm:justify-end">
                            {session.ready ? (
                              <Badge variant="outline" className="border-[#c6dbca] bg-[#eef5ee] text-[#3d684b]">Pauta disponível</Badge>
                            ) : (
                              <Badge variant="outline" className="border-[#e2dfd2] bg-[#f7f5ee] text-[#77715e]">Aguardando pauta</Badge>
                            )}
                            <Link href={PANEL_PATH} aria-label={`Abrir painel da sessão ${session.eventNumber}`} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#dedfd5] text-[#315b48] transition-colors hover:border-[#9bb5a0] hover:bg-[#edf2ec] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#557c60]">
                              <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </Link>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="px-6 py-12 text-center">
                      <CalendarDays className="mx-auto h-7 w-7 text-[#a4aa9f]" aria-hidden="true" />
                      <p className="mt-3 text-sm font-medium text-[#48564c]">Nenhuma sessão disponível no calendário</p>
                      <p className="mt-1 text-xs text-[#7a8179]">Não há sessões informadas para este exercício.</p>
                    </div>
                  )}
                </CardContent>
                <div className="border-t border-[#e8e7df] bg-[#faf9f3] px-5 py-3.5 sm:px-6">
                  <Link href={PANEL_PATH} className="inline-flex items-center text-xs font-semibold text-[#315b48] hover:text-[#1b422f]">
                    Ir ao painel do vereador <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </Card>

              <Card className="border-[#dedfd5] bg-[#fffefa] shadow-none">
                <CardHeader className="border-b border-[#e8e7df] px-5 py-5">
                  <SectionHeading
                    eyebrow="Sua presença"
                    title="Histórico recente"
                    description="Registros de presença informados no sistema."
                    icon={History}
                  />
                </CardHeader>
                <CardContent className="p-0">
                  {data.attendanceHistory.length ? (
                    <div className="divide-y divide-[#ecebe4]">
                      {data.attendanceHistory.slice(0, 6).map((record) => (
                        <div key={record.eventId} className="flex items-center justify-between gap-3 px-5 py-3.5">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#34443a]">{record.category} nº {record.eventNumber}</p>
                            <p className="mt-1 text-xs text-[#7b8179]">{formatDate(record.eventDate)}</p>
                          </div>
                          <Badge variant="outline" className={attendanceTone(record.status)}>{statusLabel(record.status)}</Badge>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="px-5 py-10 text-center">
                      <History className="mx-auto h-6 w-6 text-[#a4aa9f]" aria-hidden="true" />
                      <p className="mt-3 text-sm font-medium text-[#48564c]">Sem registros de presença</p>
                      <p className="mt-1 text-xs text-[#7a8179]">Não há histórico registrado neste exercício.</p>
                    </div>
                  )}
                </CardContent>
                <CardContent className="border-t border-[#e8e7df] bg-[#faf9f3] px-5 py-3.5">
                  <p className="text-[11px] leading-relaxed text-[#777e77]">
                    {metrics.absentSessions} ausência{metrics.absentSessions === 1 ? "" : "s"} · {metrics.justifiedSessions} justificativa{metrics.justifiedSessions === 1 ? "" : "s"} registradas
                  </p>
                </CardContent>
              </Card>
            </section>

            <section className="mt-5">
              <Card className="border-[#dedfd5] bg-[#fffefa] shadow-none">
                <CardHeader className="border-b border-[#e8e7df] px-5 py-5 sm:px-6">
                  <SectionHeading
                    eyebrow="Registro individual"
                    title="Seus votos recentes"
                    description="Somente escolhas registradas em seu nome. Em votações secretas, os dados exibidos são exclusivamente os seus."
                    icon={Vote}
                    trailing={<span className="text-xs text-[#788078]">{data.recentVotes.length} {data.recentVotes.length === 1 ? "registro" : "registros"}</span>}
                  />
                </CardHeader>
                <CardContent className="p-0">
                  {data.recentVotes.length ? (
                    <div className="divide-y divide-[#ecebe4]">
                      {data.recentVotes.slice(0, 5).map((vote) => (
                        <article key={vote.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-[#2e4036]">{vote.category} nº {vote.eventNumber}</p>
                              <span className="text-xs text-[#858a82]">{formatDate(vote.eventDate)}</span>
                            </div>
                            <p className="mt-1.5 text-sm text-[#536056]">{vote.itemTitle}</p>
                            {(vote.activityTitle || vote.documentTitles.length > 0) && (
                              <p className="mt-1 truncate text-xs text-[#838981]">
                                {[vote.activityTitle, ...vote.documentTitles].filter(Boolean).join(" · ")}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 sm:justify-end">
                            <Badge variant="outline" className="border-[#cbd8c9] bg-[#eef3eb] font-semibold text-[#355c42]">{voteLabel(vote.choice)}</Badge>
                            {vote.roundSequence !== null && <span className="text-[11px] text-[#81877f]">Rodada {vote.roundSequence}</span>}
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="px-6 py-10 text-center">
                      <Vote className="mx-auto h-6 w-6 text-[#a4aa9f]" aria-hidden="true" />
                      <p className="mt-3 text-sm font-medium text-[#48564c]">Nenhum voto registrado neste exercício</p>
                      <p className="mt-1 text-xs text-[#7a8179]">Seus registros individuais aparecerão aqui quando existirem.</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </section>

            <footer className="mt-6 flex flex-col justify-between gap-3 border-t border-[#dfe0d7] py-4 text-xs text-[#7a8179] sm:flex-row sm:items-center">
              <p>Resumo baseado nos registros disponíveis para o exercício selecionado.</p>
              <Link href={PANEL_PATH} className="inline-flex items-center gap-1 font-semibold text-[#315b48] hover:text-[#1b422f]">
                Acessar ações da sessão <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </footer>
          </>
        )}
      </div>
    </main>
  );
}
