import type { SessionReportSnapshot } from "@shared/sessionReports";
import logoPath from "@assets/logo-camara-urania.png";

function displayDate(value: string) {
  const date = value.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : date;
}

async function loadLogoDataUrl() {
  const response = await fetch(logoPath);
  if (!response.ok) throw new Error("Não foi possível carregar a marca institucional para o PDF.");
  const reader = new FileReader();
  const data = new Promise<string>((resolve, reject) => {
    reader.onload = () => typeof reader.result === "string"
      ? resolve(reader.result)
      : reject(new Error("Não foi possível preparar a marca institucional."));
    reader.onerror = () => reject(new Error("Não foi possível preparar a marca institucional."));
  });
  reader.readAsDataURL(await response.blob());
  return data;
}

export async function generateSessionReportPdf(snapshot: SessionReportSnapshot, version: number) {
  const [{ jsPDF }, { default: autoTable }, logoDataUrl] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    loadLogoDataUrl(),
  ]);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const left = 15;
  const width = 180;
  const emittedAt = new Date();
  pdf.setProperties({
    title: `Ata e relatório — ${snapshot.event.category} nº ${snapshot.event.eventNumber} — versão ${version}`,
    subject: "Registro institucional da sessão",
    author: "Câmara Municipal de Urânia",
  });
  pdf.addImage(logoDataUrl, "PNG", left, 7, 45, 19);
  pdf.setTextColor(15, 23, 42);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text("ATA E RELATÓRIO DA SESSÃO", left, 38);
  pdf.setDrawColor(37, 99, 235);
  pdf.setLineWidth(1);
  pdf.line(left, 43, left + width, 43);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(`${snapshot.event.category} nº ${snapshot.event.eventNumber}`, left, 52);
  pdf.text(`Data da sessão: ${displayDate(snapshot.event.eventDate)} · Horário: ${snapshot.event.eventTime}`, left, 58);
  pdf.text(`Local: ${snapshot.event.location}`, left, 64);
  pdf.text(`Situação registrada: ${snapshot.event.status} · Pauta: ${snapshot.agenda.status}`, left, 70);
  pdf.text(`Versão do documento: ${version} · Emitido em: ${emittedAt.toLocaleDateString("pt-BR")}`, left, 76);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.setTextColor(30, 64, 175);
  pdf.text("Presença registrada", left, 88);
  autoTable(pdf, {
    startY: 92,
    head: [["Vereador", "Situação registrada", "Data do registro"]],
    body: snapshot.attendance.length
      ? snapshot.attendance.map((entry) => [
        entry.name,
        entry.status,
        entry.registeredAt ? new Date(entry.registeredAt).toLocaleString("pt-BR") : "—",
      ])
      : [["Nenhum lançamento de presença registrado.", "—", "—"]],
    margin: { left, right: left },
    tableWidth: width,
    styles: { font: "helvetica", fontSize: 8, cellPadding: 2.5, overflow: "linebreak", textColor: [30, 41, 59] },
    headStyles: { fillColor: [239, 246, 255], textColor: [30, 64, 175], fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 74 }, 1: { cellWidth: 47 }, 2: { cellWidth: 59 } },
  });

  let y = (pdf as any).lastAutoTable.finalY + 9;
  const pageIfNeeded = (required = 25) => {
    if (y + required > 273) {
      pdf.addPage();
      y = 18;
    }
  };

  pageIfNeeded();
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.setTextColor(30, 64, 175);
  pdf.text("Pauta e condução registrada", left, y);
  y += 4;
  const agendaRows = snapshot.agenda.sections.flatMap((section) => section.items.map((item) => [
    section.title,
    item.title,
    item.appreciationType,
    item.executed ? "Selecionado na condução" : "Sem registro de seleção",
  ]));
  autoTable(pdf, {
    startY: y,
    head: [["Seção", "Matéria ou documento", "Apreciação", "Registro"]],
    body: agendaRows.length ? agendaRows : [["—", "Nenhum item cadastrado na pauta.", "—", "—"]],
    margin: { left, right: left },
    tableWidth: width,
    styles: { font: "helvetica", fontSize: 7.5, cellPadding: 2, overflow: "linebreak", textColor: [30, 41, 59] },
    headStyles: { fillColor: [239, 246, 255], textColor: [30, 64, 175], fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 34 }, 1: { cellWidth: 81 }, 2: { cellWidth: 25 }, 3: { cellWidth: 40 } },
  });
  y = (pdf as any).lastAutoTable.finalY + 9;

  pageIfNeeded();
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.setTextColor(30, 64, 175);
  pdf.text("Votações nominais encerradas", left, y);
  y += 5;
  if (!snapshot.votingRounds.length) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(51, 65, 85);
    pdf.text("Nenhuma rodada encerrada foi registrada para esta sessão.", left, y + 2);
    y += 10;
  }
  for (const round of snapshot.votingRounds) {
    pageIfNeeded(24);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(15, 23, 42);
    const titleLines = pdf.splitTextToSize(`Rodada ${round.sequence} · ${round.itemTitle}`, width);
    pdf.text(titleLines, left, y);
    y += titleLines.length * 4 + 1;
    autoTable(pdf, {
      startY: y,
      head: [["Vereador", "Voto registrado", "Recebido em"]],
      body: round.votes.length
        ? round.votes.map((vote) => [
          vote.name,
          vote.choice === "A_FAVOR" ? "A favor" : "Contra",
          vote.receivedAt ? new Date(vote.receivedAt).toLocaleString("pt-BR") : "—",
        ])
        : [["Nenhum voto registrado nesta rodada.", "—", "—"]],
      margin: { left, right: left },
      tableWidth: width,
      styles: { font: "helvetica", fontSize: 8, cellPadding: 2, overflow: "linebreak", textColor: [30, 41, 59] },
      headStyles: { fillColor: [239, 246, 255], textColor: [30, 64, 175], fontStyle: "bold" },
      columnStyles: { 0: { cellWidth: 74 }, 1: { cellWidth: 47 }, 2: { cellWidth: 59 } },
    });
    y = (pdf as any).lastAutoTable.finalY + 7;
  }

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text("Documento gerado a partir dos registros da sessão. Sem cálculo de quórum ou inclusão de fundamento legal.", left, 286);
    pdf.text(`Página ${page} de ${pageCount}`, left + width, 291, { align: "right" });
  }
  return pdf.output("blob");
}
