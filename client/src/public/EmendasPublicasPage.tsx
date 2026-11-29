import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { ArrowRight, Filter, Landmark, Search, ShieldCheck, SlidersHorizontal, X } from "lucide-react";
import {
  emendasPublicApi,
  formatMinorUnits,
  type PublicEmendaSummary,
  type PublicEmendasFilters,
} from "@/pages/emendas/registrationApi";

const shell = "min-h-[65vh] bg-[linear-gradient(145deg,#f1f6f1,#e5eee7_58%,#f5f3e9)] px-4 py-8 text-[#252d27] sm:px-6 sm:py-12";

function PublicFrame({ children }: { children: ReactNode }) {
  return (
    <main className={shell}>
      <div className="mx-auto max-w-7xl">
        <header className="relative mb-7 overflow-hidden rounded-2xl px-6 py-8 text-white shadow-lg sm:px-9 sm:py-10" style={{ background: 'var(--public-hero-gradient)' }}>
          <div className="relative z-10 max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-100">Transparência · Câmara Municipal de Urânia</p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Emendas parlamentares</h1>
            <p className="mt-3 leading-6 text-emerald-50">Consulte as emendas registradas, quem indicou os recursos e quem será beneficiado.</p>
          </div>
          <div aria-hidden="true" className="absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/10" />
          <div aria-hidden="true" className="absolute -right-5 -top-12 h-48 w-48 rounded-full border border-white/10" />
        </header>
        {children}
      </div>
    </main>
  );
}

function LoadingList() {
  return (
    <div aria-label="Carregando emendas" className="space-y-3" role="status">
      {[0, 1, 2].map((item) => <div key={item} className="h-36 animate-pulse rounded-xl border border-[#d7e3d9] bg-[#fffefa]" />)}
      <span className="sr-only">Carregando emendas públicas</span>
    </div>
  );
}

