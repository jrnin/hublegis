import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "wouter";
import { ArrowLeft, Building2, CalendarDays, CircleHelp, Landmark, ShieldCheck } from "lucide-react";
import {
  emendasPublicApi,
  formatMinorUnits,
  type PublicEmendaDetail,
} from "@/pages/emendas/registrationApi";

function PublicFrame({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-[65vh] bg-[linear-gradient(145deg,#f1f6f1,#e5eee7_58%,#f5f3e9)] px-4 py-8 text-[#252d27] sm:px-6 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="relative mb-7 overflow-hidden rounded-2xl px-6 py-8 text-white shadow-lg sm:px-9 sm:py-10" style={{ background: 'var(--public-hero-gradient)' }}>
          <div className="relative z-10 max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-100">Transparência · Câmara Municipal de Urânia</p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Detalhes da emenda</h1>
            <p className="mt-3 leading-6 text-emerald-50">Informações públicas sobre indicação, destinação e execução dos recursos.</p>
          </div>
          <div aria-hidden="true" className="absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/10" />
        </header>
        {children}
      </div>
    </main>
  );
}

function Skeleton() {
  return <div aria-label="Carregando detalhes da emenda" role="status" className="space-y-4"><div className="h-28 animate-pulse rounded-xl bg-[#fffefa]" /><div className="h-64 animate-pulse rounded-xl bg-[#fffefa]" /><span className="sr-only">Carregando detalhes da emenda</span></div>;
}

function dateLabel(value: string | null) {
  if (!value) return "Não informada";
  const parsed = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? "Não informada" : new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" }).format(parsed);
}

function legalNatureLabel(value: PublicEmendaDetail["recipientLegalNature"], other: string | null) {
  if (value === "public_entity") return "Entidade pública";
  if (value === "private_nonprofit") return "Entidade privada sem fins lucrativos";
  if (value === "other") return other || "Outra natureza jurídica";
  return "Não informada";
}

function executionMethodLabel(value: PublicEmendaDetail["executionMethod"]) {
  if (value === "external_transfer") return "Transferência a destinatário externo pelo Município";
  if (value === "direct_execution") return "Execução direta";
  return "Não informada";
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-[#f4f8f3] p-4"><dt className="text-xs font-semibold uppercase tracking-wide text-[#68796b]">{label}</dt><dd className="mt-1 break-words text-sm font-semibold leading-6 text-[#294538]">{value || "Não informado"}</dd></div>;
}

export function EmendaPublicaDetalhePage() {
  const { id = "" } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<PublicEmendaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    emendasPublicApi.detail(id).then((data) => {
      if (active) setDetail(data);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Não foi possível localizar esta emenda.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [id, retry]);

  return (
    <PublicFrame>
      <Link href="/emendas-publicas" className="mb-5 inline-flex min-h-10 items-center gap-2 rounded-lg px-1 text-sm font-semibold text-[#0B663C] underline underline-offset-4 transition hover:text-[#084b30] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B663C]">
        <ArrowLeft aria-hidden="true" size={17} /> Voltar à consulta de emendas
      </Link>
      {loading ? <Skeleton /> : error || !detail ? (
        <section role="alert" className="rounded-xl border border-[#e4c7c0] bg-[#fff9f7] p-5">
          <h2 className="font-bold text-[#713d34]">Emenda não encontrada</h2>
          <p className="mt-1 text-sm text-[#745f5a]">{error || "Esta emenda não está disponível para consulta."}</p>
          <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-3 rounded-lg bg-[#0B663C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#084b30] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B663C]">Tentar novamente</button>
        </section>
      ) : (
        <>
          <section className="mb-5 rounded-xl border border-[#d7e3d9] bg-[#fffefa] p-5 shadow-sm sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#58745e]">Exercício {detail.exerciseYear}</p>
                <h2 className="mt-1 text-2xl font-bold text-[#17462f] sm:text-3xl">{detail.code}</h2>
                <p className="mt-2 inline-flex items-center gap-2 text-sm text-[#68796b]"><CalendarDays aria-hidden="true" size={16} /> Apresentada em {dateLabel(detail.presentationDate)}</p>
              </div>
              <div className="min-w-44 rounded-xl bg-[#eaf2e9] px-5 py-4">
                <p className="text-xs font-bold uppercase tracking-wide text-[#59705e]">Valor total</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-[#17462f]">{formatMinorUnits(detail.totalAmountMinorUnits)}</p>
              </div>
            </div>
          </section>

          <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
            <div className="space-y-5">
              <section className="rounded-xl border border-[#d8e3d9] bg-[#fffefa] p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex items-center gap-2 text-[#17462f]"><Landmark aria-hidden="true" size={19} /><h2 className="text-lg font-bold">Indicação e finalidade</h2></div>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <Fact label="Objeto" value={detail.object || "Não informado"} />
                  <Fact label="Esfera" value={detail.sphere || "Não informada"} />
                  <Fact label="Órgão processador" value={detail.processingOrganization || "Não informado"} />
                  <Fact label="Situação" value={detail.situation || "Não informada"} />
                </dl>
              </section>

              <section className="rounded-xl border border-[#d8e3d9] bg-[#fffefa] p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div><h2 className="text-lg font-bold text-[#17462f]">Parlamentares autores</h2><p className="mt-1 text-sm text-[#68796b]">Valores indicados por cada parlamentar.</p></div>
                  {detail.hasCoauthorship === true && <span className="rounded-full bg-[#eaf2e9] px-3 py-1 text-xs font-semibold text-[#31563c]">Coautoria</span>}
                </div>
                {detail.authors.length ? (
                  <ul className="divide-y divide-[#e5ece5]">
                    {detail.authors.map((person, index) => (
                      <li key={`${person.displayName}-${index}`} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div>
                          <p className="font-semibold text-[#294538]">{person.displayName}{person.isPrimary ? <span className="ml-2 rounded-full bg-[#eaf2e9] px-2 py-0.5 text-[11px] font-semibold text-[#31563c]">Autoria principal</span> : null}</p>
                        </div>
                        <p className="text-sm font-bold text-[#17462f]">{formatMinorUnits(person.indicatedAmountMinorUnits)}</p>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-[#68796b]">Autoria não informada.</p>}
              </section>

              <section className="rounded-xl border border-[#d8e3d9] bg-[#fffefa] p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex items-center gap-2 text-[#17462f]"><Building2 aria-hidden="true" size={19} /><h2 className="text-lg font-bold">Destinatário e execução</h2></div>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <Fact label="Destinatário" value={detail.recipientName || "Não informado"} />
                  <Fact label="Natureza jurídica" value={legalNatureLabel(detail.recipientLegalNature, detail.recipientLegalNatureOther)} />
                  <Fact label="CNPJ" value={detail.recipientCnpj || "Não informado"} />
                  <Fact label="Forma de execução" value={executionMethodLabel(detail.executionMethod)} />
                  <Fact label="Valor da transferência" value={formatMinorUnits(detail.transferAmountMinorUnits)} />
                </dl>
              </section>
            </div>

            <aside className="space-y-4">
              <section className="rounded-xl bg-[#eaf2e9] p-5 text-[#385444]">
                <div className="flex items-start gap-3"><ShieldCheck aria-hidden="true" className="mt-0.5 shrink-0 text-[#0B663C]" size={20} /><div><h2 className="font-bold text-[#244533]">Informação pública</h2><p className="mt-1 text-sm leading-6">Esta página reúne os dados públicos registrados para esta emenda.</p></div></div>
              </section>
              <section className="rounded-xl border border-[#d8e3d9] bg-[#fffefa] p-5">
                <div className="flex items-center gap-2 text-[#56715c]"><CircleHelp aria-hidden="true" size={17} /><h2 className="text-sm font-bold text-[#294538]">Como ler os valores</h2></div>
                <p className="mt-2 text-sm leading-6 text-[#68796b]">Os valores estão apresentados em reais. O valor indicado por autor e o valor total da emenda são informados conforme o registro público.</p>
              </section>
            </aside>
          </div>
        </>
      )}
    </PublicFrame>
  );
}

export default EmendaPublicaDetalhePage;
