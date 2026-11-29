import { Clock3, FileText, History, Landmark, PencilLine } from "lucide-react";
import { Link } from "wouter";
import type { DraftDetail, DraftReferences } from "./types";
import { BackLink, PageFrame, PageHeader, formatDate } from "./shared";
import { authorDisplayNames, canEditDraft, configuredStatusLabel, formatMoneyExact } from "./viewModel";

export function EmendaDetailView({
  detail,
  references,
}: {
  detail: DraftDetail;
  references: DraftReferences;
}) {
  const { record } = detail;
  const editable = canEditDraft(record.status);

  return (
    <PageFrame>
      <div className="mb-5"><BackLink /></div>
      <PageHeader title={`Emenda ${record.number}`} description="Registro da proposta, escopo institucional e revisões imutáveis.">
        <Link
          href={`/emendas/${encodeURIComponent(record.id)}/edit`}
          aria-disabled={!editable}
          onClick={(event) => { if (!editable) event.preventDefault(); }}
          title={!editable ? "Somente registros com situação exatamente “Em elaboração” podem ser editados." : undefined}
          className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold ${editable ? "bg-[#24563f] text-white hover:bg-[#194632]" : "cursor-not-allowed border border-[#d7dfd8] bg-[#edf1ed] text-[#78847b]"}`}
        >
          <PencilLine size={16} aria-hidden="true" /> Editar rascunho
        </Link>
      </PageHeader>

      <section className="mb-5 rounded-lg border border-[#d8e2da] bg-[#fbfcfa]">
        <div className="flex flex-col justify-between gap-4 border-b border-[#e0e7e1] p-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.13em] text-[#708176]">Resumo da proposta</p>
            <p className="mt-1 text-sm text-[#65776c]">Exercício {record.exerciseYear} · versão {record.version}</p>
          </div>
          <span className="w-fit rounded-full border border-[#d7e1d8] bg-[#edf3ed] px-3 py-1.5 text-xs font-semibold text-[#3a5d47]">
            {configuredStatusLabel(record.status, references)}
          </span>
        </div>
        <dl className="grid gap-x-7 gap-y-5 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
          <div><dt className="text-xs font-medium uppercase tracking-wide text-[#718077]">Autoria</dt><dd className="mt-1 text-sm leading-6 text-[#29483b]">{authorDisplayNames(record.authorIds, references)}</dd></div>
          <div><dt className="text-xs font-medium uppercase tracking-wide text-[#718077]">Valor proposto</dt><dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#244a37]">{formatMoneyExact(record.proposedAmount)}</dd></div>
          <div><dt className="text-xs font-medium uppercase tracking-wide text-[#718077]">Destinatário</dt><dd className="mt-1 text-sm text-[#29483b]">{record.recipient.displayName}<span className="block text-xs text-[#718077]">{record.recipient.kind === "individual" ? "Pessoa física" : record.recipient.kind === "legal_entity" ? "Pessoa jurídica" : "Outro"}{record.recipient.externalReference ? ` · ${record.recipient.externalReference}` : ""}</span></dd></div>
          <div><dt className="text-xs font-medium uppercase tracking-wide text-[#718077]">Área de aplicação</dt><dd className="mt-1 text-sm text-[#29483b]">{record.applicationArea}</dd></div>
          <div><dt className="text-xs font-medium uppercase tracking-wide text-[#718077]">Criada em</dt><dd className="mt-1 text-sm text-[#29483b]">{formatDate(record.createdAt)}</dd></div>
          <div><dt className="text-xs font-medium uppercase tracking-wide text-[#718077]">Atualizada em</dt><dd className="mt-1 text-sm text-[#29483b]">{formatDate(record.updatedAt)}</dd></div>
          <div className="sm:col-span-2 lg:col-span-3"><dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-[#718077]"><FileText size={14} aria-hidden="true" /> Descrição</dt><dd className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#29483b]">{record.description}</dd></div>
          <div className="sm:col-span-2 lg:col-span-3"><dt className="text-xs font-medium uppercase tracking-wide text-[#718077]">Justificativa</dt><dd className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#29483b]">{record.justification}</dd></div>
          <div className="sm:col-span-2 lg:col-span-3"><dt className="text-xs font-medium uppercase tracking-wide text-[#718077]">Objeto de destinação</dt><dd className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#29483b]">{record.destinationObject}</dd></div>
          <div className="sm:col-span-2 lg:col-span-3"><dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-[#718077]"><Landmark size={14} aria-hidden="true" /> Escopo organizacional</dt><dd className="mt-1 text-sm text-[#53685b]">{references.municipality.name} · {references.organization.name}</dd></div>
        </dl>
      </section>

      <section aria-labelledby="history-heading" className="rounded-lg border border-[#d8e2da] bg-[#fbfcfa]">
        <div className="border-b border-[#e0e7e1] px-4 py-4 sm:px-6">
          <h2 id="history-heading" className="flex items-center gap-2 text-base font-semibold text-[#244a37]"><History size={18} aria-hidden="true" /> Histórico de versões</h2>
          <p className="mt-1 text-sm text-[#718077]">Cada entrada representa um retrato imutável da revisão registrada.</p>
        </div>
        {detail.history.length ? (
          <ol className="divide-y divide-[#e7ece8]">
            {[...detail.history].sort((a, b) => b.version - a.version).map((entry) => (
              <li key={`${entry.version}-${entry.recordedAt}`} className="grid gap-3 px-4 py-4 sm:grid-cols-[8rem_1fr] sm:px-6">
                <div><span className="inline-flex rounded bg-[#edf3ed] px-2 py-1 font-mono text-xs font-semibold text-[#3d604a]">Versão {entry.version}</span></div>
                <div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="font-semibold text-[#29483b]">{entry.action === "created" ? "Criação do rascunho" : "Atualização registrada"}</span>
                    <span className="inline-flex items-center gap-1 text-xs text-[#718077]"><Clock3 size={13} aria-hidden="true" />{formatDate(entry.recordedAt)}</span>
                  </div>
                  <p className="mt-1 break-all font-mono text-xs text-[#708176]">Identificador do responsável: {entry.actorId}</p>
                  <p className="mt-2 text-sm text-[#60746a]">Registro {entry.snapshot.number} · situação: {configuredStatusLabel(entry.snapshot.status, references)} · autoria: {authorDisplayNames(entry.snapshot.authorIds, references)} · valor: {formatMoneyExact(entry.snapshot.proposedAmount)}</p>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <div className="p-8 text-center">
            <p className="text-sm font-semibold text-[#385746]">Histórico não informado</p>
            <p className="mt-1 text-sm text-[#718077]">Nenhuma revisão foi fornecida pelo serviço para este registro.</p>
          </div>
        )}
      </section>
    </PageFrame>
  );
}
