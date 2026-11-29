import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowRight, FileText, Plus, Search, Settings2 } from "lucide-react";
import { ErrorNotice, LoadingRows, PageFrame, PageHeader, inputClass } from "../c1-2-ui/shared";
import { emendasRegistrationApi, formatMinorUnits, type RegistrationRecord } from "../registrationApi";

export default function EmendasListPage() {
  const [search, setSearch] = useState("");
  const [records, setRecords] = useState<RegistrationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const timer = window.setTimeout(() => {
      void emendasRegistrationApi.list(search)
        .then((result) => { if (active) setRecords(result); })
        .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Falha ao carregar as emendas."); })
        .finally(() => { if (active) setLoading(false); });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search]);

  return <PageFrame>
    <PageHeader
      eyebrow=""
      title="Emendas impositivas"
      description="Cadastre e acompanhe emendas legislativas e seus dados principais."
    >
      <div className="flex flex-wrap gap-2">
        <Link href="/emendas/configuracoes" className="inline-flex items-center gap-2 rounded-md border border-input bg-background px-3.5 py-2.5 text-sm font-semibold text-primary hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Settings2 size={16} aria-hidden="true" /> Cadastros
        </Link>
        <Link href="/emendas/new" className="inline-flex items-center gap-2 rounded-md bg-primary px-3.5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Plus size={16} aria-hidden="true" /> Nova emenda
        </Link>
      </div>
    </PageHeader>

    {error && <div className="mb-5"><ErrorNotice message={error} /></div>}

    <section className="rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-6">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Emendas cadastradas</h2>
          <p className="mt-1 text-sm text-muted-foreground">{loading ? "Carregando…" : `${records.length} registro(s)`}</p>
        </div>
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} aria-hidden="true" />
          <label className="sr-only" htmlFor="emendas-search">Buscar emendas</label>
          <input id="emendas-search" className={`${inputClass} pl-9`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar código, parlamentar ou objeto" />
        </div>
      </div>

      {loading ? null : records.length === 0 ? null : (
        <ul className="space-y-3 md:hidden">
          {records.map((record) => (
            <li key={record.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/emendas/${record.id}`} className="font-semibold text-blue-700 underline-offset-4 hover:underline">
                    {record.code}
                  </Link>
                  <p className="mt-1 text-xs text-slate-500">
                    Exercício {record.exerciseYear} · {record.presentationDate ? record.presentationDate.split("-").reverse().join("/") : "Data não informada"}
                  </p>
                </div>
                <span className="inline-flex shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                  {record.situation}
                </span>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div className="col-span-2">
                  <dt className="text-xs font-medium text-slate-500">Parlamentar</dt>
                  <dd className="mt-0.5 font-medium text-slate-800">
                    {(record.authors ?? []).length > 0
                      ? record.authors.map((author) => author.displayName).join(", ")
                      : record.authorName ?? "Parlamentar não identificado"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">Esfera</dt>
                  <dd className="mt-0.5 text-slate-800">{record.sphere}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">Valor total</dt>
                  <dd className="mt-0.5 font-semibold text-slate-800">{formatMinorUnits(record.totalAmountMinorUnits)}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs font-medium text-slate-500">Órgão</dt>
                  <dd className="mt-0.5 text-slate-800">{record.processingOrganization}</dd>
                </div>
              </dl>
              <div className="mt-4 border-t border-slate-100 pt-3 text-right">
                <Link href={`/emendas/${record.id}`} className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm font-semibold text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700">
                  Detalhes <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      {loading ? <LoadingRows /> : records.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-5 py-12 text-center">
          <FileText className="mx-auto mb-3 text-muted-foreground" size={28} aria-hidden="true" />
          <h3 className="font-semibold">Nenhuma emenda encontrada</h3>
          <p className="mt-1 text-sm text-muted-foreground">Cadastre a primeira emenda ou ajuste a busca.</p>
        </div>
      ) : (
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-3 font-semibold">Código / exercício</th>
                <th className="px-3 py-3 font-semibold">Parlamentar</th>
                <th className="px-3 py-3 font-semibold">Esfera / órgão</th>
                <th className="px-3 py-3 font-semibold">Situação</th>
                <th className="px-3 py-3 font-semibold"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id} className="border-b border-border last:border-0 hover:bg-muted/50">
                  <td className="px-3 py-4">
                    <Link href={`/emendas/${record.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">{record.code}</Link>
                    <p className="mt-1 text-xs text-muted-foreground">Exercício {record.exerciseYear}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Apresentada em {record.presentationDate ? record.presentationDate.split("-").reverse().join("/") : "—"}</p>
                    <p className="mt-1 text-xs font-semibold">{formatMinorUnits(record.totalAmountMinorUnits)}</p>
                  </td>
                  <td className="px-3 py-4">
                    {(record.authors ?? []).length > 0
                      ? record.authors.map((author) => author.displayName).join(", ")
                      : record.authorName ?? "Parlamentar não identificado"}
                  </td>
                  <td className="px-3 py-4">
                    <span className="block">{record.sphere}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{record.processingOrganization}</span>
                  </td>
                  <td className="px-3 py-4"><span className="inline-flex rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">{record.situation}</span></td>
                  <td className="px-3 py-4 text-right">
                    <Link href={`/emendas/${record.id}`} aria-label={`Abrir emenda ${record.code}`} className="inline-flex items-center gap-1 rounded px-2 py-1 font-semibold text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      Detalhes <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  </PageFrame>;
}