export function EmendasPublicasPage() {
  const [filters, setFilters] = useState<PublicEmendasFilters | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [year, setYear] = useState("");
  const [author, setAuthor] = useState("");
  const [items, setItems] = useState<PublicEmendaSummary[]>([]);
  const [loadingFilters, setLoadingFilters] = useState(true);
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState("");
  const [filtersError, setFiltersError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setLoadingFilters(true);
    setFiltersError("");
    emendasPublicApi.filters().then((data) => {
      if (active) {
        setFilters(data);
        setYear((current) => current || (data.exercises[0] ? String(data.exercises[0]) : ""));
      }
    }).catch((reason: unknown) => {
      if (active) setFiltersError(reason instanceof Error ? reason.message : "Não foi possível carregar os filtros.");
    }).finally(() => {
      if (active) setLoadingFilters(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadList = useCallback(() => {
    let active = true;
    setLoadingList(true);
    setError("");
    emendasPublicApi.list({
      ...(year ? { exerciseYear: Number(year) } : {}),
      ...(author ? { author } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
    }).then((data) => {
      if (active) setItems(data);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Não foi possível carregar a consulta.");
    }).finally(() => {
      if (active) setLoadingList(false);
    });
    return () => { active = false; };
  }, [year, author, debouncedSearch]);

  useEffect(() => loadList(), [loadList, refresh]);
  const clearFilters = () => {
    setSearch("");
    setYear("");
    setAuthor("");
  };

  return (
    <PublicFrame>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="rounded-xl border border-[#d8e3d9] bg-[#fffefa] p-4 shadow-sm lg:sticky lg:top-6" aria-label="Filtros de emendas">
          <div className="mb-4 flex items-center gap-2 text-[#17462f]">
            <Filter aria-hidden="true" size={17} />
            <h2 className="font-bold">Filtros</h2>
          </div>
          <div className="space-y-4">
            <div>
              <label htmlFor="emenda-search" className="mb-2 block text-sm font-medium text-[#35483a]">Pesquisar emendas</label>
              <div className="relative">
                <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-[#809087]" size={16} />
                <input id="emenda-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Código, objeto ou nome" className="min-h-10 w-full rounded-lg border border-[#cad8cb] bg-white py-2 pl-9 pr-3 text-sm text-[#24392b] outline-none transition placeholder:text-[#87948b] focus:border-[#169E58] focus:ring-2 focus:ring-[#169E58]/20" />
              </div>
            </div>
            <div>
              <label htmlFor="emenda-exercicio" className="mb-1.5 block text-sm font-medium text-[#35483a]">Exercício</label>
              <select id="emenda-exercicio" value={year} disabled={loadingFilters || !filters?.exercises.length} onChange={(event) => setYear(event.target.value)} className="min-h-10 w-full rounded-lg border border-[#cad8cb] bg-white px-3 text-sm text-[#24392b] outline-none transition focus:border-[#169E58] focus:ring-2 focus:ring-[#169E58]/20 disabled:bg-[#f1f4f0]">
                <option value="">Todos os exercícios</option>
                {(filters?.exercises ?? []).map((exercise) => <option key={exercise} value={exercise}>{exercise}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="emenda-parlamentar" className="mb-1.5 block text-sm font-medium text-[#35483a]">Parlamentar que indicou</label>
              <select id="emenda-parlamentar" value={author} disabled={loadingFilters || !filters?.authors.length} onChange={(event) => setAuthor(event.target.value)} className="min-h-10 w-full rounded-lg border border-[#cad8cb] bg-white px-3 text-sm text-[#24392b] outline-none transition focus:border-[#169E58] focus:ring-2 focus:ring-[#169E58]/20 disabled:bg-[#f1f4f0]">
                <option value="">Todos os parlamentares</option>
                {(filters?.authors ?? []).map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
            {(search || year || author) && (
              <button type="button" onClick={clearFilters} className="inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#cad8cb] px-3 text-sm font-semibold text-[#31563c] transition hover:bg-[#f1f6f1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B663C]">
                <X aria-hidden="true" size={15} /> Limpar filtros
              </button>
            )}
          </div>
          {filtersError && <p role="status" className="mt-3 text-sm text-[#8a3e31]">{filtersError} A consulta permanece disponível sem filtros.</p>}
        </aside>

        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#163f2d]">Emendas registradas</h2>
              {!loadingList && !error && <p className="mt-1 text-sm text-[#647268]">{items.length} {items.length === 1 ? "registro encontrado" : "registros encontrados"}</p>}
            </div>
            <span className="inline-flex items-center gap-2 rounded-full bg-[#e5efe5] px-3 py-1.5 text-xs font-semibold text-[#31563c]"><ShieldCheck aria-hidden="true" size={15} /> Consulta pública</span>
          </div>

          {loadingList ? <LoadingList /> : error ? (
            <section role="alert" className="rounded-xl border border-[#e4c7c0] bg-[#fff9f7] p-5">
              <h3 className="font-bold text-[#713d34]">Não foi possível carregar as emendas</h3>
              <p className="mt-1 text-sm text-[#745f5a]">{error}</p>
              <button type="button" onClick={() => setRefresh((value) => value + 1)} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#0B663C] px-4 text-sm font-semibold text-white transition hover:bg-[#084b30] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B663C]">
                <Search aria-hidden="true" size={16} /> Tentar novamente
              </button>
            </section>
          ) : items.length === 0 ? (
            <section className="rounded-xl border border-dashed border-[#bdcebf] bg-[#f8faf6] px-5 py-12 text-center">
              <Landmark aria-hidden="true" className="mx-auto text-[#6d8b72]" size={30} />
              <h3 className="mt-3 font-bold text-[#294538]">Nenhuma emenda encontrada</h3>
              <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-[#647268]">Não há registros para a pesquisa e os filtros selecionados. Altere os critérios para ampliar a consulta.</p>
              <button type="button" onClick={clearFilters} className="mt-4 text-sm font-bold text-[#0B663C] underline underline-offset-4">Limpar filtros</button>
            </section>
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <article key={item.id} className="rounded-xl border border-[#d7e3d9] bg-[#fffefa] p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold uppercase tracking-wide text-[#58745e]">Emenda · Exercício {item.exerciseYear}</p>
                      <h3 className="mt-1 text-xl font-bold text-[#17462f]">{item.code}</h3>
                      <p className="mt-2 line-clamp-2 text-sm leading-6 text-[#59665b]">{item.object}</p>
                      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#59665b]">
                        <span><span className="font-semibold text-[#34483a]">Indicada por: </span>{item.authors.length ? item.authors.map((person) => person.displayName).join(", ") : "Não informado"}</span>
                        {item.recipientName && <span><span className="font-semibold text-[#34483a]">Beneficiário: </span>{item.recipientName}</span>}
                        <span><span className="font-semibold text-[#34483a]">Valor total: </span>{formatMinorUnits(item.totalAmountMinorUnits)}</span>
                      </div>
                    </div>
                    <Link href={`/emendas-publicas/${encodeURIComponent(item.id)}`} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg bg-[#0B663C] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#084b30] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B663C]">
                      Ver detalhes <ArrowRight aria-hidden="true" size={16} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
          <aside className="mt-7 flex items-start gap-3 rounded-xl bg-[#eaf2e9] p-4 text-sm leading-6 text-[#385444]">
            <ShieldCheck aria-hidden="true" className="mt-0.5 shrink-0 text-[#0B663C]" size={19} />
            <p>As informações apresentadas correspondem aos dados públicos registrados pela Câmara Municipal de Urânia.</p>
          </aside>
        </div>
      </div>
    </PublicFrame>
  );
}

export default EmendasPublicasPage;
