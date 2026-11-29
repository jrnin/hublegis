import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  FileText,
  Plus,
  Search,
  Settings2,
  X,
} from "lucide-react";
import "./_group.css";

const records = [
  { code: "EM-2026-014", year: "2026", date: "14/02/2026", author: "Ana Paula Ribeiro", sphere: "Estadual", agency: "Secretaria de Saúde", status: "Em análise", amount: "R$ 120.000,00" },
  { code: "EM-2026-013", year: "2026", date: "03/02/2026", author: "Marcos Vinícius Costa", sphere: "Federal", agency: "Ministério das Cidades", status: "Cadastrada", amount: "R$ 85.000,00" },
  { code: "EM-2025-026", year: "2025", date: "18/11/2025", author: "Luciana Martins", sphere: "Estadual", agency: "Secretaria de Educação", status: "Concluída", amount: "R$ 60.000,00" },
];

export function AlignedEmendas() {
  const [search, setSearch] = useState("");
  const [activeDialog, setActiveDialog] = useState<"cadastros" | "nova" | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<(typeof records)[number] | null>(null);
  const filteredRecords = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("pt-BR");
    if (!query) return records;
    return records.filter((record) =>
      [record.code, record.year, record.date, record.author, record.sphere, record.agency, record.status, record.amount]
        .some((value) => value.toLocaleLowerCase("pt-BR").includes(query)),
    );
  }, [search]);

  return (
    <main className="emendas-theme min-h-[100dvh] bg-slate-50/80 px-4 py-6 text-slate-900 sm:px-7 sm:py-8">
      <div className="mx-auto w-full max-w-7xl">
        <header className="mb-6 border-b border-slate-200 pb-5">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-700">
                <Settings2 className="h-4 w-4" aria-hidden="true" /> Administração do sistema
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Emendas impositivas</h1>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
                Cadastre e acompanhe emendas legislativas e seus dados principais.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveDialog("cadastros")}
                className="inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-blue-700 transition-colors hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
              >
                <Settings2 size={16} aria-hidden="true" /> Cadastros
              </button>
              <button
                type="button"
                onClick={() => setActiveDialog("nova")}
                className="inline-flex min-h-10 items-center gap-2 rounded-md bg-blue-700 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
              >
                <Plus size={16} aria-hidden="true" /> Nova emenda
              </button>
            </div>
          </div>
        </header>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-labelledby="emendas-list-title">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 id="emendas-list-title" className="text-lg font-semibold text-slate-900">Emendas cadastradas</h2>
              <p className="mt-1 text-sm text-slate-500">{filteredRecords.length} registro(s)</p>
            </div>
            <div className="relative w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} aria-hidden="true" />
              <label className="sr-only" htmlFor="emendas-search">Buscar emendas</label>
              <input
                id="emendas-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                placeholder="Buscar código, parlamentar ou objeto"
              />
            </div>
          </div>

          {filteredRecords.length ? (
            <>
            <ul className="space-y-3 md:hidden">
              {filteredRecords.map((record) => (
                <li key={record.code} className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button type="button" onClick={() => setSelectedRecord(record)} className="text-left font-semibold text-blue-700 underline-offset-4 hover:underline">
                        {record.code}
                      </button>
                      <p className="mt-1 text-xs text-slate-500">Exercício {record.year} · {record.date}</p>
                    </div>
                    <span className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                      record.status === "Concluída" ? "bg-emerald-50 text-emerald-800" :
                        record.status === "Em análise" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-700"
                    }`}>{record.status}</span>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    <div className="col-span-2"><dt className="text-xs font-medium text-slate-500">Parlamentar</dt><dd className="mt-0.5 font-medium text-slate-800">{record.author}</dd></div>
                    <div><dt className="text-xs font-medium text-slate-500">Esfera</dt><dd className="mt-0.5 text-slate-800">{record.sphere}</dd></div>
                    <div><dt className="text-xs font-medium text-slate-500">Valor total</dt><dd className="mt-0.5 font-semibold text-slate-800">{record.amount}</dd></div>
                    <div className="col-span-2"><dt className="text-xs font-medium text-slate-500">Órgão</dt><dd className="mt-0.5 text-slate-800">{record.agency}</dd></div>
                  </dl>
                  <div className="mt-4 border-t border-slate-100 pt-3 text-right">
                    <button type="button" onClick={() => setSelectedRecord(record)} className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm font-semibold text-blue-700 hover:bg-blue-50">
                      Detalhes <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-3 font-semibold">Código / exercício</th>
                    <th className="px-3 py-3 font-semibold">Parlamentar</th>
                    <th className="px-3 py-3 font-semibold">Esfera / órgão</th>
                    <th className="px-3 py-3 font-semibold">Situação</th>
                    <th className="px-3 py-3 text-right font-semibold">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.map((record) => (
                    <tr key={record.code} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/80">
                      <td className="px-3 py-4">
                        <span className="font-semibold text-blue-700">{record.code}</span>
                        <p className="mt-1 text-xs text-slate-500">Exercício {record.year} · Apresentada em {record.date}</p>
                        <p className="mt-1 text-xs font-semibold text-slate-700">{record.amount}</p>
                      </td>
                      <td className="px-3 py-4 text-slate-700">{record.author}</td>
                      <td className="px-3 py-4 text-slate-700">
                        {record.sphere}<span className="mt-1 block text-xs text-slate-500">{record.agency}</span>
                      </td>
                      <td className="px-3 py-4">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                          record.status === "Concluída" ? "bg-emerald-50 text-emerald-800" :
                            record.status === "Em análise" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-700"
                        }`}>{record.status}</span>
                      </td>
                      <td className="px-3 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedRecord(record)}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 font-semibold text-blue-700 transition-colors hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                          aria-label={`Abrir detalhes da emenda ${record.code}`}
                        >
                          Detalhes <ArrowRight size={15} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/60 px-5 py-12 text-center">
              <Search className="mx-auto mb-3 text-slate-400" size={26} aria-hidden="true" />
              <h3 className="font-semibold text-slate-800">Nenhuma emenda encontrada</h3>
              <p className="mt-1 text-sm text-slate-500">Ajuste os termos da busca para consultar os registros demonstrativos.</p>
            </div>
          )}
          <div className="mt-6 flex items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <FileText size={14} aria-hidden="true" /> Exemplo visual com registros demonstrativos
          </div>
        </section>
      </div>

      {(activeDialog || selectedRecord) && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-5"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setActiveDialog(null);
              setSelectedRecord(null);
            }
          }}
        >
          <section role="dialog" aria-modal="true" className="w-full rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:max-w-lg sm:rounded-xl sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Emendas impositivas</p>
                <h2 className="mt-1 text-xl font-bold text-slate-900">
                  {selectedRecord ? selectedRecord.code : activeDialog === "cadastros" ? "Cadastros" : "Nova emenda"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => { setActiveDialog(null); setSelectedRecord(null); }}
                aria-label="Fechar"
                className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            {selectedRecord ? (
              <div className="mt-5 space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg bg-slate-50 p-3"><span className="block text-xs text-slate-500">Exercício</span><span className="mt-1 block font-semibold">{selectedRecord.year}</span></div>
                  <div className="rounded-lg bg-slate-50 p-3"><span className="block text-xs text-slate-500">Apresentada em</span><span className="mt-1 block font-semibold">{selectedRecord.date}</span></div>
                </div>
                <p className="rounded-lg border border-slate-200 p-3"><span className="text-slate-500">Parlamentar: </span><span className="font-semibold">{selectedRecord.author}</span></p>
                <p className="rounded-lg border border-slate-200 p-3"><span className="text-slate-500">Esfera / órgão: </span><span className="font-semibold">{selectedRecord.sphere} · {selectedRecord.agency}</span></p>
                <p className="rounded-lg border border-slate-200 p-3"><span className="text-slate-500">Situação: </span><span className="font-semibold">{selectedRecord.status}</span><span className="ml-3 font-semibold text-blue-700">{selectedRecord.amount}</span></p>
                <p className="text-xs text-slate-500">Registro demonstrativo para referência visual.</p>
              </div>
            ) : (
              <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-600">
                {activeDialog === "cadastros"
                  ? "Área de cadastros de referência das emendas impositivas."
                  : "Formulário de cadastro de emendas. Os registros exibidos nesta tela são demonstrativos."}
              </div>
            )}
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => { setActiveDialog(null); setSelectedRecord(null); }}
                className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
              >
                <ArrowLeft size={15} aria-hidden="true" /> Fechar
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
