import { readFile } from "node:fs/promises";
import { jsPDF } from "jspdf";
import type { MinutesVersion, SessionDossier } from "../../shared/sessionMinutes";
import { minutesStatusLabels } from "../../shared/sessionMinutes";

const date = (value: string | null) => value ? new Date(value).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "Não registrado";
const day = (value: string) => value.slice(0,10).split("-").reverse().join("/");
const choice = (value: string) => ({ A_FAVOR: "A favor", CONTRA: "Contra", ABSTENCAO: "Abstenção" }[value] ?? value);
export const movementLabels: Record<string,string> = {
  present: "Presença", late: "Entrada tardia", temporary_exit: "Saída temporária", permanent_exit: "Saída definitiva",
  return: "Retorno", absent: "Ausência", justified: "Ausência justificada",
};
const actions: Record<string,string> = {
  execution_start: "Início dos trabalhos", execution_advance: "Avanço do roteiro", execution_suspend: "Suspensão",
  execution_resume: "Retomada", execution_finish: "Encerramento formal", execution_occurrence: "Ocorrência",
  execution_skip: "Dispensa de etapa", select_item: "Seleção de matéria", present_item: "Apresentação da matéria",
  begin_reading: "Início da leitura", begin_discussion: "Início da discussão", begin_quorum: "Verificação de quórum",
  open_vote: "Abertura da votação", close_vote: "Encerramento da votação", tally_vote: "Apuração",
  proclaim_result: "Proclamação", annul: "Anulação", postpone: "Adiamento", withdraw: "Retirada",
};
export function factSections(d: SessionDossier): Array<{ title: string; lines: string[] }> {
  const event = d.snapshot.event;
  return [
    { title: "Identificação e duração", lines: [
      `${event.category} nº ${event.eventNumber} - ${day(event.eventDate)}, ${event.eventTime}. Local: ${event.location || "Não informado"}.`,
      `Abertura: ${date(d.execution.startedAt)}. Encerramento: ${date(d.execution.endedAt)}.`,
      `Duração total: ${d.execution.totalSeconds ?? "não registrada"} s. Tempo suspenso: ${d.execution.suspendedSeconds} s. Tempo efetivo: ${d.execution.effectiveSeconds ?? "não registrado"} s.`,
    ] },
    { title: "Presenças registradas", lines: d.snapshot.attendance.map(a => `${a.name}: ${a.status}; registro em ${date(a.registeredAt)}.`) },
    { title: "Chamadas e movimentações", lines: [
      ...d.calls.map(c => `Chamada ${c.type}: ${date(c.openedAt)} até ${date(c.closedAt)}; aberta por ${c.openedBy}.`),
      ...d.movements.map(m => `${date(m.occurredAt)} - ${m.name}: ${movementLabels[m.type] ?? m.type}; origem ${m.source}${m.correctsId ? "; retificação de lançamento anterior" : ""}.`),
    ] },
    { title: "Quórum configurado", lines: d.quorum
      ? [`Mínimo informado: ${d.quorum.minimum}. Regra (descrição): ${d.quorum.rule}. Fundamento informado: ${d.quorum.basis}.`]
      : ["Não há regra de quórum registrada. Nenhuma regra foi presumida."] },
    { title: "Pauta registrada", lines: d.snapshot.agenda.sections.flatMap(s => s.items.map(i =>
      `${s.title}: ${i.title}; apreciação ${i.appreciationType}; ${i.executed ? "com registro de condução" : "sem registro de condução"}.`)) },
    { title: "Votações por matéria e turno", lines: d.rounds.flatMap(r => [
      `${r.itemTitle} - rodada ${r.sequence}; turno ${r.turn ?? "não informado"}; modalidade ${r.mode ?? "não informada"}; revisão da pauta ${r.agendaRevision ?? "não registrada"}.`,
      `Regra: ${r.rule ?? "não registrada"}. Fundamento: ${r.basis ?? "não registrado"}. Abertura: ${date(r.openedAt)}. Encerramento: ${date(r.closedAt)}.`,
      ...(r.quorum ? [`Quórum verificado na abertura: ${r.quorum.present} presentes de ${r.quorum.eligible} elegíveis; mínimo ${r.quorum.minimum}; verificação ${date(r.quorum.verifiedAt)}.`] : ["Quórum de abertura não registrado no snapshot da rodada."]),
      `Snapshot de aptos na abertura: ${r.eligible.map(e => e.name).join(", ") || "não registrado"}. Recebidos: ${r.received}.`,
      `Versões documentais: ${r.documentVersions.map(v => `${v.documentType ?? v.title ?? "Documento"} nº ${v.documentNumber ?? v.id}`).join("; ") || "não registradas"}.`,
      r.invalidated ? `RODADA ANULADA: ${r.reason ?? "Consultar histórico da sessão"}. Não integra resultado válido.`
        : r.disclosureAuthorized && r.proclamation
          ? `Resultado proclamado: ${r.proclamation.declaration}. Fundamento: ${r.proclamation.basis}. Data: ${date(r.proclamation.proclaimedAt)}.`
          : "Resultado não divulgado. Não é permitido inferir decisão a partir da contagem.",
      ...(r.disclosureAuthorized && !r.invalidated && r.tally ? [
        `A favor: ${r.tally.favor}; contra: ${r.tally.against}; abstenções: ${r.tally.abstention ?? "não informado"}; não votaram: ${r.tally.notVoted ?? "não informado"}.`,
        ...r.votes.map(v => `${v.name}: ${choice(v.choice)}; origem ${v.source === "manual" ? "contingência nominal manual autorizada" : "eletrônica"}; recebido em ${date(v.receivedAt)}.`),
      ] : []),
    ]) },
    { title: "Oradores e tempos", lines: d.speeches.map(s =>
      `${s.name}; contexto ${s.context ?? "não informado"}; situação ${s.status}; solicitação ${date(s.requestedAt)}; tempo previsto ${s.durationSeconds ?? "não registrado"} s; utilizado ${s.elapsedSeconds ?? "não registrado"} s.`) },
    { title: "Histórico cronológico confirmado", lines: [
      ...d.timeline.map(t => ({ at: t.at, text: `${date(t.at)} - ${actions[t.action] ?? t.action}; responsável ${t.actor}${t.reason ? `; motivo: ${t.reason}` : ""}.` })),
      ...d.calls.flatMap(c => [
        { at: c.openedAt, text: `${date(c.openedAt)} - Chamada ${c.type} aberta por ${c.openedBy}.` },
        ...(c.closedAt ? [{ at: c.closedAt, text: `${date(c.closedAt)} - Chamada encerrada por ${c.closedBy ?? "responsável registrado"}.` }] : []),
      ]),
      ...d.movements.map(m => ({ at: m.occurredAt, text: `${date(m.occurredAt)} - ${m.name}: ${movementLabels[m.type] ?? m.type}.` })),
    ].sort((a,b) => Date.parse(a.at)-Date.parse(b.at)).map(t => t.text) },
  ];
}
export function draftText(dossier: SessionDossier) {
  return `MINUTA DE ATA - SUJEITA A REVISÃO, APROVAÇÃO E ASSINATURA\n\n${factSections(dossier)
    .map(section => `${section.title.toUpperCase()}\n${section.lines.join("\n") || "Nenhum registro disponível."}`).join("\n\n")}`;
}

