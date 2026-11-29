import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { SessionDossier } from "@shared/sessionMinutes";
import { dateTimeLabel, durationLabel } from "./format";

type Props = { dossier: SessionDossier; comparison?: SessionDossier | null };

export function SessionFacts({ dossier, comparison }: Props) {
  const [nameFilter, setNameFilter] = useState("");
  const source = dossier.snapshot;
  const currentAttendance = comparison?.snapshot.attendance ?? source.attendance;
  const filteredAttendance = useMemo(
    () => source.attendance.filter((entry) => entry.name.toLocaleLowerCase("pt-BR").includes(nameFilter.toLocaleLowerCase("pt-BR"))),
    [source.attendance, nameFilter],
  );
  const currentCounts = useMemo(() => countAttendance(currentAttendance), [currentAttendance]);
  const snapshotCounts = useMemo(() => countAttendance(source.attendance), [source.attendance]);

  return <div className="space-y-4">
    <div className="grid gap-4 md:grid-cols-3">
      <Metric title="Presença registrada" value={String(snapshotCounts.present)} detail={`${source.attendance.length} lançamentos nesta fotografia`} />
      <Metric title="Rodadas registradas" value={String(dossier.rounds.length)} detail="Inclui rodadas abertas ou invalidadas, identificadas abaixo" />
      <Metric title="Duração efetiva" value={durationLabel(dossier.execution.effectiveSeconds)} detail={`${durationLabel(dossier.execution.suspendedSeconds)} suspensa`} />
    </div>

    <Card>
      <CardHeader>
        <CardTitle className="text-base">Presenças e conferência de fotografia</CardTitle>
        <CardDescription>Esta versão conserva a fotografia dos registros usada na minuta. A comparação atual é apenas informativa e não altera o histórico.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {comparison && <div className="grid gap-2 rounded-md bg-emerald-50 p-3 text-sm sm:grid-cols-2">
          <p>Fotografia da versão: <strong>{snapshotCounts.present} presentes</strong> de {source.attendance.length} registros</p>
          <div><p>Registros atuais: <strong>{currentCounts.present} presentes</strong> de {currentAttendance.length} registros</p>
            <p className="mt-1 text-xs text-slate-600">Na fotografia atual constam: {currentAttendance.map((entry) => entry.name).join(", ") || "nenhum nome registrado"}</p>
          </div>
        </div>}
        <label className="block max-w-sm text-sm font-medium text-slate-700">
          Filtrar nomes
          <input value={nameFilter} onChange={(event) => setNameFilter(event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm" placeholder="Nome da pessoa" />
        </label>
        <div className="divide-y rounded-md border">
          {filteredAttendance.length ? filteredAttendance.map((entry, index) => <div key={`${entry.name}-${index}`} className="flex flex-wrap justify-between gap-2 px-3 py-2.5 text-sm">
            <span className="font-medium text-slate-800">{entry.name}</span>
            <span className="text-slate-600">{entry.status}{entry.registeredAt ? ` · ${dateTimeLabel(entry.registeredAt)}` : ""}</span>
          </div>) : <p className="p-4 text-sm text-slate-500">Nenhum lançamento corresponde ao filtro.</p>}
        </div>
      </CardContent>
    </Card>

    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-base">Pauta e quórum configurado</CardTitle><CardDescription>Informações registradas na fotografia selecionada.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <p className="rounded-md bg-slate-50 p-3 text-sm"><strong>Estado da pauta:</strong> {source.agenda.status} · revisão {source.agenda.revision}</p>
          {dossier.quorum ? <div className="rounded-md border p-3 text-sm">
            <p><strong>Mínimo configurado:</strong> {dossier.quorum.minimum}</p>
            <p className="mt-1"><strong>Regra:</strong> {dossier.quorum.rule}</p>
            <p className="mt-1"><strong>Base informada:</strong> {dossier.quorum.basis}</p>
            <p className="mt-2 text-xs text-slate-500">O sistema exibe a configuração registrada; não recalcula quórum.</p>
          </div> : <p className="text-sm text-slate-500">Não há configuração de quórum nesta fotografia.</p>}
          {source.agenda.sections.map((section) => <section key={section.id} className="space-y-2">
            <h3 className="font-semibold text-slate-800">{section.title}</h3>
            {section.items.map((item) => <div key={item.id} className="flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm">
              <span>{item.title}<span className="ml-2 text-xs text-slate-500">{item.appreciationType} · {item.kind}</span></span>
              <Badge variant={item.executed ? "default" : "outline"}>{item.executed ? "Selecionado na condução" : "Sem seleção"}</Badge>
            </div>)}
          </section>)}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Chamadas e movimentações</CardTitle><CardDescription>Entradas, saídas e correções aparecem conforme os registros de origem.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          {dossier.calls.length ? dossier.calls.map((call) => <section key={call.id} className="rounded-md border p-3">
            <div className="flex flex-wrap justify-between gap-2"><strong className="text-sm">{call.type}</strong><Badge variant="outline">{call.closedAt ? "Encerrada" : "Aberta"}</Badge></div>
            <p className="mt-1 text-xs text-slate-600">Aberta {dateTimeLabel(call.openedAt)} por {call.openedBy}{call.closedAt ? ` · encerrada ${dateTimeLabel(call.closedAt)}${call.closedBy ? ` por ${call.closedBy}` : ""}` : ""}</p>
            <div className="mt-3 space-y-2">
              {dossier.movements.filter((movement) => movement.callId === call.id).map((movement) => <div key={movement.id} className="rounded bg-slate-50 px-3 py-2 text-sm">
                <strong>{movement.name}</strong> · {movement.type} · {movement.source}
                <p className="text-xs text-slate-600">{dateTimeLabel(movement.occurredAt)}{movement.correctsId ? ` · corrige registro anterior` : ""}</p>
              </div>)}
              {!dossier.movements.some((movement) => movement.callId === call.id) && <p className="text-xs text-slate-500">Sem movimentações vinculadas a esta chamada.</p>}
            </div>
          </section>) : <p className="text-sm text-slate-500">Nenhuma chamada registrada.</p>}
          {dossier.movements.some((movement) => !movement.callId) && <section className="space-y-2">
            <h3 className="text-sm font-semibold">Movimentações sem chamada vinculada</h3>
            {dossier.movements.filter((movement) => !movement.callId).map((movement) => <div key={movement.id} className="rounded border px-3 py-2 text-sm">
              <strong>{movement.name}</strong> · {movement.type} · {movement.source}
              <p className="text-xs text-slate-600">{dateTimeLabel(movement.occurredAt)}{movement.correctsId ? " · registro de correção" : ""}</p>
            </div>)}
          </section>}
        </CardContent>
      </Card>
    </div>

    <Card>
      <CardHeader><CardTitle className="text-base">Votações e proclamação registrada</CardTitle><CardDescription>Elegibilidade, regras e resultados refletem a fotografia de cada rodada. Não são recalculados aqui.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        {dossier.rounds.length ? dossier.rounds.map((round) => <section key={round.id} className="rounded-md border p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h3 className="font-semibold text-slate-900">Rodada {round.sequence} · {round.itemTitle}</h3><p className="text-xs text-slate-600">Turno: {round.turn || "não informado"} · fase: {round.phase}{round.invalidated ? " · invalidada" : ""}</p></div>
            <Badge variant={round.closedAt ? "secondary" : "outline"}>{round.closedAt ? "Encerrada" : "Aberta"}</Badge>
          </div>
          <div className="mt-3 grid gap-3 text-sm md:grid-cols-2">
            <div><p><strong>Modo / regra:</strong> {round.mode || "—"} / {round.rule || "—"}</p><p className="mt-1"><strong>Base:</strong> {round.basis || "—"}</p><p className="mt-1"><strong>Elegíveis na fotografia:</strong> {round.eligible.map((person) => person.name).join(", ") || "não informado"}</p></div>
            <div><p><strong>Recebidos:</strong> {round.received}</p>{round.quorum && <p className="mt-1"><strong>Quórum na abertura:</strong> {round.quorum.present} presentes · mínimo {round.quorum.minimum} · verificado em {dateTimeLabel(round.quorum.verifiedAt)}</p>}{round.tally && round.disclosureAuthorized && <p className="mt-1"><strong>Apuração registrada:</strong> {round.tally.favor} a favor · {round.tally.against} contra · {round.tally.abstention ?? "não informado"} abstenções · {round.tally.notVoted ?? "não informado"} não votaram (total {round.tally.total})</p>}
              {round.tally && !round.disclosureAuthorized && <p className="mt-1 text-xs text-slate-500">Apuração não exibida: divulgação não autorizada nesta fotografia.</p>}
              {round.proclamation && round.disclosureAuthorized && <p className="mt-2 rounded bg-emerald-50 p-2"><strong>Proclamação oficial:</strong> {round.proclamation.declaration} · {round.proclamation.basis} · {dateTimeLabel(round.proclamation.proclaimedAt)}</p>}
              {round.proclamation && !round.disclosureAuthorized && <p className="mt-2 text-xs text-slate-500">Proclamação não exibida: divulgação não autorizada nesta fotografia.</p>}
            </div>
          </div>
          {round.reason && <p className="mt-2 text-sm text-slate-600"><strong>Observação:</strong> {round.reason}</p>}
          {round.documentVersions.length > 0 && <p className="mt-2 text-xs text-slate-600"><strong>Documentos vinculados:</strong> {round.documentVersions.map((doc) => `${doc.title || doc.documentType || "Documento"} · versão ${doc.id}${doc.documentNumber ? ` · nº ${doc.documentNumber}` : ""}`).join("; ")}</p>}
          {round.disclosureAuthorized && round.votes.length > 0 && <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{round.votes.map((vote, index) => <div key={`${vote.name}-${index}`} className="rounded bg-slate-50 px-3 py-2 text-sm"><strong>{vote.name}</strong> · {vote.choice}<p className="text-xs text-slate-500">{vote.source} · {dateTimeLabel(vote.receivedAt)}</p></div>)}</div>}
          {!round.disclosureAuthorized && <p className="mt-3 text-xs text-slate-500">Detalhes nominais não são exibidos nesta rodada porque a divulgação não está autorizada.</p>}
        </section>) : <p className="text-sm text-slate-500">Nenhuma rodada registrada.</p>}
      </CardContent>
    </Card>

    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-base">Oradores e execução</CardTitle><CardDescription>Tempos conforme registro; nenhum valor é inferido.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2 rounded-md bg-slate-50 p-3 text-sm sm:grid-cols-3">
            <p><strong>Início</strong><br />{dateTimeLabel(dossier.execution.startedAt)}</p>
            <p><strong>Encerramento</strong><br />{dateTimeLabel(dossier.execution.endedAt)}</p>
            <p><strong>Total decorrido</strong><br />{durationLabel(dossier.execution.totalSeconds)}</p>
            <p><strong>Suspenso</strong><br />{durationLabel(dossier.execution.suspendedSeconds)}</p>
            <p><strong>Tempo efetivo</strong><br />{durationLabel(dossier.execution.effectiveSeconds)}</p>
          </div>
          {dossier.speeches.length ? dossier.speeches.map((speech, index) => <div key={`${speech.name}-${index}`} className="flex flex-wrap justify-between gap-2 rounded border px-3 py-2 text-sm">
            <div><strong>{speech.name}</strong><p className="text-xs text-slate-500">{speech.status}{speech.context ? ` · ${speech.context}` : ""}</p></div>
            <span className="text-slate-600">Decorrido {durationLabel(speech.elapsedSeconds)} · duração {durationLabel(speech.durationSeconds)}</span>
          </div>) : <p className="text-sm text-slate-500">Nenhum registro de fala.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Linha do tempo</CardTitle><CardDescription>Ocorrências e justificativas registradas durante a sessão.</CardDescription></CardHeader>
        <CardContent>
          <ol className="space-y-3 border-l border-emerald-200 pl-4">
            {dossier.timeline.length ? dossier.timeline.map((item) => <li key={item.id} className="relative text-sm before:absolute before:-left-[21px] before:top-1.5 before:h-2 before:w-2 before:rounded-full before:bg-emerald-700">
              <p className="font-medium text-slate-800">{item.action}</p><p className="text-xs text-slate-600">{dateTimeLabel(item.at)} · {item.actor}</p>
              {item.reason && <p className="mt-1 text-slate-600">{item.reason}</p>}
            </li>) : <li className="text-sm text-slate-500">Nenhuma ocorrência na linha do tempo.</li>}
          </ol>
        </CardContent>
      </Card>
    </div>
  </div>;
}

function countAttendance(entries: SessionDossier["snapshot"]["attendance"]) {
  return { present: entries.filter((item) => /present/i.test(item.status)).length };
}

function Metric({ title, value, detail }: { title: string; value: string; detail: string }) {
  return <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 p-4">
    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">{title}</p>
    <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
    <p className="mt-1 text-xs text-slate-600">{detail}</p>
  </div>;
}
