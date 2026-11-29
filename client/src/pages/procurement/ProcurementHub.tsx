import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Building2, FileText, Handshake, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  type Contract,
  type ContractInput,
  type ProcurementEvent,
  type ProcurementList,
  type Supplier,
  type SupplierInput,
  type Tender,
  contractStatuses,
  tenderModalities,
  supplierInputSchema,
  contractInputSchema,
} from "@shared/procurement";
import {
  A,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  PageShell,
  PageTitle,
  Pager,
  Panel,
  SearchBar,
  StatusBadge,
  Timeline,
  localDate,
  moneyLabel,
  procurementRequest,
  useMeta,
  useProcurementData,
  invalidateProcurement,
} from "./shared";
import ContractNoticesPanel from "./ContractNoticesPanel";
import { ContractAmendmentManager, ContractAmendmentDisclosure } from "./ContractAmendments";

type Tab = "tenders" | "suppliers" | "contracts";
const tabs: { id: Tab; label: string; icon: typeof FileText }[] = [
  { id: "tenders", label: "Licitações", icon: FileText },
  { id: "suppliers", label: "Fornecedores", icon: Building2 },
  { id: "contracts", label: "Contratos", icon: Handshake },
];
const blankSupplier: SupplierInput = {
  name: "",
  tradeName: "",
  documentType: "CNPJ",
  document: "",
  email: "",
  phone: "",
  address: "",
  active: true,
};
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
    new Date(),
  );
