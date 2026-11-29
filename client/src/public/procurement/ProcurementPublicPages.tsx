import { useState, type ReactNode } from "react";
import { Link, useParams } from "wouter";
import { ArrowRight, Search, ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  type Contract,
  type ProcurementList,
  type Tender,
  type TenderDetail,
  tenderModalities,
  tenderStatuses,
  attachmentTypes,
} from "@shared/procurement";
import {
  P,
  EmptyState,
  ErrorState,
  LoadingState,
  Pager,
  Panel,
  StatusBadge,
  Timeline,
  attachmentDownload,
  localDate,
  moneyLabel,
  queryString,
  useMeta,
  useProcurementData,
} from "@/pages/procurement/shared";
import { ContractAmendmentDisclosure } from "@/pages/procurement/ContractAmendments";

function PublicFrame({
  children,
  title,
  intro,
}: {
  children: ReactNode;
  title: string;
  intro: string;
}) {
  return (
    <div className="min-h-[65vh] bg-[linear-gradient(145deg,#f1f6f1,#e5eee7_58%,#f5f3e9)] px-4 py-8 text-[#252525] sm:px-6 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="relative mb-7 overflow-hidden rounded-2xl px-6 py-8 text-white shadow-lg sm:px-9 sm:py-10" style={{ background: 'var(--public-hero-gradient)' }}>
          <div className="relative z-10 max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-100">
              Transparência · Câmara Municipal de Urânia
            </p>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              {title}
            </h1>
            <p className="mt-3 leading-6 text-emerald-50">{intro}</p>
          </div>
          <div className="absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/10" />
          <div className="absolute -right-5 -top-12 h-48 w-48 rounded-full border border-white/10" />
        </header>
        {children}
      </div>
    </div>
  );
}

