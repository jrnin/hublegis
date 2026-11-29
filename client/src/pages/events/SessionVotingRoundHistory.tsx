import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, FileText, History, RefreshCw, ShieldCheck } from "lucide-react";
import type { ElectronicVotingSnapshot, BallotChoice, RoundPolicy } from "@shared/sessionElectronicVoting";
import type { VotingState } from "@shared/sessionVoting";
import { votingPhaseLabels } from "@shared/sessionVoting";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type RoundSummary = ElectronicVotingSnapshot["rounds"][number];
type RoundDetail = {
  id: string;
  sequence: number;
  status: string;
  invalidated?: boolean;
  openedAt?: string | null;
  closedAt?: string | null;
  disclosureAuthorized?: boolean;
  context?: {
    item?: any;
    activity?: any;
    documents?: any[];
    policy?: RoundPolicy;
    eligible?: Array<{ userId: string; name: string; party: string | null }>;
    agendaRevision?: number;
  };
  state?: VotingState;
  received?: number;
  notVoted?: number;
  electorate?: Array<{ userId?: string; name: string; received: boolean; source: string | null }>;
  records?: Array<{
    id: string;
    name: string;
    operator: string;
    source: string;
    reason: string | null;
    recordedAt: string;
    voteRevision: number;
    choice?: BallotChoice;
    previousChoice?: BallotChoice;
  }>;
};

