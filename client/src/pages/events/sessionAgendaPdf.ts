import type { SessionAgendaSection } from "@shared/sessionAgendas";
import type { AgendaActivityOption, AgendaDocumentOption, AgendaEventOption } from "./sessionAgendaTypes";

function displayDate(value: string) {
  const date = value.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

function itemTitle(
  item: SessionAgendaSection["items"][number],
  activities: AgendaActivityOption[],
  documents: AgendaDocumentOption[],
) {
  if (item.title.trim()) return item.title.trim();
  if (item.activityId) return activities.find((activity) => activity.id === item.activityId)?.description ?? "Matéria legislativa";
  if (item.documentId) {
    const document = documents.find((candidate) => candidate.id === item.documentId);
    return document ? `${document.documentType} nº ${document.documentNumber}` : "Documento";
  }
  return "Item avulso";
}

export async function generateSessionAgendaPdf(
  event: AgendaEventOption,
  sections: SessionAgendaSection[],
  activities: AgendaActivityOption[],
  documents: AgendaDocumentOption[],
  logoDataUrl?: string,
) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const left = 15;
  const width = 180;
  pdf.setProperties({ title: `Pauta — ${event.category} nº ${event.eventNumber}`, subject: "Pauta legislativa" });
  if (logoDataUrl) pdf.addImage(logoDataUrl, "PNG", left, 6, 44, 19);
  pdf.setTextColor(15, 23, 42);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(15);
  if (!logoDataUrl) pdf.text("CÂMARA MUNICIPAL DE URÂNIA", left, 19);
  pdf.setDrawColor(37, 99, 235);
  pdf.setLineWidth(1.2);
  pdf.line(left, 28, left + width, 28);
  pdf.setFontSize(17);
  pdf.text("PAUTA DA SESSÃO", left, 39);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(`${event.category} nº ${event.eventNumber}`, left, 47);
  pdf.text(`Data: ${displayDate(event.eventDate)} · Horário: ${event.eventTime}`, left, 53);
  pdf.text(`Local: ${event.location}`, left, 59);

  let y = 68;
  for (const section of sections) {
    if (y > 252) {
      pdf.addPage();
      y = 18;
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.setTextColor(30, 64, 175);
    pdf.text(section.title || "Seção sem título", left, y);
    y += 3;
    const rows = section.items.map((item, index) => {
      const sourceTitle = itemTitle(item, activities, documents);
      const detailLines = [
        item.author ? `Autoria: ${item.author}` : "",
        item.ementa ? `Ementa: ${item.ementa}` : "",
        item.legalBasis ? `Fundamento: ${item.legalBasis}` : "",
      ].filter(Boolean);
      const material = [sourceTitle, ...detailLines].join("\n");
      const appreciation = item.appreciationType === "votacao"
        ? "Votação"
        : item.appreciationType === "discussao" ? "Discussão" : "Leitura";
      return [
        String(index + 1),
        material,
        appreciation,
        item.turn || "—",
        item.quorumRule || "—",
      ];
    });
    autoTable(pdf, {
      startY: y,
      head: [["Item", "Matéria / documento", "Apreciação", "Turno", "Quórum"]],
      body: rows.length ? rows : [["—", "Nenhum item nesta seção.", "—", "—", "—"]],
      margin: { left, right: left },
      tableWidth: width,
      styles: { font: "helvetica", fontSize: 8, cellPadding: 2.5, overflow: "linebreak", textColor: [30, 41, 59] },
      headStyles: { fillColor: [239, 246, 255], textColor: [30, 64, 175], fontStyle: "bold" },
      columnStyles: {
        0: { cellWidth: 10 },
        1: { cellWidth: 94 },
        2: { cellWidth: 26 },
        3: { cellWidth: 20 },
        4: { cellWidth: 30 },
      },
      didDrawPage: () => {
        pdf.setDrawColor(203, 213, 225);
        pdf.setLineWidth(0.25);
        pdf.line(left, 282, left + width, 282);
      },
    });
    y = (pdf as any).lastAutoTable.finalY + 8;
  }

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`Emitida em ${new Date().toLocaleDateString("pt-BR")}`, left, 288);
    pdf.text(`Página ${page} de ${pageCount}`, left + width, 288, { align: "right" });
  }
  return pdf.output("blob");
}