export function PublicTenderList() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [modality, setModality] = useState("");
  const [year, setYear] = useState("");
  const [page, setPage] = useState(1);
  const query = queryString({ q, status, modality, year, page, pageSize: 12 });
  const result = useProcurementData<ProcurementList<Tender>>(
    `${P}/tenders?${query}`,
  );
  const meta = useMeta(true);
  return (
    <PublicFrame
      title="Licitações"
      intro="Consulte os processos licitatórios, seus documentos oficiais e a sequência de decisões em um histórico público."
    >
      <div className="mb-5 grid gap-3 rounded-xl border border-[#d8e3d9] bg-[#fffefa] p-4 md:grid-cols-[1fr_190px_220px_120px]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            className="pl-9"
            placeholder="Buscar por número ou objeto"
          />
        </div>
        <Select
          value={status || "all"}
          onValueChange={(v) => {
            setStatus(v === "all" ? "" : v);
            setPage(1);
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Todos os status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            {(meta.data?.statuses ?? tenderStatuses).map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={modality || "all"}
          onValueChange={(v) => {
            setModality(v === "all" ? "" : v);
            setPage(1);
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Todas as modalidades" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as modalidades</SelectItem>
            {(meta.data?.modalities ?? tenderModalities).map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          aria-label="Ano"
          inputMode="numeric"
          value={year}
          onChange={(e) => {
            setYear(e.target.value);
            setPage(1);
          }}
          placeholder="Ano"
        />
      </div>
      {result.isLoading ? (
        <LoadingState />
      ) : result.error ? (
        <ErrorState error={result.error} retry={() => void result.refetch()} />
      ) : !result.data?.items.length ? (
        <EmptyState
          title="Nenhum processo encontrado"
          detail="Não há processos para os filtros informados. Ajuste a busca e tente novamente."
        />
      ) : (
        <div className="space-y-3">
          {result.data.items.map((t) => (
            <article
              key={t.id}
              className="rounded-xl border border-[#d7e3d9] bg-[#fffefa] p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-[#58745e]">
                      {t.modality}
                    </span>
                    <StatusBadge value={t.status} />
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-[#17462f]">
                    {t.number}/{t.year}
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-stone-700">
                    {t.description}
                  </p>
                </div>
                <Link
                  href={`/licitacoes/${t.id}`}
                  className="inline-flex items-center gap-2 rounded-md bg-[#0B663C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#084b30]"
                >
                  Ver processo
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-[#e5ece5] pt-3 text-xs text-stone-600">
                <span>Processo adm. {t.administrativeProcess}</span>
                <span>Estimado: {moneyLabel(t.estimatedValue)}</span>
                <span>Publicado em {localDate(t.publicationDate)}</span>
                <span>{t.sectors.join(" · ")}</span>
              </div>
            </article>
          ))}
          <Pager
            page={page}
            pageSize={12}
            total={result.data.total}
            change={setPage}
          />
        </div>
      )}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#eaf2e9] p-4 text-sm text-[#244533]">
        <span className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#0B663C]" />
          Os documentos publicados integram o histórico público do processo.
        </span>
        <Link href="/contratos" className="font-bold text-[#0B663C] underline">
          Consultar contratos
        </Link>
      </div>
    </PublicFrame>
  );
}

export function PublicTenderDetail() {
  const { id = "" } = useParams<{ id: string }>();
  const detail = useProcurementData<TenderDetail>(`${P}/tenders/${id}`);
  if (detail.isLoading)
    return (
      <PublicFrame
        title="Processo licitatório"
        intro="Carregando os dados publicados."
      >
        <LoadingState />
      </PublicFrame>
    );
  if (detail.error || !detail.data)
    return (
      <PublicFrame
        title="Processo não encontrado"
        intro="Não foi possível localizar o processo solicitado."
      >
        <ErrorState
          error={
            detail.error ?? new Error("Este processo não está disponível.")
          }
          retry={() => void detail.refetch()}
        />
      </PublicFrame>
    );
  const { tender: t, attachments, timeline, contracts, winner } = detail.data;
  const facts = [
    ["Modalidade", t.modality],
    ["Número / ano", `${t.number}/${t.year}`],
    ["Processo administrativo", t.administrativeProcess],
    ["Objeto", t.description],
    ["Critério de julgamento", t.judgmentCriterion],
    ["Valor estimado", moneyLabel(t.estimatedValue)],
    ["Setores", t.sectors.join(", ")],
    ["Ficha orçamentária", t.budgetSheet || "Não informada"],
    ["Dotação orçamentária", t.budgetAllocation || "Não informada"],
    ["Data de publicação", localDate(t.publicationDate)],
    [
      "Data da sessão",
      t.sessionDate
        ? `${localDate(t.sessionDate)} às ${t.sessionTime}`
        : "Não informada",
    ],
    ["Local", t.location],
  ];
  const groups = attachmentTypes
    .map((type) => ({
      type,
      files: attachments
        .filter((f) => f.type === type)
        .sort(
          (a, b) =>
            a.documentDate.localeCompare(b.documentDate) ||
            a.createdAt.localeCompare(b.createdAt),
        ),
    }))
    .filter((g) => g.files.length);
  return (
    <PublicFrame
      title={`${t.modality} ${t.number}/${t.year}`}
      intro={t.description}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#fffefa] p-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
            Situação atual
          </p>
          <div className="mt-2">
            <StatusBadge value={t.status} />
          </div>
        </div>
        <Link
          href="/licitacoes"
          className="text-sm font-semibold text-[#0B663C] underline"
        >
          Voltar à lista de licitações
        </Link>
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_310px]">
        <div className="space-y-5">
          <Panel>
            <h2 className="mb-4 text-xl font-bold text-[#163f2d]">
              Dados do processo
            </h2>
            <dl className="grid gap-3 sm:grid-cols-2">
              {facts.map(([label, value]) => (
                <div key={label} className="rounded-lg bg-[#f4f8f3] p-3">
                  <dt className="text-xs font-medium text-stone-500">
                    {label}
                  </dt>
                  <dd className="mt-1 whitespace-pre-line break-words text-sm font-semibold text-[#294538]">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel>
            <h2 className="mb-4 text-xl font-bold text-[#163f2d]">
              Documentos publicados
            </h2>
            {groups.length ? (
              <div className="space-y-5">
                {groups.map((g) => (
                  <section key={g.type}>
                    <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-[#54725b]">
                      {g.type}
                    </h3>
                    <div className="space-y-2">
                      {g.files.map((f) => (
                        <div
                          key={f.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e1e9e2] p-3"
                        >
                          <div>
                            <a
                              href={attachmentDownload(f)}
                              className="font-semibold text-[#0B663C] underline"
                            >
                              {f.fileName}
                            </a>
                            <p className="mt-1 text-xs text-stone-500">
                              Documento de {localDate(f.documentDate)} ·
                              publicado em {localDate(f.createdAt)}
                              {f.description ? ` · ${f.description}` : ""}
                            </p>
                            {f.withdrawnAt && (
                              <p className="mt-1 text-xs font-semibold text-rose-700">
                                Retirado em {localDate(f.withdrawnAt)} —{" "}
                                {f.withdrawalReason}
                              </p>
                            )}
                          </div>
                          {f.withdrawnAt && <StatusBadge value="Retirado" />}
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <EmptyState
                title="Documentos ainda não publicados"
                detail="Os arquivos serão disponibilizados nesta página quando registrados."
              />
            )}
          </Panel>
          <Panel>
            <h2 className="mb-5 text-xl font-bold text-[#163f2d]">
              Linha do tempo
            </h2>
            <Timeline events={timeline} attachments={attachments} />
          </Panel>
        </div>
        <aside className="space-y-5">
          <Panel>
            <h2 className="text-lg font-bold text-[#163f2d]">
              Fornecedor vencedor
            </h2>
            {winner ? (
              <div className="mt-3 rounded-lg bg-[#f4f8f3] p-4">
                <p className="font-bold text-[#244533]">{winner.name}</p>
                {winner.tradeName && (
                  <p className="text-sm text-stone-600">{winner.tradeName}</p>
                )}
                <p className="mt-2 text-sm text-stone-600">
                  {winner.documentType} {winner.document}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-stone-600">
                Vencedor não informado.
              </p>
            )}
          </Panel>
          <Panel>
            <h2 className="text-lg font-bold text-[#163f2d]">
              Contratos do processo
            </h2>
            {contracts.length ? (
              <div className="mt-3 space-y-3">
                {contracts.map((c) => (
                  <ContractCard key={c.id} contract={c} />
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-stone-600">
                Não há contratos vinculados publicados.
              </p>
            )}
          </Panel>
        </aside>
      </div>
    </PublicFrame>
  );
}
function ContractCard({ contract: c }: { contract: Contract }) {
  const [showAmendments, setShowAmendments] = useState(false);
  return (
    <article className="rounded-lg border border-[#dce7dd] bg-[#f7faf6] p-4">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-bold">{c.number}</h3>
        <StatusBadge value={c.validity} />
      </div>
      <p className="mt-2 text-sm text-stone-700">{c.description}</p>
      <p className="mt-2 font-semibold text-[#214633]">{moneyLabel(c.value)}</p>
      <p className="mt-1 text-xs text-stone-600">{c.supplierName}</p>
      <p className="mt-2 text-xs text-stone-600">
        Assinado em {localDate(c.signatureDate)}
      </p>
      <p className="text-xs text-stone-600">
        Vigência: {localDate(c.startDate)} a {localDate(c.endDate)}
      </p>
      <p className="mt-1 text-xs text-stone-500">
        {c.daysRemaining < 0
          ? `${Math.abs(c.daysRemaining)} dias vencido`
          : `${c.daysRemaining} dias restantes`}
      </p>
      <button
        type="button"
        className="mt-3 text-sm font-semibold text-[#0B663C] underline"
        onClick={() => setShowAmendments((value) => !value)}
      >
        {showAmendments ? "Ocultar termos aditivos" : "Consultar termos aditivos"}
      </button>
      {showAmendments && <ContractAmendmentDisclosure contractId={c.id} publicMode />}
    </article>
  );
}

export function PublicContracts() {
  const [q, setQ] = useState("");
  const [validity, setValidity] = useState("");
  const [page, setPage] = useState(1);
  const query = queryString({ q, validity, page, pageSize: 12 });
  const data = useProcurementData<ProcurementList<Contract>>(
    `${P}/contracts?${query}`,
  );
  return (
    <PublicFrame
      title="Contratos"
      intro="Consulte os contratos da Câmara, sua licitação de origem, fornecedor e situação de vigência."
    >
      {data.isLoading ? (
        <LoadingState />
      ) : data.error ? (
        <ErrorState error={data.error} retry={() => void data.refetch()} />
      ) : (
        <>
          <div className="mb-5 grid gap-3 rounded-xl border border-[#d8e3d9] bg-[#fffefa] p-4 sm:grid-cols-[1fr_230px]">
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar contrato, fornecedor ou licitação"
            />
            <Select
              value={validity || "all"}
              onValueChange={(v) => {
                setValidity(v === "all" ? "" : v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Todas as vigências" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as vigências</SelectItem>
                {[
                  "A iniciar",
                  "Vigente",
                  "A vencer",
                  "Vencido",
                  "Encerrado",
                  "Rescindido",
                ].map((v) => (
                  <SelectItem key={v} value={v}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {!data.data?.items.length ? (
            <EmptyState
              title="Nenhum contrato encontrado"
              detail="Não há contratos para os filtros informados."
            />
          ) : (
            <div className="space-y-3">
              {data.data.items.map((c) => (
                <PublicContractRecord
                  key={c.id}
                  contract={c}
                />
              ))}
              <Pager
                page={page}
                pageSize={12}
                total={data.data.total}
                change={setPage}
              />
            </div>
          )}
        </>
      )}
    </PublicFrame>
  );
}

function PublicContractRecord({ contract: c }: { contract: Contract }) {
  const [showAmendments, setShowAmendments] = useState(false);
  return (
                <article
                  className="rounded-xl border border-[#d7e3d9] bg-[#fffefa] p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-[#58745e]">
                        Contrato
                      </p>
                      <h2 className="mt-1 text-lg font-bold text-[#17462f]">
                        {c.number}
                      </h2>
                      <p className="mt-1 text-sm text-stone-700">
                        {c.description}
                      </p>
                    </div>
                    <StatusBadge value={c.validity} />
                  </div>
                  <div className="mt-4 grid gap-3 border-t border-[#e5ece5] pt-3 text-sm sm:grid-cols-4">
                    <div>
                      <span className="block text-xs text-stone-500">
                        Licitação
                      </span>
                      <Link
                        className="font-semibold text-[#0B663C] underline"
                        href={`/licitacoes/${c.tenderId}`}
                      >
                        {c.tenderNumber}/{c.tenderYear}
                      </Link>
                    </div>
                    <div>
                      <span className="block text-xs text-stone-500">
                        Fornecedor
                      </span>
                      <span className="font-semibold">{c.supplierName}</span>
                    </div>
                    <div>
                      <span className="block text-xs text-stone-500">
                        Valor
                      </span>
                      <span className="font-semibold">
                        {moneyLabel(c.value)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs text-stone-500">
                        Vigência
                      </span>
                      <span>
                        {localDate(c.startDate)} – {localDate(c.endDate)}
                      </span>
                      <small className="block text-stone-500">
                        {c.daysRemaining < 0
                          ? `${Math.abs(c.daysRemaining)} dias vencido`
                          : `${c.daysRemaining} dias restantes`}
                      </small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="mt-4 text-sm font-semibold text-[#0B663C] underline"
                    onClick={() => setShowAmendments((value) => !value)}
                  >
                    {showAmendments ? "Ocultar termos aditivos" : "Consultar termos aditivos"}
                  </button>
                  {showAmendments && <ContractAmendmentDisclosure contractId={c.id} publicMode />}
                </article>
  );
}
