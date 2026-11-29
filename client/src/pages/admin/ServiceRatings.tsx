import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Star, Download, BarChart2, MessageSquare, Filter, TrendingUp, FileText } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { ServiceRating } from "@shared/schema";

function StarDisplay({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          className={`w-4 h-4 ${s <= rating ? "fill-yellow-400 text-yellow-400" : "text-gray-200"}`}
        />
      ))}
    </div>
  );
}

function ratingLabel(r: number) {
  return ["", "Muito ruim", "Ruim", "Regular", "Bom", "Excelente"][r] || "";
}

function ratingColor(r: number) {
  if (r === 5) return "bg-green-100 text-green-800";
  if (r === 4) return "bg-blue-100 text-blue-800";
  if (r === 3) return "bg-yellow-100 text-yellow-800";
  if (r <= 2) return "bg-red-100 text-red-800";
  return "bg-gray-100 text-gray-800";
}

function formatDate(d: any) {
  if (!d) return "—";
  try {
    const date = typeof d === "string" ? new Date(d) : d;
    if (isNaN(date.getTime())) return "—";
    return format(date, "dd/MM/yyyy HH:mm", { locale: ptBR });
  } catch {
    return "—";
  }
}

function starsText(r: number) {
  return "★".repeat(r) + "☆".repeat(5 - r);
}