async function loadRound(eventId: number, roundId: string, signal: AbortSignal): Promise<RoundDetail> {
  const response = await fetch(`/api/session-voting/events/${eventId}/rounds/${encodeURIComponent(roundId)}`, {
    credentials: "include",
    cache: "no-store",
    signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.message || `Falha ao consultar a rodada (${response.status}).`);
  return data as RoundDetail;
}

function choiceName(choice: BallotChoice | undefined) {
  if (choice === "A_FAVOR") return "Sim";
  if (choice === "CONTRA") return "Não";
  if (choice === "ABSTENCAO") return "Abstenção";
  return "Escolha indisponível";
}
function dateTime(value: string | null | undefined) {
  if (!value) return "Não informado";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("pt-BR");
}
function titleFor(round: RoundSummary) {
  return round.title?.trim() || "Matéria sem título";
}
function textValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export default function SessionVotingRoundHistory({
  eventId,
  rounds,
  currentRoundId = null,
  refreshSignal,
}: {
  eventId: number;
  rounds: RoundSummary[];
  currentRoundId?: string | null;
  refreshSignal?: string | number;
}) {
  const [selectedRoundId, setSelectedRoundId] = useState("");
  const [detail, setDetail] = useState<RoundDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const sortedRounds = useMemo(
    () => [...rounds].sort((a, b) => b.sequence - a.sequence),
    [rounds],
  );
  const summary = sortedRounds.find((round) => round.id === selectedRoundId) ?? null;
  const liveRefreshSignal = selectedRoundId && selectedRoundId === currentRoundId ? refreshSignal : undefined;

  useEffect(() => {
    if (!sortedRounds.length) {
      setSelectedRoundId("");
      setDetail(null);
      setError("");
      return;
    }
    if (!selectedRoundId || !sortedRounds.some((round) => round.id === selectedRoundId)) {
      setSelectedRoundId(sortedRounds[0].id);
    }
  }, [sortedRounds, selectedRoundId]);

  useEffect(() => {
    if (!selectedRoundId) {
      setDetail(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setDetail(null);
    loadRound(eventId, selectedRoundId, controller.signal)
      .then((result) => {
        if (result.id === selectedRoundId) setDetail(result);
        else setError("A resposta não corresponde à rodada selecionada.");
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError instanceof Error ? requestError.message : "Não foi possível carregar a rodada.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [eventId, selectedRoundId, reloadToken, summary?.disclosureAuthorized, summary?.status, summary?.closedAt, liveRefreshSignal]);

  const context: NonNullable<RoundDetail["context"]> = detail?.context ?? {};
  const policyCandidate = context.policy as RoundPolicy | undefined;
  const policy = policyCandidate?.mode === "nominal" && typeof policyCandidate.rule === "string" && typeof policyCandidate.basis === "string"
    ? policyCandidate : undefined;
  const hasFrozenItem = Boolean(context.item && (context.item.id || context.item.title || context.item.ementa));
  const eligible = Array.isArray(context.eligible) ? context.eligible : null;
  const electorate = Array.isArray(detail?.electorate) ? detail.electorate : [];
  const records = Array.isArray(detail?.records) ? detail.records : [];
  const disclosed = detail?.disclosureAuthorized === true || detail?.state?.disclosureAuthorized === true || summary?.disclosureAuthorized === true;
  const invalidated = detail?.invalidated === true || summary?.invalidated === true;
  const docs = useMemo(() => {
    const list = [
      ...(Array.isArray(context.documents) ? context.documents : []),
      ...(Array.isArray(context.activity?.documents) ? context.activity.documents : []),
      ...(context.activity && (context.activity.viewUrl || context.activity.downloadUrl) ? [context.activity] : []),
    ];
    const seen = new Set<string>();
    return list.filter((document) => {
      if (!document) return false;
      const key = String(document.id ?? document.downloadUrl ?? document.viewUrl ?? `${document.documentType ?? "document"}-${document.documentNumber ?? ""}`);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [context]);
  const versionDocument = docs.find((document) => String(document.id) === String(policy?.versionDocumentId));
  const legacyContextMissing = Boolean(detail && (detail.state?.legacy || !hasFrozenItem || !policy || eligible === null));
  const frozenTitle = textValue(context.item?.title) || textValue(context.item?.ementa) || summary?.title || "Snapshot da matéria indisponível";
  const frozenSection = textValue(context.item?.sectionTitle) || "Seção não preservada";

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-emerald-800"><History className="h-4 w-4" aria-hidden="true" /><p className="text-xs font-semibold uppercase tracking-[0.14em]">Consulta de rodadas</p></div>
            <CardTitle className="mt-1 text-base">Histórico imutável</CardTitle>
            <CardDescription>Rodadas encerradas, invalidadas e em andamento são consultáveis sem controles de alteração.</CardDescription>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <Select value={selectedRoundId || "none"} onValueChange={(value) => setSelectedRoundId(value === "none" ? "" : value)} disabled={!sortedRounds.length || loading}>
              <SelectTrigger className="min-w-0 flex-1 sm:w-[310px] sm:flex-none" aria-label="Selecionar rodada para consulta"><SelectValue placeholder="Selecionar rodada" /></SelectTrigger>
              <SelectContent>
                {sortedRounds.map((round) => (
                  <SelectItem key={round.id} value={round.id}>
                    {`Rodada ${round.sequence} · ${round.invalidated ? "invalidada" : round.status} · ${titleFor(round)}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" aria-label="Atualizar detalhe da rodada" disabled={!selectedRoundId || loading} onClick={() => setReloadToken((current) => current + 1)}>
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {!sortedRounds.length && <div className="rounded-lg border border-dashed border-slate-300 p-5 text-sm text-slate-600">Ainda não há rodadas para consultar nesta sessão.</div>}
        {loading && <div className="space-y-3" aria-label="Carregando detalhe da rodada"><div className="h-5 w-52 animate-pulse rounded bg-slate-200" /><div className="h-20 animate-pulse rounded bg-slate-100" /><div className="h-16 animate-pulse rounded bg-slate-100" /></div>}
        {!loading && error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><span>{error}</span><Button size="sm" variant="outline" onClick={() => setReloadToken((current) => current + 1)}>Tentar novamente</Button></div>}
        {!loading && !error && !detail && sortedRounds.length > 0 && <p className="text-sm text-slate-600">Selecione uma rodada para consultar seu registro.</p>}
        {detail && !loading && !error && (
          <div className="space-y-4">
            {invalidated && <div role="status" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Rodada invalidada. Seus registros permanecem somente para consulta e não serão alterados.</div>}
            {detail.state && !["proclaimed", "annulled"].includes(detail.state.phase) && <div role="status" className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">Rodada em andamento · {votingPhaseLabels[detail.state.phase]}. Esta visualização é somente leitura.</div>}
            {legacyContextMissing && <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><strong>{detail.state?.legacy ? "Rodada migrada ou contexto legado incompleto." : "Contexto legado incompleto."}</strong> Dados ausentes são mostrados como indisponíveis; não são inferidos como zero ou como regra não aplicável.</div>}

            <section className="rounded-lg border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Rodada {detail.sequence} · {frozenSection}</p><h3 className="mt-1 text-lg font-semibold text-slate-950">{frozenTitle}</h3></div>
                <Badge variant="outline" className={invalidated ? "border-amber-300 bg-amber-50 text-amber-900" : "border-slate-300 text-slate-700"}>{invalidated ? "Invalidada" : detail.status}</Badge>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{detail.context?.item?.ementa || "Ementa não preservada nesta rodada."}</p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500"><span>Iniciada: {dateTime(detail.openedAt)}</span><span>Encerrada: {dateTime(detail.closedAt)}</span><span>Revisão da pauta: {typeof detail.context?.agendaRevision === "number" ? detail.context.agendaRevision : "—"}</span></div>
            </section>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-lg border border-slate-200 p-4">
                <h3 className="font-semibold text-slate-900">Política congelada</h3>
                {policy ? <div className="mt-3 space-y-2 text-sm text-slate-700"><p><strong>Modo:</strong> nominal · <strong>Turno:</strong> {policy.turn || "Não preservado"}</p><p><strong>Regra:</strong> {policy.rule || "Não preservada"}</p><p className="whitespace-pre-wrap"><strong>Fundamento:</strong> {policy.basis || "Não preservado"}</p><p><strong>Abstenção:</strong> {policy.abstentionAllowed ? "permitida" : "não permitida"}{policy.abstentionAllowed ? ` · ${policy.abstentionBasis}` : ""}</p><p><strong>Correção própria:</strong> {policy.correctionAllowed ? "permitida" : "não permitida"}{policy.correctionAllowed ? ` · ${policy.correctionBasis}` : ""}</p><p><strong>Versão documental:</strong> {policy.versionDocumentId ? versionDocument ? `${versionDocument.documentType || "Documento"} nº ${versionDocument.documentNumber ?? versionDocument.id}` : `Identificador ${policy.versionDocumentId}` : "Nenhuma versão indicada"}</p></div> : <p className="mt-2 text-sm text-slate-500">Política não preservada no detalhe desta rodada.</p>}
              </section>
              <section className="rounded-lg border border-slate-200 p-4">
                <h3 className="font-semibold text-slate-900">Estado oficial</h3>
                {detail.state ? <div className="mt-3 space-y-2 text-sm text-slate-700"><p className="font-semibold">{votingPhaseLabels[detail.state.phase]}</p>{detail.state.quorum && <p>Quórum registrado: {detail.state.quorum.present} presentes de {detail.state.quorum.eligible} elegíveis · mínimo {detail.state.quorum.minimum}.</p>}{detail.state.tally && <div className="rounded-md bg-emerald-50 p-3"><p className="font-semibold text-emerald-950">Contagem apurada</p><p className="mt-1">Sim {detail.state.tally.favor} · Não {detail.state.tally.against} · Abstenção {detail.state.tally.abstention ?? "—"} · Total {detail.state.tally.total}</p></div>}{detail.state.proclamation && <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3"><p className="font-semibold text-emerald-950">Proclamação registrada</p><p className="mt-1 whitespace-pre-wrap">{detail.state.proclamation.declaration}</p><p className="mt-2 whitespace-pre-wrap text-xs">Fundamento: {detail.state.proclamation.basis}</p></div>}</div> : <p className="mt-2 text-sm text-slate-500">Estado de fluxo não preservado para esta rodada.</p>}
              </section>
            </div>

            {context.activity && <section className="rounded-lg border border-slate-200 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Atividade congelada</p><h3 className="mt-1 font-semibold text-slate-900">{context.activity.activityType ? `${context.activity.activityType}${context.activity.activityNumber ? ` nº ${context.activity.activityNumber}` : ""}` : context.activity.title || "Atividade vinculada"}</h3>{context.activity.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{context.activity.description}</p>}<div className="mt-3 flex flex-wrap gap-3">{context.activity.viewUrl && <a className="text-sm font-medium text-emerald-800 underline" href={context.activity.viewUrl} target="_blank" rel="noreferrer">Visualizar atividade</a>}{context.activity.downloadUrl && <a className="text-sm font-medium text-emerald-800 underline" href={context.activity.downloadUrl}>Baixar atividade</a>}</div></section>}
            <section className="rounded-lg border border-slate-200 p-4">
              <h3 className="flex items-center gap-2 font-semibold text-slate-900"><FileText className="h-4 w-4 text-emerald-800" />Documentos congelados</h3>
              {docs.length ? <ul className="mt-3 space-y-2">{docs.map((doc, index) => <li key={String(doc.id ?? doc.viewUrl ?? doc.downloadUrl ?? index)} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-100 px-3 py-2"><span className="text-sm text-slate-700">{doc.documentType || doc.activityType || "Documento"}{doc.documentNumber ? ` nº ${doc.documentNumber}` : ""}{doc.id === policy?.versionDocumentId ? " · versão da rodada" : ""}</span><span className="flex gap-3">{doc.viewUrl && <a className="text-sm font-medium text-emerald-800 underline" href={doc.viewUrl} target="_blank" rel="noreferrer">Visualizar</a>}{doc.downloadUrl && <a className="text-sm font-medium text-emerald-800 underline" href={doc.downloadUrl}>Baixar</a>}{!doc.viewUrl && !doc.downloadUrl && <span className="text-xs text-slate-500">Arquivo indisponível</span>}</span></li>)}</ul> : <p className="mt-2 text-sm text-slate-500">Nenhum documento congelado neste contexto.</p>}
            </section>

            <section className="rounded-lg border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-slate-900">Eleitorado e recebimentos</h3><p className="mt-1 text-xs text-slate-500">Lista nominal de presença de recebimento; escolhas só aparecem após divulgação.</p></div><Badge variant="outline">{typeof detail.received === "number" ? `${detail.received} recebidos` : "Recebimentos indisponíveis"}</Badge></div>
              <p className="mt-2 text-sm text-slate-600">Elegíveis: {eligible === null ? "não preservados" : eligible.length} · Sem registro: {typeof detail.notVoted === "number" ? detail.notVoted : "não informado"}</p>
              {electorate.length ? <ul className="mt-3 grid gap-x-5 gap-y-1 sm:grid-cols-2">{electorate.map((person, index) => <li key={person.userId ?? `${person.name}-${index}`} className="flex items-center justify-between gap-3 border-b border-slate-100 py-2 text-sm"><span className="truncate font-medium text-slate-800">{person.name}</span><span className={`shrink-0 text-xs font-semibold ${person.received ? "text-emerald-800" : "text-amber-800"}`}>{person.received ? `Recebido · ${person.source === "manual" ? "manual" : person.source === "electronic" ? "eletrônico" : "origem não informada"}` : "Aguardando"}</span></li>)}</ul> : <p className="mt-3 rounded-md bg-slate-50 p-3 text-sm text-slate-500">{eligible === null ? "Eleitorado indisponível em rodada legada." : "Nenhum registro individual de eleitorado disponível."}</p>}
            </section>

            <section className="rounded-lg border border-slate-200 p-4">
              <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-800" /><h3 className="font-semibold text-slate-900">Auditoria dos comprovantes</h3></div>
              <p className="mt-1 text-xs text-slate-500">{disclosed ? "Divulgação autorizada. Escolhas e versões anteriores são visíveis para operadores." : "Conteúdo dos votos aguardando autorização. Escolhas, escolhas anteriores e motivos permanecem redigidos."}</p>
              {records.length ? <ol className="mt-3 space-y-2">{records.map((record) => {
                const corrected = (typeof record.voteRevision === "number" && record.voteRevision > 1) || Boolean(record.previousChoice);
                const typeLabel = corrected ? "Correção própria" : record.source === "manual" ? "Inclusão manual" : record.source === "electronic" ? "Recebimento eletrônico" : "Registro recebido";
                return <li key={record.id} className="rounded-md border border-slate-100 p-3"><div className="flex flex-wrap justify-between gap-2"><div><p className="text-sm font-semibold text-slate-900">{record.name || "Eleitor"}</p><p className="mt-1 text-xs font-medium text-emerald-800">{typeLabel} · {record.source || "origem não informada"}</p></div><div className="text-right text-xs text-slate-500"><time>{dateTime(record.recordedAt)}</time><p>Versão {typeof record.voteRevision === "number" ? record.voteRevision : "—"}</p></div></div><div className="mt-2 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-600"><span>Operador: {record.operator || "Não informado"}</span><span>{disclosed ? `Escolha: ${choiceName(record.choice)}` : "Escolha restrita"}</span></div>{disclosed && corrected && <p className="mt-1 text-xs text-slate-600">Escolha anterior: {choiceName(record.previousChoice)}</p>}{disclosed && record.reason && <p className="mt-2 whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs text-slate-700">Motivo: {record.reason}</p>}</li>;
              })}</ol> : <p className="mt-3 rounded-md bg-slate-50 p-3 text-sm text-slate-500">{detail.records ? "Nenhum comprovante registrado nesta rodada." : "Auditoria dos comprovantes não preservada nesta rodada legada."}</p>}
            </section>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
