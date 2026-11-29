import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'wouter';
import { Model } from 'survey-core';
import 'survey-core/i18n/portuguese-br';
import { Survey } from 'survey-react-ui';
import 'survey-core/survey-core.min.css';
import { AlertCircle, ArrowLeft, CheckCircle2, ClipboardList, RefreshCw } from 'lucide-react';

type FormularioDetalhe = {
  id: number;
  title: string;
  description: string | null;
  surveyJson: object;
};

async function getFormulario(id: string): Promise<FormularioDetalhe> {
  const response = await fetch(`/api/public/formularios/${encodeURIComponent(id)}`);
  if (!response.ok) throw new Error(response.status === 404
    ? 'Este formulário não está disponível ou não existe.'
    : `Não foi possível carregar o formulário (${response.status}).`);
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object') throw new Error('A definição do formulário está inválida.');
  const value = data as Partial<FormularioDetalhe>;
  if (typeof value.id !== 'number' || typeof value.title !== 'string' ||
      !(typeof value.description === 'string' || value.description === null) ||
      !value.surveyJson || typeof value.surveyJson !== 'object' || Array.isArray(value.surveyJson)) {
    throw new Error('A definição do formulário está incompleta ou inválida.');
  }
  return value as FormularioDetalhe;
}

export default function FormularioPublicoPage() {
  const params = useParams<{ id: string }>();
  const id = params.id ?? '';
  const { data: formulario, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['/api/public/formularios', id],
    queryFn: () => getFormulario(id),
    enabled: Boolean(id),
    refetchOnWindowFocus: false,
  });
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const submittingRef = useRef(false);
  const modelResult = useMemo(() => {
    if (!formulario) return null;
    try {
      const definition = formulario.surveyJson as Record<string, unknown>;
      const hasQuestions = (Array.isArray(definition.pages) && definition.pages.some((page) =>
        page && typeof page === 'object' && Array.isArray((page as Record<string, unknown>).elements) &&
        ((page as Record<string, unknown>).elements as unknown[]).length > 0
      )) || (Array.isArray(definition.elements) && definition.elements.length > 0);
      if (!hasQuestions) throw new Error('Empty SurveyJS definition');
      const model = new Model(formulario.surveyJson as any);
      model.locale = 'pt-br';
      model.showQuestionNumbers = 'off';
      model.showProgressBar = 'bottom';
      model.progressBarType = 'questions';
      return { model, error: '' };
    } catch {
      return { model: null, error: 'A definição deste formulário não pôde ser interpretada. Entre em contato com a Câmara Municipal.' };
    }
  }, [formulario]);

  const submission = useMutation({
    mutationFn: async (respostas: Record<string, unknown>) => {
      const response = await fetch(`/api/public/formularios/${encodeURIComponent(id)}/respostas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ respostas }),
      });
      let body: { message?: string; success?: boolean } | null = null;
      try { body = await response.json(); } catch { /* A resposta pode não conter JSON em falhas do servidor. */ }
      if (!response.ok || body?.success !== true) {
        throw new Error(body?.message || (response.status === 400
          ? 'Confira as respostas obrigatórias e tente novamente.'
          : 'Não foi possível enviar suas respostas. Tente novamente.'));
      }
      return body;
    },
    onSuccess: () => {
      submittingRef.current = false;
      setSubmitError('');
      setSubmitted(true);
    },
    onError: (cause) => {
      submittingRef.current = false;
      if (modelResult?.model) modelResult.model.readOnly = false;
      setSubmitError(cause instanceof Error ? cause.message : 'Falha no envio. Tente novamente.');
    },
  });

  useEffect(() => {
    const model = modelResult?.model;
    if (!model) return;
    const complete = (sender: Model, options: { allowComplete: boolean }) => {
      options.allowComplete = false;
      if (submittingRef.current || submitted) return;
      submittingRef.current = true;
      setSubmitError('');
      sender.readOnly = true;
      submission.mutate(sender.data as Record<string, unknown>);
    };
    model.onCompleting.add(complete);
    return () => model.onCompleting.remove(complete);
  }, [modelResult, submitted, submission.mutate]);

  const retrySubmission = () => {
    if (!modelResult?.model || submittingRef.current) return;
    if (!modelResult.model.validate(true, true)) return;
    submittingRef.current = true;
    setSubmitError('');
    modelResult.model.readOnly = true;
    submission.mutate(modelResult.model.data as Record<string, unknown>);
  };

  return (
    <main className="min-h-[60vh] bg-slate-50/80 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-4xl">
        <Link href="/public/formularios" className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-[#0B663C] transition hover:text-[#169E58]">
          <ArrowLeft size={16} aria-hidden="true" /> Voltar aos formulários
        </Link>
        {isPending ? (
          <div className="animate-pulse rounded-xl border border-slate-200 bg-white p-6 shadow-sm" aria-label="Carregando formulário">
            <div className="h-7 w-2/3 rounded bg-slate-200" />
            <div className="mt-4 h-4 w-full rounded bg-slate-100" />
            <div className="mt-8 h-20 rounded bg-slate-100" />
            <div className="mt-4 h-20 rounded bg-slate-100" />
          </div>
        ) : isError ? (
          <section className="rounded-xl border border-rose-200 bg-white p-8 text-center shadow-sm" role="alert">
            <AlertCircle className="mx-auto text-rose-600" size={30} aria-hidden="true" />
            <h1 className="mt-4 text-xl font-bold text-slate-900">Formulário indisponível</h1>
            <p className="mt-2 text-sm text-slate-600">{error instanceof Error ? error.message : 'Ocorreu um erro ao carregar este formulário.'}</p>
            <button type="button" onClick={() => void refetch()} disabled={isFetching} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#0B663C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#169E58] disabled:opacity-60">
              <RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} /> Tentar novamente
            </button>
          </section>
        ) : formulario && submitted ? (
          <section className="rounded-xl border border-emerald-200 bg-white px-6 py-12 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
              <CheckCircle2 size={30} aria-hidden="true" />
            </div>
            <h1 className="mt-5 text-2xl font-bold text-slate-900">Resposta enviada</h1>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600">Obrigado por participar. Sua contribuição foi recebida pela Câmara Municipal de Urânia.</p>
            <Link href="/public/formularios" className="mt-6 inline-flex rounded-lg bg-[#0B663C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#169E58]">Ver outros formulários</Link>
          </section>
        ) : formulario ? (
          <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <header className="px-5 py-6 text-white sm:px-8" style={{ background: 'var(--public-hero-gradient)' }}>
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-white/80">
                <ClipboardList size={16} aria-hidden="true" /> Consulta pública
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{formulario.title}</h1>
              {formulario.description && <p className="mt-3 max-w-3xl text-sm leading-6 text-white/90">{formulario.description}</p>}
            </header>
            {modelResult?.error ? (
              <div role="alert" className="m-5 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 sm:m-8">{modelResult.error}</div>
            ) : modelResult?.model ? (
              <div className="p-4 sm:p-8">
                {submitError && (
                  <div role="alert" className="mb-5 flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                    <AlertCircle className="mt-0.5 shrink-0" size={18} />
                    <div className="flex-1">
                      <p className="font-semibold">Não foi possível enviar suas respostas.</p>
                      <p className="mt-1">{submitError}</p>
                      <button type="button" onClick={retrySubmission} disabled={submission.isPending} className="mt-3 inline-flex items-center gap-2 font-semibold underline underline-offset-2 disabled:opacity-60">
                        <RefreshCw size={14} className={submission.isPending ? 'animate-spin' : ''} /> Tentar enviar novamente
                      </button>
                    </div>
                  </div>
                )}
                {submission.isPending && (
                  <div className="mb-4 rounded-lg bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900" role="status">Enviando suas respostas. Aguarde, por favor.</div>
                )}
                <div className={`public-survey ${submission.isPending ? 'pointer-events-none opacity-70' : ''}`}>
                  <Survey model={modelResult.model} />
                </div>
              </div>
            ) : null}
          </article>
        ) : null}
        <p className="mt-6 text-center text-xs leading-5 text-slate-500">Seus dados serão utilizados para registrar sua participação nesta consulta pública.</p>
      </div>
      <style>{`
        .public-survey .sd-root-modern { background: transparent; color: #1e293b; }
        .public-survey .sd-body { padding: 0; }
        .public-survey .sd-question { border-color: #e2e8f0; }
        .public-survey .sd-title, .public-survey .sd-question__title { color: #1e293b; }
        .public-survey .sd-btn { border-radius: .5rem; }
        .public-survey .sd-btn--action { background: #0B663C; }
      `}</style>
    </main>
  );
}