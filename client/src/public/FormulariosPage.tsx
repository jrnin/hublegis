import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'wouter';
import { ArrowRight, ClipboardList, FileText, RefreshCw } from 'lucide-react';

type Formulario = {
  id: number;
  title: string;
  description: string | null;
};

async function getFormularios(): Promise<Formulario[]> {
  const response = await fetch('/api/public/formularios');
  if (!response.ok) throw new Error(`Não foi possível carregar os formulários (${response.status}).`);
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error('A resposta recebida não está no formato esperado.');
  const valid = data.every((item): item is Formulario =>
    item && typeof item.id === 'number' && typeof item.title === 'string' &&
    (typeof item.description === 'string' || item.description === null)
  );
  if (!valid) throw new Error('A lista de formulários recebida está inválida.');
  return data as Formulario[];
}

export default function FormulariosPage() {
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['/api/public/formularios'],
    queryFn: getFormularios,
  });

  return (
    <main className="min-h-[60vh] bg-slate-50/80 px-4 py-12 sm:py-16">
      <div className="mx-auto max-w-5xl">
        <header className="mb-9 rounded-2xl px-6 py-9 text-center text-white shadow-sm sm:px-10" style={{ background: 'var(--public-hero-gradient)' }}>
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-white">
            <ClipboardList size={23} strokeWidth={1.8} aria-hidden="true" />
          </div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-white/80">Participação cidadã</p>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Formulários</h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-white/90 sm:text-base">
            Participe das consultas e envie suas informações diretamente para a Câmara Municipal.
          </p>
        </header>

        {isPending ? (
          <div className="grid gap-4 md:grid-cols-2" aria-label="Carregando formulários">
            {[0, 1].map((item) => (
              <div key={item} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-5 h-5 w-2/3 animate-pulse rounded bg-slate-200" />
                <div className="mb-2 h-3 w-full animate-pulse rounded bg-slate-100" />
                <div className="h-3 w-4/5 animate-pulse rounded bg-slate-100" />
                <div className="mt-6 h-9 w-36 animate-pulse rounded-lg bg-slate-200" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <section className="rounded-xl border border-rose-200 bg-white px-6 py-10 text-center shadow-sm" role="alert">
            <p className="font-semibold text-slate-900">Não foi possível carregar os formulários.</p>
            <p className="mt-2 text-sm text-slate-600">{error instanceof Error ? error.message : 'Tente novamente em instantes.'}</p>
            <button
              type="button"
              onClick={() => void refetch()}
              disabled={isFetching}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#0B663C] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#169E58] disabled:opacity-60"
            >
              <RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} />
              Tentar novamente
            </button>
          </section>
        ) : !data?.length ? (
          <section className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
            <FileText className="mx-auto text-slate-400" size={28} strokeWidth={1.7} aria-hidden="true" />
            <h2 className="mt-4 text-lg font-semibold text-slate-900">Nenhuma consulta disponível no momento</h2>
            <p className="mt-2 text-sm text-slate-600">As consultas públicas abertas pela Câmara aparecerão nesta página.</p>
          </section>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {data.map((formulario) => (
              <article key={formulario.id} className="group flex min-h-[186px] flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-green-300 hover:shadow-md sm:p-6">
                <div className="flex items-start gap-3">
                  <FileText className="mt-0.5 shrink-0 text-[#0B663C]" size={19} strokeWidth={1.8} aria-hidden="true" />
                  <h2 className="text-lg font-semibold leading-snug text-slate-900">{formulario.title}</h2>
                </div>
                <p className="mt-4 flex-1 text-sm leading-6 text-slate-600">
                  {formulario.description?.trim() || 'Acesse este formulário e compartilhe sua contribuição com a Câmara Municipal.'}
                </p>
                <div className="mt-5">
                  <Link
                    href={`/public/formularios/${formulario.id}`}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0B663C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#169E58] focus:outline-none focus:ring-2 focus:ring-[#169E58] focus:ring-offset-2"
                  >
                    Acessar formulário
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
        <p className="mt-8 text-center text-xs leading-5 text-slate-500">
          A participação é pública e não exige criação de conta.
        </p>
      </div>
    </main>
  );
}