export default function ServiceRatings() {
  const [filterPage, setFilterPage] = useState("all");
  const [filterRating, setFilterRating] = useState("all");
  const [search, setSearch] = useState("");
  const [exportingPdf, setExportingPdf] = useState(false);

  const { data: ratings = [], isLoading } = useQuery<ServiceRating[]>({
    queryKey: ["/api/admin/service-ratings"],
  });

  const pages = useMemo(() => {
    const set = new Set(ratings.map((r) => r.pageName));
    return Array.from(set).sort();
  }, [ratings]);

  const filtered = useMemo(() => {
    return ratings.filter((r) => {
      if (filterPage !== "all" && r.pageName !== filterPage) return false;
      if (filterRating !== "all" && r.rating !== parseInt(filterRating)) return false;
      if (search) {
        const q = search.toLowerCase();
        if (
          !r.pageName.toLowerCase().includes(q) &&
          !(r.comment || "").toLowerCase().includes(q)
        )
          return false;
      }
      return true;
    });
  }, [ratings, filterPage, filterRating, search]);

  const stats = useMemo(() => {
    if (!ratings.length) return { avg: "0.0", total: 0, five: 0, low: 0 };
    const avg = ratings.reduce((s, r) => s + r.rating, 0) / ratings.length;
    const five = ratings.filter((r) => r.rating === 5).length;
    const low = ratings.filter((r) => r.rating <= 2).length;
    return { avg: avg.toFixed(1), total: ratings.length, five, low };
  }, [ratings]);

  // ── CSV Export ─────────────────────────────────────────────────────────────
  const handleExportCSV = () => {
    const header = ["ID", "Página", "URL", "Avaliação", "Nota", "Comentário/Sugestão", "Data"];
    const rows = filtered.map((r) => [
      r.id,
      `"${r.pageName}"`,
      `"${r.pageUrl}"`,
      `"${ratingLabel(r.rating)}"`,
      r.rating,
      `"${(r.comment || "").replace(/"/g, '""')}"`,
      formatDate(r.createdAt),
    ]);
    const csv = [header, ...rows].map((row) => row.join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `avaliacoes-servico-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ── PDF Export ─────────────────────────────────────────────────────────────
  const handleExportPDF = async () => {
    setExportingPdf(true);
    try {
      const { default: jsPDF } = await import("jspdf");
      const { default: autoTable } = await import("jspdf-autotable");

      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const pageW = doc.internal.pageSize.getWidth();
      const now = format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });

      // ── Header band ──────────────────────────────────────────────────────
      doc.setFillColor(30, 58, 138); // indigo-900
      doc.rect(0, 0, pageW, 22, "F");

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.text("Câmara Municipal de Urânia — Avaliações de Serviço", 14, 10);

      doc.setFontSize(8);
      doc.setFont("helvetica", "normal");
      doc.text(`Gerado em: ${now}`, 14, 17);

      const activeFilters: string[] = [];
      if (filterPage !== "all") activeFilters.push(`Página: ${filterPage}`);
      if (filterRating !== "all") activeFilters.push(`Nota: ${ratingLabel(parseInt(filterRating))}`);
      if (search) activeFilters.push(`Busca: "${search}"`);
      const filterText = activeFilters.length
        ? `Filtros ativos: ${activeFilters.join(" | ")}`
        : "Todos os registros (sem filtros)";
      doc.text(filterText, pageW - 14, 17, { align: "right" });

      // ── Summary boxes ────────────────────────────────────────────────────
      const boxY = 26;
      const boxes = [
        { label: "Total de avaliações", value: String(filtered.length) },
        { label: "Média geral", value: stats.avg + " ★" },
        { label: "Notas 5 estrelas", value: String(filtered.filter((r) => r.rating === 5).length) },
        { label: "Notas baixas (≤2)", value: String(filtered.filter((r) => r.rating <= 2).length) },
      ];

      const boxW = (pageW - 28) / boxes.length;
      boxes.forEach((b, i) => {
        const x = 14 + i * (boxW + 2);
        doc.setFillColor(241, 245, 249); // slate-100
        doc.roundedRect(x, boxY, boxW, 14, 2, 2, "F");
        doc.setTextColor(100, 116, 139); // slate-500
        doc.setFontSize(7);
        doc.setFont("helvetica", "normal");
        doc.text(b.label, x + boxW / 2, boxY + 4.5, { align: "center" });
        doc.setTextColor(15, 23, 42); // slate-900
        doc.setFontSize(11);
        doc.setFont("helvetica", "bold");
        doc.text(b.value, x + boxW / 2, boxY + 11, { align: "center" });
      });

      // ── Table ────────────────────────────────────────────────────────────
      autoTable(doc, {
        startY: boxY + 18,
        head: [["#", "Página", "URL", "Estrelas", "Avaliação", "Comentário / Sugestão", "Data"]],
        body: filtered.map((r, idx) => [
          idx + 1,
          r.pageName,
          r.pageUrl,
          starsText(r.rating),
          ratingLabel(r.rating),
          r.comment || "—",
          formatDate(r.createdAt),
        ]),
        headStyles: {
          fillColor: [30, 58, 138],
          textColor: 255,
          fontStyle: "bold",
          fontSize: 8,
          halign: "left",
        },
        bodyStyles: {
          fontSize: 8,
          textColor: [30, 30, 30],
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        columnStyles: {
          0: { cellWidth: 8, halign: "center" },
          1: { cellWidth: 38 },
          2: { cellWidth: 38, textColor: [100, 116, 139], fontSize: 7 },
          3: { cellWidth: 22, halign: "center" },
          4: { cellWidth: 22 },
          5: { cellWidth: "auto" },
          6: { cellWidth: 30, halign: "center" },
        },
        didDrawPage: (data: any) => {
          const pgCount = (doc as any).internal.getNumberOfPages();
          const pgNum = data.pageNumber;
          doc.setFontSize(7);
          doc.setTextColor(150);
          doc.setFont("helvetica", "normal");
          doc.text(
            `Página ${pgNum} de ${pgCount}`,
            pageW / 2,
            doc.internal.pageSize.getHeight() - 6,
            { align: "center" }
          );
          doc.text(
            "Câmara Municipal de Urânia — Sistema de Gerenciamento Legislativo",
            14,
            doc.internal.pageSize.getHeight() - 6
          );
        },
        margin: { left: 14, right: 14 },
        tableLineColor: [226, 232, 240],
        tableLineWidth: 0.1,
      });

      doc.save(`avaliacoes-servico-${format(new Date(), "yyyy-MM-dd")}.pdf`);
    } catch (err) {
      console.error("Erro ao gerar PDF:", err);
    } finally {
      setExportingPdf(false);
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Star className="w-6 h-6 text-yellow-500" />
            Avaliações de Serviço
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Avaliações enviadas pelos cidadãos nas páginas públicas do portal
          </p>
        </div>

        {/* Export buttons */}
        <div className="flex items-center gap-2">
          <Button onClick={handleExportCSV} variant="outline" className="flex items-center gap-2">
            <Download className="w-4 h-4" />
            CSV
          </Button>
          <Button
            onClick={handleExportPDF}
            disabled={exportingPdf || filtered.length === 0}
            variant="outline"
            className="flex items-center gap-2 border-red-200 text-red-700 hover:bg-red-50 hover:border-red-300"
          >
            <FileText className="w-4 h-4" />
            {exportingPdf ? "Gerando PDF..." : "PDF"}
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
              <BarChart2 className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Total</p>
              <p className="text-2xl font-bold text-gray-800">{stats.total}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-yellow-100 flex items-center justify-center">
              <Star className="w-5 h-5 text-yellow-500" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Média</p>
              <p className="text-2xl font-bold text-gray-800">{stats.avg}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">5 estrelas</p>
              <p className="text-2xl font-bold text-gray-800">{stats.five}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
              <MessageSquare className="w-5 h-5 text-red-500" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Baixas (≤2)</p>
              <p className="text-2xl font-bold text-gray-800">{stats.low}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium text-gray-600 flex items-center gap-2">
            <Filter className="w-4 h-4" />
            Filtros
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row gap-3 flex-wrap">
          <Input
            placeholder="Buscar por página ou comentário..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="sm:max-w-xs"
          />
          <Select value={filterPage} onValueChange={setFilterPage}>
            <SelectTrigger className="sm:w-56">
              <SelectValue placeholder="Todas as páginas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as páginas</SelectItem>
              {pages.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filterRating} onValueChange={setFilterRating}>
            <SelectTrigger className="sm:w-48">
              <SelectValue placeholder="Todas as notas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as notas</SelectItem>
              <SelectItem value="5">⭐⭐⭐⭐⭐ Excelente</SelectItem>
              <SelectItem value="4">⭐⭐⭐⭐ Bom</SelectItem>
              <SelectItem value="3">⭐⭐⭐ Regular</SelectItem>
              <SelectItem value="2">⭐⭐ Ruim</SelectItem>
              <SelectItem value="1">⭐ Muito ruim</SelectItem>
            </SelectContent>
          </Select>
          {(filterPage !== "all" || filterRating !== "all" || search) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setFilterPage("all"); setFilterRating("all"); setSearch(""); }}
            >
              Limpar filtros
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-gray-500">Carregando avaliações...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-gray-400">
              <Star className="w-10 h-10 mx-auto mb-2 text-gray-300" />
              <p>Nenhuma avaliação encontrada</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-gray-50">
                    <th className="px-4 py-3 text-left font-medium text-gray-600">Página</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-600">Avaliação</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-600">Nota</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-600 max-w-xs">Comentário / Sugestão</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-600">Data</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r, i) => (
                    <tr
                      key={r.id}
                      className={`border-b transition-colors hover:bg-gray-50 ${i % 2 === 0 ? "" : "bg-gray-50/40"}`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-800">{r.pageName}</div>
                        <div className="text-xs text-gray-400 truncate max-w-[160px]">{r.pageUrl}</div>
                      </td>
                      <td className="px-4 py-3">
                        <StarDisplay rating={r.rating} />
                      </td>
                      <td className="px-4 py-3">
                        <Badge className={`text-xs ${ratingColor(r.rating)}`}>
                          {ratingLabel(r.rating)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        {r.comment ? (
                          <p className="text-gray-700 text-xs leading-relaxed line-clamp-3">{r.comment}</p>
                        ) : (
                          <span className="text-gray-300 text-xs italic">Sem comentário</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">
                        {formatDate(r.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="px-4 py-3 border-t text-xs text-gray-400 text-right">
                {filtered.length} avaliação(ões) exibida(s) de {ratings.length} total
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