export default function ProcurementHub() {
  const requestedTab = new URLSearchParams(window.location.search).get("tab");
  const requestNewContract =
    new URLSearchParams(window.location.search).get("newContract") === "1";
  const requestedTenderId =
    new URLSearchParams(window.location.search).get("tenderId") || "";
  const [tab, setTab] = useState<Tab>(
    requestedTab === "contracts" || requestedTab === "suppliers"
      ? requestedTab
      : "tenders",
  );
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [modality, setModality] = useState("");
  const [validity, setValidity] = useState("");
  const [dialog, setDialog] = useState<
    "supplier" | "contract" | "contractEdit" | null
  >(null);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [editingContract, setEditingContract] = useState<Contract | null>(null);
  const [amendmentContract, setAmendmentContract] = useState<Contract | null>(null);
  const [history, setHistory] = useState<ProcurementEvent[] | null>(null);
  const [historySupplier, setHistorySupplier] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [reason, setReason] = useState("");
  const [form, setForm] = useState<SupplierInput>(blankSupplier);
  const [contract, setContract] = useState<Partial<ContractInput>>({
    number: "",
    description: "",
    value: "",
    signatureDate: today(),
    startDate: today(),
    endDate: today(),
    status: "Ativo",
    alertDays: 30,
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const meta = useMeta();
  const baseParams = `q=${encodeURIComponent(q)}&page=${page}&pageSize=12`;
  const tenders = useProcurementData<ProcurementList<Tender>>(
    `${A}/tenders?${baseParams}&status=${encodeURIComponent(status)}&modality=${encodeURIComponent(modality)}`,
    tab === "tenders",
  );
  const suppliers = useProcurementData<ProcurementList<Supplier>>(
    `${A}/suppliers?${baseParams}`,
    tab === "suppliers",
  );
  const supplierOptions = useProcurementData<ProcurementList<Supplier>>(
    `${A}/suppliers?page=1&pageSize=200`,
    dialog === "contract" || requestNewContract,
  );
  const tenderChoices = useProcurementData<ProcurementList<Tender>>(
    `${A}/tenders?page=1&pageSize=200`,
    dialog === "contract" || requestNewContract,
  );
  const contracts = useProcurementData<ProcurementList<Contract>>(
    `${A}/contracts?${baseParams}&validity=${encodeURIComponent(validity)}`,
    tab === "contracts",
  );
  const canManage = meta.data?.canManage === true;
  const editingAmendmentDetail = useProcurementData<{ amendments: unknown[] }>(
    `${A}/contracts/${editingContract?.id || "none"}`,
    !!editingContract && dialog === "contractEdit",
  );
  const amendmentFieldsLocked = (editingAmendmentDetail.data?.amendments.length ?? 0) > 0;
  const showSupplierHistory = async (supplier: Supplier) => {
    setHistory(null);
    setHistoryError("");
    setHistorySupplier(supplier.name);
    try {
      const result = await procurementRequest<{
        supplier: Supplier;
        timeline: ProcurementEvent[];
      }>(`${A}/suppliers/${supplier.id}`);
      setHistory(result.timeline);
    } catch (e) {
      setHistory([]);
      setHistoryError(
        e instanceof Error
          ? e.message
          : "Não foi possível carregar o histórico.",
      );
    }
  };
  const showContractHistory = async (contractRecord: Contract) => {
    setHistory(null);
    setHistoryError("");
    setHistorySupplier(`Contrato ${contractRecord.number}`);
    try {
      const result = await procurementRequest<{
        contract: Contract;
        timeline: ProcurementEvent[];
      }>(`${A}/contracts/${contractRecord.id}`);
      setHistory(result.timeline);
    } catch (e) {
      setHistory([]);
      setHistoryError(
        e instanceof Error
          ? e.message
          : "Não foi possível carregar o histórico.",
      );
    }
  };
  const startSupplier = (supplier?: Supplier) => {
    setEditing(supplier ?? null);
    if (supplier) {
      const { id, version, createdAt, updatedAt, ...data } = supplier;
      setForm(data);
      setReason("");
    } else {
      setForm(blankSupplier);
      setReason("");
    }
    setError("");
    setDialog("supplier");
  };
  const saveSupplier = async () => {
    const parsed = supplierInputSchema.safeParse(form);
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message || "Revise os dados do fornecedor.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const payload = editing
        ? { ...parsed.data, version: editing.version, reason }
        : { ...parsed.data };
      await procurementRequest(
        `${A}/suppliers${editing ? `/${editing.id}` : ""}`,
        editing ? "PUT" : "POST",
        payload,
      );
      await invalidateProcurement();
      setDialog(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  };
  const openContract = (record?: Contract, forcedTenderId?: string) => {
    setError("");
    setReason("");
    setEditingContract(record ?? null);
    if (record) {
      const {
        id,
        version,
        createdAt,
        updatedAt,
        supplierName,
        tenderNumber,
        tenderYear,
        validity,
        daysRemaining,
        original,
        ...data
      } = record;
      setContract(data);
    } else {
      const selected = eligibleContractTenders.find((t) => t.id === forcedTenderId);
      setContract({
        tenderId: selected?.id,
        supplierId: selected?.winnerSupplierId || undefined,
        number: "",
        description: "",
        value: "",
        signatureDate: today(),
        startDate: today(),
        endDate: today(),
        status: "Ativo",
        alertDays: 30,
      });
    }
    setDialog(record ? "contractEdit" : "contract");
  };
  const listedTenders = tenders.data?.items ?? [];
  const eligibleContractTenders = (tenderChoices.data?.items ?? []).filter((t) =>
    Boolean(t.winnerSupplierId),
  );
  const selectedContractTender = eligibleContractTenders.find(
    (t) => t.id === contract.tenderId,
  );
  const winningSupplier = supplierOptions.data?.items.find(
    (s) => s.id === selectedContractTender?.winnerSupplierId && s.active,
  );
  useEffect(() => {
    if (!canManage || !requestNewContract || !tenderChoices.data || dialog) return;
    const selected = eligibleContractTenders.find((t) => t.id === requestedTenderId);
    setContract({
      tenderId: selected?.id,
      supplierId: selected?.winnerSupplierId || undefined,
      number: "",
      description: "",
      value: "",
      signatureDate: today(),
      startDate: today(),
      endDate: today(),
      status: "Ativo",
      alertDays: 30,
    });
    setDialog("contract");
    window.history.replaceState({}, "", "/procurement?tab=contracts");
  }, [canManage, requestNewContract, tenderChoices.data, dialog]);
  const saveContract = async () => {
    const parsed = contractInputSchema.safeParse({
      ...contract,
      alertDays: Number(contract.alertDays),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message || "Revise os dados do contrato.",
      );
      return;
    }
    if (editingContract && reason.trim().length < 5) {
      setError("Justifique a alteração com pelo menos 5 caracteres.");
      return;
    }
    if (
      editingContract &&
      amendmentFieldsLocked &&
      (parsed.data.value !== editingContract.value ||
        parsed.data.endDate !== editingContract.endDate ||
        parsed.data.startDate !== editingContract.startDate ||
        parsed.data.signatureDate !== editingContract.signatureDate)
    ) {
      setError("Valor e datas de assinatura e vigência não podem ser alterados após o registro de aditivos.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const payload = {
        ...parsed.data,
        ...(editingContract
          ? { version: editingContract.version, reason }
          : {}),
      };
      await procurementRequest(
        `${A}/contracts${editingContract ? `/${editingContract.id}` : ""}`,
        editingContract ? "PUT" : "POST",
        payload,
      );
      await invalidateProcurement();
      setDialog(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  };
  if (meta.isLoading)
    return (
      <PageShell title="Compras públicas" tone="neutral">
        <LoadingState />
      </PageShell>
    );
  if (meta.error)
    return (
      <PageShell title="Compras públicas" tone="neutral">
        <ErrorState error={meta.error} retry={() => void meta.refetch()} />
      </PageShell>
    );
  return (
    <PageShell
      title="Compras públicas"
      tone="neutral"
      intro="Uma visão integrada de processos, fornecedores e contratos — com histórico público verificável."
      actions={
        canManage ? (
          <div className="flex flex-wrap gap-2">
            <Link
              href="/procurement/new"
              className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Nova licitação
            </Link>
            <Button
              variant="outline"
              className="border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              onClick={() => openContract()}
            >
              <Plus className="mr-2 h-4 w-4" />
              Novo contrato
            </Button>
          </div>
        ) : (
          <Badge variant="outline" className="border-slate-300 bg-white text-slate-600">
            Consulta somente leitura
          </Badge>
        )
      }
    >
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => {
              setTab(id);
              setPage(1);
            }}
            className={`flex items-center justify-between rounded-xl border p-4 text-left transition ${tab === id ? "border-blue-200 bg-blue-50 shadow-sm" : "border-slate-200 bg-white hover:border-slate-300"}`}
          >
            <span className="flex items-center gap-3">
              <Icon className={`h-5 w-5 ${tab === id ? "text-blue-700" : "text-slate-500"}`} />
              <span>
                <b className="block text-slate-900">{label}</b>
                <small className="text-stone-500">
                  {id === "tenders"
                    ? "Processos e histórico"
                    : id === "suppliers"
                      ? "Cadastro e situação"
                      : "Prazos e vigência"}
                </small>
              </span>
            </span>
            <span className={`text-2xl font-bold ${tab === id ? "text-blue-700" : "text-slate-600"}`}>
              {id === "tenders"
                ? (tenders.data?.total ?? "—")
                : id === "suppliers"
                  ? (suppliers.data?.total ?? "—")
                  : (contracts.data?.total ?? "—")}
            </span>
          </button>
        ))}
      </div>
      <Panel>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <PageTitle
              title={
                tab === "tenders"
                  ? "Licitações"
                  : tab === "suppliers"
                    ? "Fornecedores"
                    : "Contratos"
              }
              description={
                tab === "tenders"
                  ? "Acesse cada processo para consultar documentos, decisões e contratos relacionados."
                  : tab === "suppliers"
                    ? "Dados cadastrais privados disponíveis apenas à equipe autorizada."
                    : "Acompanhe a vigência e os prazos dos instrumentos."
              }
            />
          </div>
          {tab === "suppliers" && canManage && (
            <Button onClick={() => startSupplier()}>
              <Plus className="mr-2 h-4 w-4" />
              Cadastrar fornecedor
            </Button>
          )}
          {tab === "contracts" && canManage && (
            <Button onClick={() => openContract()}>
              <Plus className="mr-2 h-4 w-4" />
              Novo contrato
            </Button>
          )}
        </div>
        <div className="mb-4 grid gap-3 md:grid-cols-[1fr_220px_220px]">
          <SearchBar
            value={q}
            onChange={(v) => {
              setQ(v);
              setPage(1);
            }}
            placeholder={
              tab === "tenders"
                ? "Buscar licitação, objeto ou processo…"
                : tab === "suppliers"
                  ? "Buscar fornecedor…"
                  : "Buscar contrato ou licitação…"
            }
          />
          {tab === "tenders" && (
            <>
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
                  {(meta.data?.statuses ?? []).map((s) => (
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
            </>
          )}
          {tab === "contracts" && (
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
          )}
        </div>
        {tab === "tenders" &&
          (tenders.isLoading ? (
            <LoadingState />
          ) : tenders.error ? (
            <ErrorState
              error={tenders.error}
              retry={() => void tenders.refetch()}
            />
          ) : !listedTenders.length ? (
            <EmptyState
              title="Nenhuma licitação encontrada"
              detail="Altere os filtros ou inicie um novo cadastro."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="border-b text-xs uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="py-3 pr-3">Processo</th>
                    <th className="py-3 pr-3">Modalidade</th>
                    <th className="py-3 pr-3">Objeto</th>
                    <th className="py-3 pr-3">Valor estimado</th>
                    <th className="py-3 pr-3">Status</th>
                    <th className="py-3">Detalhe</th>
                  </tr>
                </thead>
                <tbody>
                  {listedTenders.map((t) => (
                    <tr key={t.id} className="border-b border-slate-200">
                      <td className="py-4 pr-3 font-semibold">
                        {t.number}/{t.year}
                        <span className="block text-xs font-normal text-stone-500">
                          {t.administrativeProcess}
                        </span>
                      </td>
                      <td className="py-4 pr-3">{t.modality}</td>
                      <td className="max-w-sm py-4 pr-3">
                        <span className="line-clamp-2">{t.description}</span>
                      </td>
                      <td className="py-4 pr-3">
                        {moneyLabel(t.estimatedValue)}
                      </td>
                      <td className="py-4 pr-3">
                        <StatusBadge value={t.status} />
                      </td>
                      <td>
                        <Link
                          href={`/procurement/${t.id}`}
                          className="font-semibold text-blue-700 underline-offset-4 hover:underline"
                        >
                          Abrir processo
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager
                page={page}
                pageSize={12}
                total={tenders.data?.total ?? 0}
                change={setPage}
              />
            </div>
          ))}
        {tab === "suppliers" &&
          (suppliers.isLoading ? (
            <LoadingState />
          ) : suppliers.error ? (
            <ErrorState
              error={suppliers.error}
              retry={() => void suppliers.refetch()}
            />
          ) : !suppliers.data?.items.length ? (
            <EmptyState
              title="Nenhum fornecedor cadastrado"
              detail="Os fornecedores são registrados para habilitar adjudicações e contratos."
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {suppliers.data.items.map((s) => (
                <article
                  key={s.id}
                  className="rounded-lg border border-slate-200 p-4"
                >
                  <div className="flex justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-slate-900">{s.name}</h3>
                      <p className="text-sm text-stone-600">
                        {s.tradeName || "Sem nome fantasia"} · {s.documentType}{" "}
                        {s.document}
                      </p>
                    </div>
                    <Badge
                      className={
                        s.active
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-stone-200 text-stone-700"
                      }
                    >
                      {s.active ? "Ativo" : "Inativo"}
                    </Badge>
                  </div>
                  {canManage && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() => startSupplier(s)}
                    >
                      Editar cadastro
                    </Button>
                  )}
                </article>
              ))}
            </div>
          ))}
        {tab === "contracts" &&
          (contracts.isLoading ? (
            <LoadingState />
          ) : contracts.error ? (
            <ErrorState
              error={contracts.error}
              retry={() => void contracts.refetch()}
            />
          ) : !contracts.data?.items.length ? (
            <EmptyState
              title="Nenhum contrato encontrado"
              detail="Contratos vinculados a processos serão acompanhados nesta área."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="border-b text-xs uppercase text-stone-500">
                  <tr>
                    <th className="py-3">Contrato</th>
                    <th>Licitação</th>
                    <th>Fornecedor</th>
                    <th>Valor</th>
                    <th>Prazo</th>
                    <th>Vigência</th>
                    <th>Termos</th>
                  </tr>
                </thead>
                <tbody>
                  {contracts.data.items.map((c) => (
                    <tr key={c.id} className="border-b border-slate-200">
                      <td className="py-4 font-semibold">
                        {c.number}
                        <small className="block font-normal text-stone-500">
                          {c.description}
                        </small>
                      </td>
                      <td>
                        <Link
                          className="text-blue-700 underline"
                          href={`/procurement/${c.tenderId}`}
                        >
                          {c.tenderNumber}/{c.tenderYear}
                        </Link>
                      </td>
                      <td>{c.supplierName}</td>
                      <td>{moneyLabel(c.value)}</td>
                      <td>
                        {localDate(c.startDate)} – {localDate(c.endDate)}
                        <small className="block text-stone-500">
                          {c.daysRemaining < 0
                            ? `${Math.abs(c.daysRemaining)} dias vencido`
                            : `${c.daysRemaining} dias restantes`}
                        </small>
                      </td>
                      <td>
                        <StatusBadge value={c.validity} />
                      </td>
                      <td>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setAmendmentContract(amendmentContract?.id === c.id ? null : c)}
                        >
                          <FileText className="mr-1 h-4 w-4" />
                          {amendmentContract?.id === c.id ? "Fechar" : "Aditivos"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager
                page={page}
                pageSize={12}
                total={contracts.data.total}
                change={setPage}
              />
            </div>
          ))}
        {tab === "contracts" && amendmentContract && (
          canManage
            ? <ContractAmendmentManager key={amendmentContract.id} contract={amendmentContract} />
            : <ContractAmendmentDisclosure contractId={amendmentContract.id} />
        )}
      </Panel>
      {tab === "contracts" && canManage && <ContractNoticesPanel />}
      {tab === "suppliers" && suppliers.data && (
        <Pager
          page={page}
          pageSize={12}
          total={suppliers.data.total}
          change={setPage}
        />
      )}
      {tab === "contracts" && canManage && !!contracts.data?.items.length && (
        <Panel className="mt-5">
          <PageTitle
            title="Ações dos contratos"
            description="As alterações mantêm o vínculo original à licitação e ao fornecedor vencedor."
          />
          <div className="flex flex-wrap gap-2">
            {contracts.data.items.map((c) => (
              <Button
                key={c.id}
                variant="outline"
                size="sm"
                onClick={() => openContract(c)}
              >
                Editar {c.number}
              </Button>
            ))}
          </div>
        </Panel>
      )}
      {tab === "contracts" && canManage && !!contracts.data?.items.length && (
        <Panel className="mt-5">
          <PageTitle title="Histórico de alterações" />
          <div className="flex flex-wrap gap-2">
            {contracts.data.items.map((c) => (
              <Button
                key={c.id}
                variant="ghost"
                size="sm"
                onClick={() => void showContractHistory(c)}
              >
                Histórico · {c.number}
              </Button>
            ))}
          </div>
        </Panel>
      )}
      {tab === "suppliers" && canManage && !!suppliers.data?.items.length && (
        <Panel className="mt-5">
          <PageTitle
            title="Histórico cadastral"
            description="Consulte os eventos de auditoria de cada fornecedor. Contatos permanecem privados."
          />
          <div className="flex flex-wrap gap-2">
            {suppliers.data.items.map((s) => (
              <Button
                key={s.id}
                variant="outline"
                size="sm"
                onClick={() => void showSupplierHistory(s)}
              >
                Histórico · {s.name}
              </Button>
            ))}
          </div>
        </Panel>
      )}
      {canManage && dialog === "supplier" && (
        <div
          className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="supplier-dialog-title"
        >
          <Panel className="max-h-[90vh] w-full max-w-2xl overflow-y-auto">
            <h2 id="supplier-dialog-title" className="mb-5 text-xl font-bold">
              {editing ? "Editar fornecedor" : "Novo fornecedor"}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Razão social / nome" required>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>
              <Field label="Nome fantasia">
                <Input
                  value={form.tradeName}
                  onChange={(e) =>
                    setForm({ ...form, tradeName: e.target.value })
                  }
                />
              </Field>
              <Field label="Tipo de documento">
                <Select
                  value={form.documentType}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      documentType: v as "CNPJ" | "CPF",
                      document: "",
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CNPJ">CNPJ</SelectItem>
                    <SelectItem value="CPF">CPF</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label={form.documentType} required>
                <Input
                  inputMode="numeric"
                  value={form.document}
                  onChange={(e) =>
                    setForm({ ...form, document: e.target.value })
                  }
                />
              </Field>
              <Field label="E-mail">
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </Field>
              <Field label="Telefone">
                <Input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </Field>
              <Field label="Endereço">
                <Textarea
                  value={form.address}
                  onChange={(e) =>
                    setForm({ ...form, address: e.target.value })
                  }
                />
              </Field>
              <Field label="Situação">
                <Select
                  value={form.active ? "true" : "false"}
                  onValueChange={(v) =>
                    setForm({ ...form, active: v === "true" })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">Ativo</SelectItem>
                    <SelectItem value="false">Inativo</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {editing && (
                <Field label="Justificativa da alteração" required>
                  <Textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    minLength={5}
                  />
                </Field>
              )}
            </div>
            <p role="alert" className="mt-3 text-sm text-rose-700">
              {error}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDialog(null)}>
                Cancelar
              </Button>
              <Button
                disabled={
                  busy ||
                  !form.name.trim() ||
                  (!!editing && reason.trim().length < 5)
                }
                onClick={() => void saveSupplier()}
              >
                {busy ? "Salvando…" : "Salvar fornecedor"}
              </Button>
            </div>
          </Panel>
        </div>
      )}
      {canManage && dialog === "contract" && (
        <div
          className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-contract-title"
        >
          <Panel className="max-h-[90vh] w-full max-w-3xl overflow-y-auto">
            <h2 id="new-contract-title" className="mb-2 text-xl font-bold">
              Novo contrato
            </h2>
            <p className="mb-4 text-sm text-stone-600">
              O contrato fica vinculado ao vencedor publicado da licitação.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Licitação" required>
                <Select
                  value={contract.tenderId || ""}
                  onValueChange={(v) => {
                    const tender = eligibleContractTenders.find((item) => item.id === v);
                    setContract({
                      ...contract,
                      tenderId: v,
                      supplierId: tender?.winnerSupplierId || "",
                    });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Escolha um processo com vencedor" />
                  </SelectTrigger>
                  <SelectContent>
                    {eligibleContractTenders.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.number}/{t.year} — {t.description.slice(0, 80)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Fornecedor vencedor" required>
                <Input
                  readOnly
                  value={
                    winningSupplier?.name ||
                    (supplierOptions.isLoading
                      ? "Carregando vencedor…"
                      : selectedContractTender
                        ? "Vencedor ativo indisponível"
                        : "Selecione uma licitação")
                  }
                />
                {selectedContractTender && !winningSupplier && (
                  <span className="text-xs text-rose-700">
                    O fornecedor vencedor não está ativo ou não pôde ser
                    carregado.
                  </span>
                )}
              </Field>
              <Field label="Número do contrato" required>
                <Input
                  value={contract.number || ""}
                  onChange={(e) =>
                    setContract({ ...contract, number: e.target.value })
                  }
                />
              </Field>
              <Field label="Valor (R$)" required>
                <Input
                  inputMode="decimal"
                  value={contract.value || ""}
                  onChange={(e) =>
                    setContract({
                      ...contract,
                      value: e.target.value.replace(",", "."),
                    })
                  }
                />
              </Field>
              <Field label="Descrição" required>
                <Textarea
                  value={contract.description || ""}
                  onChange={(e) =>
                    setContract({ ...contract, description: e.target.value })
                  }
                />
              </Field>
              <Field label="Situação">
                <Select
                  value={contract.status || "Ativo"}
                  onValueChange={(v) =>
                    setContract({
                      ...contract,
                      status: v as ContractInput["status"],
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {contractStatuses.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Data de assinatura" required>
                <Input
                  type="date"
                  value={contract.signatureDate || ""}
                  onChange={(e) =>
                    setContract({ ...contract, signatureDate: e.target.value })
                  }
                />
              </Field>
              <Field label="Início da vigência" required>
                <Input
                  type="date"
                  value={contract.startDate || ""}
                  onChange={(e) =>
                    setContract({ ...contract, startDate: e.target.value })
                  }
                />
              </Field>
              <Field label="Fim da vigência" required>
                <Input
                  type="date"
                  value={contract.endDate || ""}
                  onChange={(e) =>
                    setContract({ ...contract, endDate: e.target.value })
                  }
                />
              </Field>
              <Field label="Alerta de vencimento (dias)">
                <Input
                  type="number"
                  min="1"
                  max="180"
                  value={contract.alertDays ?? 30}
                  onChange={(e) =>
                    setContract({
                      ...contract,
                      alertDays: Number(e.target.value),
                    })
                  }
                />
              </Field>
            </div>
            {(tenderChoices.error || supplierOptions.error) && (
              <p role="alert" className="mt-3 text-sm text-rose-700">
                Não foi possível carregar as opções de licitação e vencedor.
                Feche e tente novamente.
              </p>
            )}
            <p role="alert" className="mt-3 text-sm text-rose-700">
              {error}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDialog(null)}>
                Cancelar
              </Button>
              <Button
                disabled={
                  busy ||
                  !contract.tenderId ||
                  !winningSupplier ||
                  contract.supplierId !== winningSupplier.id ||
                  !contract.number ||
                  !contract.value ||
                  !contract.description
                }
                onClick={() => void saveContract()}
              >
                {busy ? "Salvando…" : "Salvar contrato"}
              </Button>
            </div>
          </Panel>
        </div>
      )}
      {canManage && dialog === "contractEdit" && editingContract && (
        <div
          className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-contract-title"
        >
          <Panel className="max-h-[90vh] w-full max-w-2xl overflow-y-auto">
            <h2 id="edit-contract-title" className="mb-5 text-xl font-bold">
              Editar contrato {editingContract.number}
            </h2>
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-3 text-sm">
                <span className="block text-xs text-stone-500">
                  Licitação vinculada (imutável)
                </span>
                <Link
                  className="font-semibold text-blue-700 underline"
                  href={`/procurement/${editingContract.tenderId}`}
                >
                  {editingContract.tenderNumber}/{editingContract.tenderYear}
                </Link>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 text-sm">
                <span className="block text-xs text-stone-500">
                  Fornecedor (imutável)
                </span>
                <b>{editingContract.supplierName}</b>
              </div>
              <Field label="Número" required>
                <Input
                  value={contract.number || ""}
                  onChange={(e) =>
                    setContract({ ...contract, number: e.target.value })
                  }
                />
              </Field>
              <Field label="Valor (R$)" required>
                <Input
                  value={contract.value || ""}
                  onChange={(e) =>
                    setContract({
                      ...contract,
                      value: e.target.value.replace(",", "."),
                    })
                  }
                />
              </Field>
              <Field label="Descrição" required>
                <Textarea
                  value={contract.description || ""}
                  onChange={(e) =>
                    setContract({ ...contract, description: e.target.value })
                  }
                />
              </Field>
              <Field label="Situação">
                <Select
                  value={contract.status || "Ativo"}
                  onValueChange={(v) =>
                    setContract({
                      ...contract,
                      status: v as ContractInput["status"],
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {contractStatuses.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Data de assinatura">
                <Input
                  type="date"
                  value={contract.signatureDate || ""}
                  onChange={(e) =>
                    setContract({ ...contract, signatureDate: e.target.value })
                  }
                />
              </Field>
              <Field label="Início da vigência">
                <Input
                  type="date"
                  value={contract.startDate || ""}
                  onChange={(e) =>
                    setContract({ ...contract, startDate: e.target.value })
                  }
                />
              </Field>
              <Field label="Fim da vigência">
                <Input
                  type="date"
                  value={contract.endDate || ""}
                  onChange={(e) =>
                    setContract({ ...contract, endDate: e.target.value })
                  }
                />
              </Field>
              <Field label="Alerta de vencimento (dias)">
                <Input
                  type="number"
                  min="1"
                  max="180"
                  value={contract.alertDays ?? 30}
                  onChange={(e) =>
                    setContract({
                      ...contract,
                      alertDays: Number(e.target.value),
                    })
                  }
                />
              </Field>
              <div className="sm:col-span-2">
                <Field
                  label="Justificativa da alteração (inclua a razão de eventual prorrogação)"
                  required
                >
                  <Textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    minLength={5}
                  />
                </Field>
              </div>
            </div>
            <p role="alert" className="text-sm text-rose-700">
              {error}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDialog(null)}>
                Cancelar
              </Button>
              <Button
                disabled={
                  busy ||
                  reason.trim().length < 5 ||
                  !contract.number ||
                  !contract.description ||
                  !contract.value
                }
                onClick={() => void saveContract()}
              >
                {busy ? "Salvando…" : "Salvar alterações"}
              </Button>
            </div>
          </Panel>
        </div>
      )}
      {historySupplier && (
        <div
          className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="history-title"
        >
          <Panel className="max-h-[85vh] w-full max-w-2xl overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="history-title" className="text-xl font-bold">
                  Histórico de auditoria
                </h2>
                <p className="text-sm text-stone-600">{historySupplier}</p>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  setHistorySupplier("");
                  setHistory(null);
                  setHistoryError("");
                }}
              >
                Fechar
              </Button>
            </div>
            {historyError && (
              <p role="alert" className="mt-4 text-sm text-rose-700">
                {historyError}
              </p>
            )}
            <div className="mt-5">
              {history === null ? (
                <LoadingState />
              ) : (
                <Timeline events={history} admin />
              )}
            </div>
          </Panel>
        </div>
      )}
    </PageShell>
  );
}
