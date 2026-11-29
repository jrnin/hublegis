import { ArrowRight, FileText, Plus, Search, Settings2 } from "lucide-react";
import "./_group.css";

const records = [
  { code: "EM-2026-014", year: "2026", date: "14/02/2026", author: "Ana Paula Ribeiro", sphere: "Estadual", agency: "Secretaria de Saúde", status: "Em análise", amount: "R$ 120.000,00" },
  { code: "EM-2026-013", year: "2026", date: "03/02/2026", author: "Marcos Vinícius Costa", sphere: "Federal", agency: "Ministério das Cidades", status: "Cadastrada", amount: "R$ 85.000,00" },
  { code: "EM-2025-026", year: "2025", date: "18/11/2025", author: "Luciana Martins", sphere: "Estadual", agency: "Secretaria de Educação", status: "Concluída", amount: "R$ 60.000,00" },
];

export function CurrentEmendas() {
  return (
    <main className="emendas-theme min-h-screen bg-background px-4 pb-8 pt-6 text-foreground font-sans sm:px-7">
      <div className="mx-auto w-full max-w-7xl">
        <header className="mb-7 border-b border-border pb-5">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Emendas impositivas</h1>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
                Cadastre e acompanhe emendas legislativas e seus dados principais.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="inline-flex items-center gap-2 rounded-md border border-input bg-background px-3.5 py-2.5 text-sm font-semibold text-primary"><Settings2 size={16} /> Cadastros</button>
              <button className="inline-flex items-center gap-2 rounded-md bg-primary px-3.5 py-2.5 text-sm font-semibold text-primary-foreground"><Plus size={16} /> Nova emenda</button>
            </div>
          </div>
        </header>
        <section className="rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-6">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Emendas cadastradas</h2>
              <p className="mt-1 text-sm text-muted-foreground">3 registro(s)</p>
            </div>
            <div className="relative w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
              <input className="w-full rounded-md border border-input bg-background py-2.5 pl-9 pr-3 text-sm" placeholder="Buscar código, parlamentar ou objeto" />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-3 font-semibold">Código / exercício</th>
                  <th className="px-3 py-3 font-semibold">Parlamentar</th>
                  <th className="px-3 py-3 font-semibold">Esfera / órgão</th>
                  <th className="px-3 py-3 font-semibold">Situação</th>
                  <th className="px-3 py-3 font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.code} className="border-b border-border last:border-0">
                    <td className="px-3 py-4">
                      <span className="font-semibold text-primary">{record.code}</span>
                      <p className="mt-1 text-xs text-muted-foreground">Exercício {record.year} · Apresentada em {record.date}</p>
                      <p className="mt-1 text-xs font-semibold">{record.amount}</p>
                    </td>
                    <td className="px-3 py-4">{record.author}</td>
                    <td className="px-3 py-4">{record.sphere}<span className="mt-1 block text-xs text-muted-foreground">{record.agency}</span></td>
                    <td className="px-3 py-4"><span className="inline-flex rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">{record.status}</span></td>
                    <td className="px-3 py-4 text-right"><span className="inline-flex items-center gap-1 font-semibold text-primary">Detalhes <ArrowRight size={15} /></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
            <FileText size={14} /> Exemplo visual com registros demonstrativos
          </div>
        </section>
      </div>
    </main>
  );
}
