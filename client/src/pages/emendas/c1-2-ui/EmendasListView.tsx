import { CheckCircle2, ChevronLeft, ChevronRight, CircleDollarSign, ClipboardList, FileClock, FilePlus2, Landmark, Search } from "lucide-react";
import { Link } from "wouter";
import type { DraftListQuery, DraftListResult, DraftReferences, DraftSummary } from "./types";
import { PageFrame, PageHeader } from "./shared";
import { authorDisplayNames, configuredStatusLabel, formatMoneyExact, formatTotals, formatUpdatedAt } from "./viewModel";

const pageSize = 10;

export type EmendasListViewProps = {
  result: DraftListResult;
  references: DraftReferences;
  summary: DraftSummary | null;
  query: DraftListQuery;
  onFilterChange: (patch: Partial<DraftListQuery>) => void;
  onPageChange: (page: number) => void;
};

export function EmendasListView({
  result,
  references,
  summary,
  query,
  onFilterChange,
  onPageChange,
}: EmendasListViewProps) {
  const pageCount = Math.max(1, Math.ceil(result.total / pageSize));
  const metrics = [
    { label: "Total de emendas", value: summary?.totalCount == null ? "—" : summary.totalCount.toLocaleString("pt-BR"), icon: FileClock },
    { label: "Valor total proposto", value: formatTotals(summary?.totalProposedByCurrency), icon: CircleDollarSign },
    { label: "Rascunhos", value: summary?.draftCount == null ? "—" : summary.draftCount.toLocaleString("pt-BR"), icon: ClipboardList },
    { label: "Em tramitação", value: summary?.inProgressCount == null ? "—" : summary.inProgressCount.toLocaleString("pt-BR"), icon: Landmark },
    { label: "Concluídas", value: summary?.completedCount == null ? "—" : summary.completedCount.toLocaleString("pt-BR"), icon: CheckCircle2 },
  ];

  return (
    <PageFrame>
      <PageHeader title="Emendas impositivas" description="Consulta e acompanhamento de propostas dentro do escopo institucional autorizado.">
        <span className="rounded-md border border-[#d7e1d8] bg-[#edf3ed] px-3 py-2 text-xs font-semibold text-[#315c49]">
          {references.organization.name} · {references.municipality.name}
          {query.exerciseYear ? ` · Exercício ${query.exerciseYear}` : ""}
        </span>
        <Link href="/emendas/new" className="inline-flex items-center justify-center gap-2 rounded-md bg-[#24563f] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#194632] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
          <FilePlus2 size={16} aria-hidden="true" /> Nova emenda
        </Link>
      </PageHeader>

      <section className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="Indicadores da listagem">
        {metrics.map(({ label, value, icon: Icon }) => (
          <div key={label} className="min-w-0 rounded-lg border border-[#dbe4dc] bg-[#f9fbf8] px-4 py-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium tracking-wide text-[#63766a]">{label}</span>
              <Icon aria-hidden="true" size={16} className="text-[#879b8d]" />
            </div>
            <p className="mt-2 break-words font-mono text-xl font-semibold tabular-nums text-[#244a37]">{value}</p>
          </div>
        ))}
      </section>

      <section className="overflow-hidden rounded-lg border border-[#d8e2da] bg-[#fbfcfa]" aria-label="Listagem de emendas">
        <div className="grid gap-3 border-b border-[#e0e7e1] p-4 md:grid-cols-[minmax(16rem,1fr)_12rem_13rem]">
          <label className="relative block">
            <span className="sr-only">Buscar emendas</span>
            <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-[#74877b]" />
            <input
              value={query.q}
              onChange={(event) => onFilterChange({ q: event.target.value })}
              placeholder="Buscar número, autoria, objeto ou destinação"
              className="w-full rounded-md border border-[#cbd8cf] bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#47745d] focus:ring-2 focus:ring-[#47745d]/20"
            />
          </label>
          <label>
            <span className="sr-only">Filtrar por exercício</span>
            <select value={query.exerciseYear ?? ""} onChange={(event) => onFilterChange({ exerciseYear: event.target.value ? Number(event.target.value) : undefined })} className="w-full rounded-md border border-[#cbd8cf] bg-white px-3 py-2.5 text-sm text-[#29483b]">
              <option value="">Todos os exercícios</option>
              {references.exercises.map((exercise) => <option key={exercise.year} value={exercise.year}>{exercise.label ?? exercise.year}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">Filtrar por situação homologada</span>
            <select value={query.status ?? ""} onChange={(event) => onFilterChange({ status: event.target.value === "elaboration" ? "elaboration" : undefined })} className="w-full rounded-md border border-[#cbd8cf] bg-white px-3 py-2.5 text-sm text-[#29483b]">
              <option value="">Todas as situações</option>
              {references.statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
            </select>
          </label>
        </div>

        {result.items.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead>
                <tr className="bg-[#f1f5f1] text-[11px] uppercase tracking-[0.12em] text-[#63766a]">
                  <th scope="col" className="px-4 py-3 font-semibold">Emenda</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Autoria</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Objeto e destinação</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Valor proposto</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Situação</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Atualizada</th>
                  <th scope="col" className="px-4 py-3 font-semibold"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6ece7]">
                {result.items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#f5f8f5]">
                    <td className="px-4 py-4">
                      <Link href={`/emendas/${encodeURIComponent(item.id)}`} className="font-semibold text-[#24563f] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2">{item.number}</Link>
                      <p className="mt-1 text-xs text-[#718077]">Exercício {item.exerciseYear} · v{item.version}</p>
                    </td>
                    <td className="max-w-[14rem] px-4 py-4 text-sm text-[#3f594b]">{authorDisplayNames(item.authorIds, references)}</td>
                    <td className="max-w-[18rem] px-4 py-4 text-sm text-[#3f594b]">
                      <span className="line-clamp-2">{item.destinationObject}</span>
                      <span className="mt-1 block text-xs text-[#718077]">{item.recipient.displayName} · {item.applicationArea}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 font-mono text-sm tabular-nums text-[#254b38]">{formatMoneyExact(item.proposedAmount)}</td>
                    <td className="px-4 py-4"><span className="inline-flex rounded-full border border-[#d7e1d8] bg-[#edf3ed] px-2.5 py-1 text-xs font-semibold text-[#3a5d47]">{configuredStatusLabel(item.status, references)}</span></td>
                    <td className="whitespace-nowrap px-4 py-4 text-xs text-[#718077]">{formatUpdatedAt(item.updatedAt)}</td>
                    <td className="px-4 py-4"><Link href={`/emendas/${encodeURIComponent(item.id)}`} className="rounded px-2 py-1 text-sm font-semibold text-[#24563f] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2">Detalhes</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-[#edf3ed] text-[#557264]"><FileClock size={20} aria-hidden="true" /></div>
            <h2 className="text-sm font-semibold text-[#29483b]">Nenhuma emenda encontrada</h2>
            <p className="mt-1 text-sm text-[#728178]">Ajuste os filtros ou a busca para consultar outro recorte do escopo.</p>
          </div>
        )}

        <footer className="flex flex-col items-center justify-between gap-3 border-t border-[#e0e7e1] px-4 py-3 sm:flex-row">
          <p className="text-xs text-[#718077]">{result.items.length} de {result.total} registros</p>
          <div className="flex items-center gap-2">
            <button type="button" disabled={query.page <= 1} onClick={() => onPageChange(query.page - 1)} className="inline-flex items-center gap-1 rounded border border-[#cbd8cf] px-3 py-1.5 text-sm text-[#315c49] disabled:cursor-not-allowed disabled:opacity-45"><ChevronLeft size={16} aria-hidden="true" /> Anterior</button>
            <span aria-live="polite" className="min-w-20 text-center font-mono text-xs text-[#63766a]">{query.page} / {pageCount}</span>
            <button type="button" disabled={query.page >= pageCount} onClick={() => onPageChange(query.page + 1)} className="inline-flex items-center gap-1 rounded border border-[#cbd8cf] px-3 py-1.5 text-sm text-[#315c49] disabled:cursor-not-allowed disabled:opacity-45">Próxima <ChevronRight size={16} aria-hidden="true" /></button>
          </div>
        </footer>
      </section>
    </PageFrame>
  );
}