/** One safe CSV encoder for all institutional exports, including spreadsheet-formula defense. */
export function encodeCsv(rows: unknown[][]) {
  return "\uFEFF"+rows.map(row => row.map(value => {
    let text = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(text.trimStart())) text = "'"+text;
    return `"${text.replace(/"/g,'""')}"`;
  }).join(";")).join("\r\n");
}
export function dossierCsv(d: SessionDossier) {
  return encodeCsv([["Seção","Registro"], ...factSections(d).flatMap(s => s.lines.map(line => [s.title,line]))]);
}

/** Server-generated bytes: arbitrary uploaded PDFs cannot be passed off as approved minutes. */
export async function renderInstitutionalPdf(d: SessionDossier, minutes?: MinutesVersion): Promise<Buffer> {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const width = 180, left = 15;
  let y = 18;
  const logo = await readFile("attached_assets/logo-camara-urania.png");
  const data = "data:image/png;base64,"+logo.toString("base64");
  const image = pdf.getImageProperties(data);
  const logoWidth = Math.min(60,24*image.width/image.height);
  const height = logoWidth*image.height/image.width;
  pdf.addImage(data,"PNG",left,y,logoWidth,height);
  y += height+12;
  const line = (text: string, bold=false, size=10) => {
    pdf.setFont("helvetica",bold ? "bold" : "normal"); pdf.setFontSize(size);
    for (const part of pdf.splitTextToSize(text,width) as string[]) {
      if (y>271) { pdf.addPage(); y=20; }
      pdf.text(part,left,y); y += size*0.45;
    }
    y += 2;
  };
  pdf.setProperties({ title: minutes ? `Ata - versão ${minutes.version}` : "Relatório de Sessão", author: "Câmara Municipal de Urânia" });
  line(minutes ? `ATA DE SESSÃO - ${minutesStatusLabels[minutes.status].toUpperCase()}` : "RELATÓRIO DE REGISTROS DA SESSÃO",true,15);
  if (minutes) {
    line(`Versão ${minutes.version}. Conteúdo e fatos preservados sob SHA-256: ${minutes.contentHash}`,false,8);
    line("Texto da ata - redação revisável, separada dos registros de origem",true,11);
    for (const text of minutes.body.split(/\r?\n/)) line(text || " ");
    line(`Aprovação: ${minutes.approvedBy ?? "pendente"} - ${date(minutes.approvedAt)}.`,false,9);
    line(`Assinatura interna: ${minutes.signedBy ?? "pendente"} - ${date(minutes.signedAt)}.`,false,9);
    line("A assinatura é um registro autenticado no sistema, vinculado à versão e ao hash. Não constitui assinatura digital certificada.",false,8);
    if (!["approved","signed","published"].includes(minutes.status)) line("MINUTA: NÃO É ATA APROVADA OU PUBLICADA.",true,11);
    pdf.addPage(); y=20;
    line("ANEXO - FATOS OFICIAIS PRESERVADOS",true,14);
  }
  for (const section of factSections(d)) {
    y += 3; line(section.title,true,11);
    for (const text of section.lines.length ? section.lines : ["Nenhum registro disponível."]) line(text);
  }
  const pages = pdf.getNumberOfPages();
  for (let p=1;p<=pages;p++) {
    pdf.setPage(p); pdf.setFontSize(8); pdf.setTextColor(85,105,95);
    pdf.text(`Câmara Municipal de Urânia - Registros oficiais da sessão | Página ${p} de ${pages}`,15,287);
  }
  return Buffer.from(pdf.output("arraybuffer"));
}
