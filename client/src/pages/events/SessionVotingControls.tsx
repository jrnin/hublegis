import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import type { VotingCommand, VotingSnapshot } from "@shared/sessionVoting";
import type { ElectronicVotingSnapshot } from "@shared/sessionElectronicVoting";
import { canOpenConfiguredRound } from "@shared/sessionElectronicVoting";
import { votingPhaseLabels, votingTransitions } from "@shared/sessionVoting";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";

type Props = {
  eventId: number;
  itemId: string | null;
  itemTitle: string | null;
  itemCanVote: boolean;
  activeRound: { sequence: number; itemId: string } | null;
  canOperate: boolean | undefined;
  busy: boolean;
  onChanged: () => Promise<unknown> | unknown;
  canPreside?: boolean;
  configurationLink?: boolean;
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

const commandNames: Record<VotingCommand["action"], string> = {
  present_item: "Apresentar matéria",
  begin_reading: "Iniciar leitura",
  configure_round: "Configurar rodada",
  authorize_disclosure: "Autorizar divulgação",
  authorize_manual: "Autorizar contingência",
  revoke_manual: "Revogar contingência",
  new_round: "Iniciar nova rodada",
  begin_discussion: "Iniciar discussão",
  begin_quorum: "Iniciar verificação de quórum",
  verify_quorum: "Registrar verificação",
  open_vote: "Abrir votação",
  close_vote: "Encerrar votação",
  tally_vote: "Apurar resultado",
  proclaim_result: "Proclamar resultado",
  postpone_vote: "Adiar",
  withdraw_vote: "Retirar",
  suspend_vote: "Suspender",
  annul_vote: "Anular",
  resume_vote: "Retomar",
};

const reasonActions: VotingCommand["action"][] = ["postpone_vote", "withdraw_vote", "suspend_vote", "annul_vote", "resume_vote"];

function printableDetails(details: Record<string, unknown>) {
  return Object.entries(details)
    .filter(([key, value]) => !/fingerprint|private|vote.?id/i.test(key) && ["string", "number", "boolean"].includes(typeof value))
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(" · ");
}

export default function SessionVotingControls({
  eventId, itemId, itemTitle, itemCanVote, activeRound, canOperate, busy, onChanged, canPreside = false, configurationLink = false,
}: Props) {
  const { toast } = useToast();
  const selectedEventRef = useRef(eventId);
  const operationRef = useRef(0);
  selectedEventRef.current = eventId;
  const [snapshot, setSnapshot] = useState<(VotingSnapshot & { canPreside?: boolean }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [pending, setPending] = useState("");
  const [minimum, setMinimum] = useState("");
  const [rule, setRule] = useState("");
  const [basis, setBasis] = useState("");
  const [reason, setReason] = useState("");
  const [declaration, setDeclaration] = useState("");
  const [proclamationBasis, setProclamationBasis] = useState("");
  const [reviewProclamation, setReviewProclamation] = useState(false);

  const loadSnapshot = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const next = await requestJson<ElectronicVotingSnapshot>(`/api/session-voting/events/${eventId}`);
      if (selectedEventRef.current === eventId && next.eventId === eventId) {
        setSnapshot((current) => current?.eventId === eventId && current.revision > next.revision ? current : next);
        setLoadError("");
      }
    } catch (error) {
      if (selectedEventRef.current === eventId) setLoadError(error instanceof Error ? error.message : "Não foi possível carregar a votação.");
    } finally {
      if (!quiet && selectedEventRef.current === eventId) setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    let cancelled = false;
    setSnapshot(null);
    setLoadError("");
    setLoading(true);
    operationRef.current += 1;
    setPending("");
    setMinimum("");
    setRule("");
    setBasis("");
    setReason("");
    setDeclaration("");
    setProclamationBasis("");
    setReviewProclamation(false);
    const load = async () => {
      try {
        const next = await requestJson<ElectronicVotingSnapshot>(`/api/session-voting/events/${eventId}`);
        if (!cancelled && next.eventId === eventId) {
          setSnapshot((current) => current?.eventId === eventId && current.revision > next.revision ? current : next);
          setLoadError("");
        }
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Não foi possível carregar a votação.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    const timer = window.setInterval(() => { if (!cancelled) void loadSnapshot(true); }, 5000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [eventId, loadSnapshot]);

  const state = snapshot?.state;
  const presidencyAllowed = canPreside || snapshot?.canPreside === true;
  const phase = state?.phase ?? "waiting";
  const active = Boolean(canOperate) && !busy && !pending && !loadError && Boolean(snapshot) && snapshot?.eventId === eventId;
  const phaseAllows = (action: VotingCommand["action"]) => Boolean(votingTransitions[action]?.includes(phase));
  const matchingItem = Boolean(itemId && snapshot?.currentItemId === itemId);
  const eligibleRound = Boolean(activeRound && activeRound.itemId === itemId && matchingItem);
  const canOpen = canOpenConfiguredRound(state, matchingItem, Boolean(activeRound));
  const history = useMemo(() => snapshot?.history.slice().reverse() ?? [], [snapshot?.history]);

  async function submit(action: VotingCommand["action"], fields: Record<string, unknown> = {}) {
    if (!snapshot || !active || !phaseAllows(action)) return;
    if (action === "open_vote" && !canOpen) return;
    if (action === "tally_vote" && phase !== "closed") return;
    if (action === "proclaim_result" && !presidencyAllowed) return;
    const command = { action, expectedRevision: snapshot.revision, ...fields } as VotingCommand;
    const operation = ++operationRef.current;
    setPending(action);
    try {
      const next = await requestJson<VotingSnapshot>(`/api/session-voting/events/${eventId}/commands`, {
        method: "POST", body: JSON.stringify(command),
      });
      if (operationRef.current === operation && selectedEventRef.current === eventId && next.eventId === eventId) {
        setSnapshot((current) => current?.eventId === eventId && current.revision > next.revision ? current : next);
        setReason("");
        setReviewProclamation(false);
        await onChanged();
      }
    } catch (error) {
      if (operationRef.current === operation && selectedEventRef.current === eventId) {
        toast({
          title: "Comando não concluído",
          description: error instanceof Error ? error.message : "Atualize o estado antes de tentar novamente.",
          variant: "destructive",
        });
        await loadSnapshot(true);
        await onChanged();
      }
    } finally {
      if (operationRef.current === operation) setPending("");
    }
  }

  if ((loading && !snapshot) || (snapshot && snapshot.eventId !== eventId)) {
    return <Card><CardContent className="space-y-3 p-5"><div className="h-5 w-48 animate-pulse rounded bg-slate-200" /><div className="h-4 w-full animate-pulse rounded bg-slate-100" /><div className="h-10 w-40 animate-pulse rounded bg-slate-100" /></CardContent></Card>;
  }
  if (!snapshot) {
    return (
      <Card className="xl:col-span-2">
        <CardHeader><CardTitle className="text-base">Votação eletrônica indisponível</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p role="alert" className="text-sm text-amber-900">{loadError || "Não foi possível obter o estado oficial da votação."}</p>
          <Button variant="outline" onClick={() => void loadSnapshot()} disabled={loading}>Tentar novamente</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="xl:col-span-2">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">Votação eletrônica</CardTitle>
            <CardDescription>Fluxo oficial da matéria, com apuração automática e proclamação confirmada pela autoridade.</CardDescription>
          </div>
          <Button variant="outline" size="icon" onClick={() => void loadSnapshot()} aria-label="Atualizar estado da votação" disabled={loading || Boolean(pending)}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {loadError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            <span>{loadError}</span><Button variant="outline" size="sm" onClick={() => void loadSnapshot()}>Tentar novamente</Button>
          </div>
        )}
        <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Estado da matéria</p>
            <p className="mt-1 text-lg font-semibold text-slate-950">{votingPhaseLabels[phase]}</p>
            <p className="mt-1 text-sm text-slate-600">{itemTitle || "Selecione uma matéria configurada para votação."}</p>
          </div>
          <Badge variant="outline" className="w-fit border-emerald-300 bg-emerald-50 text-emerald-900">
            {activeRound ? `Rodada ${activeRound.sequence}` : state?.roundId ? "Rodada encerrada" : "Sem rodada ativa"}
          </Badge>
        </div>
        {configurationLink && !state?.policy && itemCanVote && (
          <Link href="/gestao-sessoes/votacao-eletronica" className="inline-flex w-fit items-center rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900 transition-colors hover:bg-emerald-100">
            Configurar política da rodada nominal
          </Link>
        )}

        {snapshot?.currentItemId !== itemId && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            A matéria selecionada mudou. Atualize a Central de Comando e confirme o item antes de operar a votação.
          </p>
        )}
        {state?.legacy && <p className="text-sm text-amber-900">Estado migrado de uma votação anterior; confira o fluxo antes de avançar.</p>}

        {phase === "quorum" && (
          <section className="space-y-3 rounded-lg border border-slate-200 p-4" aria-label="Configuração de quórum">
            <div>
              <h3 className="font-semibold text-slate-900">Verificação de quórum</h3>
              <p className="mt-1 text-sm text-slate-600">Informe expressamente o mínimo aplicável, a regra e o fundamento legal. Nenhum limite é presumido.</p>
            </div>
            {!state?.quorum && <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">Configure e registre a verificação antes de abrir a votação. O sistema não presume mínimo nem regra aplicável.</p>}
            {state?.quorum && <p className="text-sm text-slate-700">Verificado: {state.quorum.present} presença(s) · {state.quorum.eligible} elegível(is) · mínimo informado {state.quorum.minimum}.</p>}
            <div className="grid gap-3 sm:grid-cols-[150px_1fr]">
              <div className="space-y-2"><Label htmlFor="voting-minimum">Mínimo exigido</Label><Input id="voting-minimum" type="number" min="1" max="10000" step="1" value={minimum} onChange={(event) => setMinimum(event.target.value)} placeholder="Informe o mínimo" /></div>
              <div className="space-y-2"><Label htmlFor="voting-rule">Descrição da regra</Label><Input id="voting-rule" value={rule} onChange={(event) => setRule(event.target.value)} placeholder="Descreva a regra aplicável" /></div>
            </div>
            <div className="space-y-2"><Label htmlFor="voting-basis">Fundamento legal</Label><Textarea id="voting-basis" value={basis} onChange={(event) => setBasis(event.target.value)} placeholder="Informe o dispositivo ou fundamento" rows={2} /></div>
            <Button disabled={!active || !phaseAllows("verify_quorum") || !itemId || !matchingItem || !itemCanVote || !Number.isInteger(Number(minimum)) || Number(minimum) < 1 || Number(minimum) > 10000 || !rule.trim() || !basis.trim()} onClick={() => void submit("verify_quorum", { minimum: Number(minimum), rule: rule.trim(), basis: basis.trim() })}>
              <ShieldCheck className="mr-2 h-4 w-4" aria-hidden="true" /> Registrar e conferir quórum
            </Button>
          </section>
        )}

        {state?.quorum && phase === "quorum" && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
            Presenças verificadas: {state.quorum.present} · elegíveis: {state.quorum.eligible} · mínimo informado: {state.quorum.minimum}.
          </div>
        )}
        {phase === "quorum" && (!matchingItem || !state?.policy) && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            Configure e congele a política da rodada nominal antes de abrir a votação.
          </p>
        )}

        {phase === "closed" && state?.tally && (
          <section className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <p className="font-semibold text-emerald-950">Apuração registrada · sem conclusão automática</p>
            <p className="mt-2 text-sm text-emerald-900">A favor: {state.tally.favor} · Contra: {state.tally.against} · Total: {state.tally.total}</p>
          </section>
        )}
        {state?.tally && (phase === "tallied" || phase === "proclaimed") && (
          <section className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="font-semibold text-slate-900">Contagem apurada</p>
            <p className="mt-2 text-sm text-slate-700">A favor: {state.tally.favor} · Contra: {state.tally.against} · Total: {state.tally.total}</p>
          </section>
        )}
        {phase === "proclaimed" && state?.proclamation && (
          <section className="rounded-lg border border-emerald-300 bg-emerald-50 p-4">
            <p className="flex items-center gap-2 font-semibold text-emerald-950"><Check className="h-4 w-4" aria-hidden="true" /> Declaração oficial proclamada</p>
            <p className="mt-2 whitespace-pre-wrap text-sm text-emerald-950">{state.proclamation.declaration}</p>
            <p className="mt-2 whitespace-pre-wrap text-xs text-emerald-900">Fundamento: {state.proclamation.basis}</p>
          </section>
        )}

        {phase === "tallied" && (
          <section className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/60 p-4">
            <div><h3 className="font-semibold text-slate-900">Revisão e proclamação</h3><p className="mt-1 text-sm text-slate-700">Confira a contagem acima. O sistema não decide aprovação, rejeição ou maioria.</p></div>
            <div className="space-y-2"><Label htmlFor="voting-declaration">Declaração oficial da autoridade</Label><Textarea id="voting-declaration" value={declaration} onChange={(event) => { setDeclaration(event.target.value); setReviewProclamation(false); }} placeholder="Registre a declaração que será proclamada" rows={2} /></div>
            <div className="space-y-2"><Label htmlFor="voting-proclamation-basis">Fundamento da declaração</Label><Textarea id="voting-proclamation-basis" value={proclamationBasis} onChange={(event) => { setProclamationBasis(event.target.value); setReviewProclamation(false); }} placeholder="Informe o fundamento" rows={2} /></div>
            {!reviewProclamation ? (
              <Button variant="outline" disabled={!declaration.trim() || !proclamationBasis.trim()} onClick={() => setReviewProclamation(true)}>Revisar declaração</Button>
            ) : (
              <div className="space-y-3 rounded-md border border-amber-300 bg-white p-3">
                <p className="text-sm font-semibold text-slate-900">Confirme a proclamação oficial</p>
                <p className="whitespace-pre-wrap text-sm text-slate-700">{declaration}</p>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={!active || !presidencyAllowed || !phaseAllows("proclaim_result") || !matchingItem || !itemCanVote} onClick={() => void submit("proclaim_result", { declaration: declaration.trim(), basis: proclamationBasis.trim() })}>Confirmar e proclamar</Button>
                  <Button variant="outline" onClick={() => setReviewProclamation(false)}>Voltar à revisão</Button>
                </div>
              </div>
            )}
          </section>
        )}

        <div className="flex flex-wrap gap-2">
          {phase === "waiting" && <Button variant="outline" disabled={!active || !phaseAllows("present_item") || !matchingItem || !itemId || !itemCanVote} onClick={() => void submit("present_item")}>Apresentar matéria</Button>}
          {phase === "presentation" && <Button variant="outline" disabled={!active || !phaseAllows("begin_reading") || !matchingItem || !itemCanVote} onClick={() => void submit("begin_reading")}>Iniciar leitura</Button>}
          {phase === "reading" && <Button variant="outline" disabled={!active || !phaseAllows("begin_discussion") || !matchingItem || !itemCanVote} onClick={() => void submit("begin_discussion")}>Iniciar discussão</Button>}
          {phase === "discussion" && <Button variant="outline" disabled={!active || !phaseAllows("begin_quorum") || !matchingItem || !itemCanVote} onClick={() => void submit("begin_quorum")}>Iniciar verificação de quórum</Button>}
          {phase === "quorum" && (
            <Button disabled={!active || !canOpen || !itemCanVote} onClick={() => void submit("open_vote")}>
              Abrir votação
            </Button>
          )}
          {phase === "open" && (
            <Button variant="destructive" disabled={!active || !phaseAllows("close_vote") || !eligibleRound || !itemCanVote} onClick={() => void submit("close_vote")}>Encerrar votação</Button>
          )}
          {phase === "closed" && <Button disabled={!active || !phaseAllows("tally_vote") || !matchingItem || !itemCanVote} onClick={() => void submit("tally_vote")}>Apurar contagem</Button>}
          {reasonActions.filter((action) => phaseAllows(action)).map((action) => (
            <div key={action} className="flex w-full flex-col gap-2 rounded-lg border border-slate-200 p-3 sm:w-auto">
              <Label htmlFor={`reason-${action}`}>{action === "resume_vote" ? "Motivo para retomar" : `Motivo para ${commandNames[action].toLocaleLowerCase("pt-BR")}`}</Label>
              <Input id={`reason-${action}`} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Informe o motivo" />
              {action === "resume_vote" && phase === "suspended" && state?.previousPhase === "open" && (
                <p className="max-w-md text-xs text-amber-900">A rodada suspensa será invalidada. A retomada exige nova verificação de quórum e uma nova rodada; votos anteriores permanecem no histórico.</p>
              )}
              <Button variant={action === "annul_vote" || action === "withdraw_vote" ? "destructive" : "outline"} disabled={!active || reason.trim().length < 3 || !matchingItem} onClick={() => void submit(action, { reason: reason.trim() })}>
                {commandNames[action]}
              </Button>
            </div>
          ))}
        </div>
        {phase === "suspended" && state?.previousPhase === "open" && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />A retomada não reabre a rodada interrompida. Inicie o fluxo novamente e faça uma nova verificação de quórum.</p>
        )}
        {!canOperate && <p className="text-xs text-slate-500">Ações de votação indisponíveis para esta sessão ou sem conexão.</p>}
        {(pending || busy) && <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Registrando comando…</p>}

        <section className="border-t border-slate-200 pt-4">
          <h3 className="font-semibold text-slate-900">Histórico de transições</h3>
          {history.length ? (
            <ol className="mt-3 space-y-2">
              {history.map((entry) => (
                <li key={entry.id} className="rounded-md border border-slate-100 px-3 py-2 text-sm">
                  <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                    <span className="font-medium text-slate-800">{commandNames[entry.action as VotingCommand["action"]] ?? entry.action.replace(/_/g, " ")}</span>
                    <time className="text-xs text-slate-500">{new Date(entry.createdAt).toLocaleString("pt-BR")}</time>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">Operador: {entry.operator}{printableDetails(entry.details) ? ` · ${printableDetails(entry.details)}` : ""}</p>
                </li>
              ))}
            </ol>
          ) : <p className="mt-2 text-sm text-slate-500">Nenhuma transição registrada para esta matéria.</p>}
        </section>
      </CardContent>
    </Card>
  );
}
