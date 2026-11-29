import { useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowLeft, FilePlus2, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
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
import {
  type AttachmentInput,
  type ProcurementAttachment,
  type ProcurementList,
  type Supplier,
  type TenderDetail,
  tenderStatuses,
  attachmentTypes,
  awardStatuses,
  MAX_PROCUREMENT_FILE_BYTES,
} from "@shared/procurement";
import {
  A,
  Disclosure,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  PageShell,
  Panel,
  ReasonDialog,
  StatusBadge,
  Timeline,
  attachmentDownload,
  localDate,
  moneyLabel,
  procurementRequest,
  useMeta,
  useProcurementData,
  invalidateProcurement,
} from "./shared";

export default function TenderDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const detail = useProcurementData<TenderDetail>(`${A}/tenders/${id}`);
  const meta = useMeta();
  const suppliers = useProcurementData<ProcurementList<Supplier>>(
    `${A}/suppliers?page=1&pageSize=200`,
  );
  const [dialog, setDialog] = useState<
    "status" | "winner" | "withdraw" | "attachment" | "editAttachment" | "delete" | null
  >(null);
  const [status, setStatus] = useState("");
  const [winner, setWinner] = useState("");
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [editing, setEditing] = useState<ProcurementAttachment | null>(null);
  const [attachment, setAttachment] = useState<AttachmentInput>({
    type: "Edital",
    documentDate: new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
    }).format(new Date()),
    description: "",
    contractId: "",
  });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const tender = detail.data?.tender;
  const canManage = meta.data?.canManage === true;
  const canAwardRole = meta.data?.canAward === true;
  const close = () => {
    setDialog(null);
    setReason("");
    setActionError("");
    setFile(null);
    setEditing(null);
  };
  const updateStatus = async (r: string) => {
    if (!tender) return;
    await procurementRequest(`${A}/tenders/${id}/status`, "PATCH", {
      status,
      version: tender.version,
      reason: r,
    });
    await invalidateProcurement();
    close();
  };
  const setWinnerAction = async (r: string) => {
    if (!tender) return;
    await procurementRequest(`${A}/tenders/${id}/winner`, "PUT", {
      supplierId: winner,
      version: tender.version,
      reason: r,
    });
    await invalidateProcurement();
    close();
  };
  const upload = async () => {
    if (!file) return;
    if (file.size > MAX_PROCUREMENT_FILE_BYTES) {
      setActionError("O arquivo deve ter no máximo 20 MB.");
      return;
    }
    setBusy(true);
    setActionError("");
    try {
      const fd = new FormData();
      fd.set("data", JSON.stringify(attachment));
      fd.set("file", file);
      await procurementRequest(`${A}/tenders/${id}/attachments`, "POST", fd);
      await invalidateProcurement();
      close();
    } catch (e) {
      setActionError(
        e instanceof Error ? e.message : "Não foi possível anexar o arquivo.",
      );
    } finally {
      setBusy(false);
    }
  };
  const editAttachment = async (r: string) => {
    if (!editing) return;
    setBusy(true);
    setActionError("");
    try {
      await procurementRequest(`${A}/attachments/${editing.id}`, "PUT", {
        ...attachment,
        version: editing.version,
        reason: r,
      });
      await invalidateProcurement();
      close();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Não foi possível atualizar o documento.");
    } finally {
      setBusy(false);
    }
  };
  const withdraw = async (r: string) => {
    if (!editing) return;
    await procurementRequest(
      `${A}/attachments/${editing.id}/withdraw`,
      "POST",
      { version: editing.version, reason: r },
    );
    await invalidateProcurement();
    close();
  };
  const deleteTender = async (r: string) => {
    if (!tender) return;
    await procurementRequest(`${A}/tenders/${id}`, "DELETE", {
      version: tender.version,
      reason: r,
    });
    await invalidateProcurement();
    close();
    setLocation("/procurement");
  };
  if (detail.isLoading || meta.isLoading)
    return (
      <PageShell title="Processo licitatório">
        <LoadingState />
      </PageShell>
    );
  if (meta.error)
    return (
      <PageShell title="Processo licitatório">
        <ErrorState
          error={meta.error}
          retry={() => {
            void meta.refetch();
            void detail.refetch();
          }}
        />
      </PageShell>
    );
  if (detail.error || !detail.data)
    return (
      <PageShell title="Processo licitatório">
        <ErrorState
          error={detail.error ?? new Error("Processo não encontrado.")}
          retry={() => void detail.refetch()}
        />
      </PageShell>
    );
  const d = detail.data;
  const hasLinkedContract = d.contracts.length > 0;
  const canAward =
    canAwardRole &&
    awardStatuses.includes(tender!.status) &&
    (!d.contracts.length || !d.winner);
  const sections = [
    ["Modalidade", tender!.modality],
    ["Número / exercício", `${tender!.number} / ${tender!.year}`],
    ["Processo administrativo", tender!.administrativeProcess],
    ["Critério de julgamento", tender!.judgmentCriterion],
    ["Valor estimado", moneyLabel(tender!.estimatedValue)],
    ["Setores", tender!.sectors.join(", ")],
    ["Ficha", tender!.budgetSheet || "Não informada"],
    ["Dotação orçamentária", tender!.budgetAllocation || "Não informada"],
    ["Publicação", localDate(tender!.publicationDate)],
    [
      "Sessão",
      tender!.sessionDate
        ? `${localDate(tender!.sessionDate)} às ${tender!.sessionTime}`
        : "Não informada",
    ],
    ["Local", tender!.location],
  ];
  const groups = attachmentTypes
    .map((type) => ({
      type,
      files: d.attachments
        .filter((a) => a.type === type)
        .sort(
          (a, b) =>
            a.documentDate.localeCompare(b.documentDate) ||
            a.createdAt.localeCompare(b.createdAt),
        ),
    }))
    .filter((g) => g.files.length);
  return (
    <PageShell
      title={`${tender!.modality} ${tender!.number}/${tender!.year}`}
      intro={tender!.description}
      actions={
        <div className="flex flex-wrap gap-3">
          <Link
            href="/procurement"
            className="inline-flex items-center gap-2 text-sm font-semibold text-white underline-offset-4 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Módulo
          </Link>
          {canManage && tender!.winnerSupplierId && (
            <Link
              href={`/procurement?tab=contracts&newContract=1&tenderId=${id}`}
              className="inline-flex items-center gap-2 rounded-md bg-[#f2c94c] px-3 py-2 text-sm font-bold text-[#252525]"
            >
              <Plus className="h-4 w-4" />
              Vincular contrato
            </Link>
          )}
        </div>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#5a765f]">
                  Situação do processo
                </p>
                <div className="mt-2">
                  <StatusBadge value={tender!.status} />
                </div>
              </div>
              {canManage && (
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/procurement/${id}/edit`}
                    className="inline-flex items-center rounded-md border px-3 py-2 text-sm font-semibold text-[#24553a]"
                  >
                    <Pencil className="mr-2 h-4 w-4" />
                    Editar dados
                  </Link>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setStatus(tender!.status);
                      setDialog("status");
                    }}
                  >
                    Alterar status
                  </Button>
                  <Button
                    variant="outline"
                    className="border-rose-300 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                    disabled={hasLinkedContract}
                    aria-describedby={hasLinkedContract ? "tender-delete-disabled-reason" : undefined}
                    onClick={() => setDialog("delete")}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Excluir licitação
                  </Button>
                </div>
              )}
            </div>
            {canManage && hasLinkedContract && (
              <p
                id="tender-delete-disabled-reason"
                role="status"
                className="mt-3 text-sm font-medium text-amber-800"
              >
                A exclusão está indisponível porque esta licitação possui contrato vinculado.
              </p>
            )}
            <dl className="mt-6 grid gap-3 sm:grid-cols-2">
              {sections.map(([label, value]) => (
                <div className="rounded-lg bg-[#f4f8f3] p-3" key={label}>
                  <dt className="text-xs font-medium text-stone-500">
                    {label}
                  </dt>
                  <dd className="mt-1 break-words text-sm font-semibold text-[#294538]">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-[#163f2d]">
                  Fornecedor vencedor
                </h2>
                <p className="text-sm text-stone-600">
                  Identificação pública da adjudicação.
                </p>
              </div>
              {canAward && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setWinner(tender!.winnerSupplierId || "");
                    setDialog("winner");
                  }}
                >
                  <ShieldCheck className="mr-2 h-4 w-4" />
                  {d.winner ? "Alterar vencedor" : "Registrar vencedor"}
                </Button>
              )}
            </div>
            {d.winner ? (
              <div className="mt-4 rounded-lg border border-[#dce7dd] bg-[#f7faf6] p-4">
                <h3 className="font-bold text-[#244533]">{d.winner.name}</h3>
                <p className="text-sm text-stone-600">
                  {d.winner.tradeName || "—"} · {d.winner.documentType}{" "}
                  {d.winner.document}
                </p>
              </div>
            ) : (
              <p className="mt-4 text-sm text-stone-600">
                Nenhum vencedor publicado.
              </p>
            )}
          </Panel>
          <Panel>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-[#163f2d]">
                  Documentos do processo
                </h2>
                <p className="text-sm text-stone-600">
                  Documentos vigentes e registros retirados permanecem
                  rastreáveis.
                </p>
              </div>
              {canManage && (
                <Button
                  onClick={() => {
                    setAttachment({
                      type: "Edital",
                      documentDate: new Intl.DateTimeFormat("en-CA", {
                        timeZone: "America/Sao_Paulo",
                      }).format(new Date()),
                      description: "",
                      contractId: "",
                    });
                    setDialog("attachment");
                  }}
                >
                  <FilePlus2 className="mr-2 h-4 w-4" />
                  Adicionar documento
                </Button>
              )}
            </div>
            {groups.length ? (
              <div className="mt-5 space-y-4">
                {groups.map((g) => (
                  <div key={g.type}>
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
                              className="font-semibold text-[#0B663C] underline-offset-4 hover:underline"
                            >
                              {f.fileName}
                            </a>
                            <p className="text-xs text-stone-500">
                              Documento de {localDate(f.documentDate)} ·
                              incluído em {localDate(f.createdAt)}
                              {f.description ? ` · ${f.description}` : ""}
                            </p>
                            {f.withdrawnAt && (
                              <p className="mt-1 text-xs font-semibold text-rose-700">
                                Retirado em {localDate(f.withdrawnAt)} —{" "}
                                {f.withdrawalReason}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {f.withdrawnAt ? (
                              <StatusBadge value="Retirado" />
                            ) : (
                              <StatusBadge value={f.type} />
                            )}
                            {canManage && !f.withdrawnAt && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setEditing(f);
                                    setAttachment({
                                      type: f.type,
                                      documentDate: f.documentDate,
                                      description: f.description,
                                      contractId: f.contractId,
                                    });
                                    setDialog("editAttachment");
                                  }}
                                >
                                  Editar
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setEditing(f);
                                    setDialog("withdraw");
                                  }}
                                >
                                  Retirar
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-5">
                <EmptyState
                  title="Nenhum documento anexado"
                  detail="Os documentos oficiais serão exibidos nesta seção."
                />
              </div>
            )}
          </Panel>
          <Panel>
            <h2 className="mb-5 text-xl font-bold text-[#163f2d]">
              {canManage ? "Histórico de auditoria" : "Histórico do processo"}
            </h2>
            <Timeline
              events={d.timeline}
              admin={canManage}
              attachments={d.attachments}
            />
          </Panel>
        </div>
        <aside className="space-y-5">
          <Panel>
            <h2 className="text-lg font-bold text-[#163f2d]">
              Contratos vinculados
            </h2>
            {d.contracts.length ? (
              <div className="mt-4 space-y-3">
                {d.contracts.map((c) => (
                  <article key={c.id} className="rounded-lg bg-[#f4f8f3] p-3">
                    <div className="flex justify-between gap-2">
                      <b>{c.number}</b>
                      <StatusBadge value={c.validity} />
                    </div>
                    <p className="mt-2 text-sm">{c.supplierName}</p>
                    <p className="mt-1 text-sm text-stone-600">
                      {moneyLabel(c.value)}
                    </p>
                    <p className="mt-1 text-xs text-stone-500">
                      {localDate(c.startDate)} – {localDate(c.endDate)}
                    </p>
                    <p className="mt-2 text-xs text-stone-600">
                      {c.daysRemaining < 0
                        ? `${Math.abs(c.daysRemaining)} dias vencido`
                        : `${c.daysRemaining} dias restantes`}
                    </p>
                  </article>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-stone-600">
                Nenhum contrato relacionado até o momento.
              </p>
            )}
            {canManage && (
              <Link
                href="/procurement?tab=contracts"
                className="mt-4 inline-flex items-center text-sm font-semibold text-[#0B663C] underline"
              >
                <Plus className="mr-1 h-4 w-4" />
                Gerenciar contratos
              </Link>
            )}
          </Panel>
          <Panel>
            <p className="text-xs font-bold uppercase tracking-widest text-[#55715b]">
              Transparência
            </p>
            <p className="mt-2 text-sm leading-6 text-stone-600">
              O processo, seus documentos e as movimentações são consultáveis
              publicamente.
            </p>
            <a
              className="mt-3 inline-block text-sm font-semibold text-[#0B663C] underline"
              href={`/licitacoes/${id}`}
            >
              Ver página pública
            </a>
          </Panel>
        </aside>
      </div>
      {dialog === "status" && (
        <div
          className="fixed inset-0 z-[100] grid place-items-center bg-[#10251b]/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="status-dialog-title"
        >
          <div className="w-full max-w-md rounded-xl bg-[#fffefa] p-6">
            <h2 id="status-dialog-title" className="mb-4 text-xl font-bold">
              Alterar situação
            </h2>
            <Field label="Novo status">
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="z-[110]">
                  {tenderStatuses.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <ReasonDialog
              inline
              title="Confirmar alteração de status"
              onConfirm={updateStatus}
              onCancel={close}
            />
          </div>
        </div>
      )}
      {dialog === "delete" && (
        <div
          className="fixed inset-0 z-[100] grid place-items-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-tender-dialog-title"
        >
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl">
            <h2 id="delete-tender-dialog-title" className="text-xl font-bold text-slate-900">
              Excluir licitação
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              O processo será retirado das listagens administrativas e públicas. O registro e o histórico de auditoria serão preservados.
              Processos com contratos vinculados não podem ser excluídos.
            </p>
            <ReasonDialog
              inline
              title="Confirme a exclusão"
              confirmLabel="Confirmar exclusão"
              reasonLabel="Justificativa da exclusão"
              destructive
              onConfirm={deleteTender}
              onCancel={close}
            />
          </div>
        </div>
      )}
      {dialog === "winner" && (
        <div
          className="fixed inset-0 z-[100] grid place-items-center bg-[#10251b]/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="winner-dialog-title"
        >
          <div className="w-full max-w-md rounded-xl bg-[#fffefa] p-6">
            <h2 id="winner-dialog-title" className="mb-4 text-xl font-bold">
              Fornecedor vencedor
            </h2>
            {!canAward && (
              <p className="mb-3 text-sm text-amber-800">
                Vencedor disponível após status Adjudicada, Homologada ou
                Concluída.
              </p>
            )}
            <Field label="Fornecedor ativo" required>
              <Select value={winner} onValueChange={setWinner}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {(suppliers.data?.items ?? [])
                    .filter((s) => s.active)
                    .map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>
            <ReasonDialog
              inline
              title="Confirmar fornecedor vencedor"
              onConfirm={setWinnerAction}
              onCancel={close}
            />
          </div>
        </div>
      )}
      {(dialog === "attachment" || dialog === "editAttachment") && (
        <div
          className="fixed inset-0 z-[100] grid place-items-center bg-[#10251b]/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="attachment-dialog-title"
        >
          <Panel className="w-full max-w-xl">
            <h2 id="attachment-dialog-title" className="mb-4 text-xl font-bold">
              {dialog === "attachment"
                ? "Adicionar documento"
                : "Editar documento"}
            </h2>
            {dialog === "attachment" && (
              <Field label="Arquivo" required>
                <Input
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.odt,.png,.jpg,.jpeg"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
                <span className="text-xs text-stone-500">
                  Até 20 MB. PDF, DOC, DOCX, XLS, XLSX, ODT, PNG ou JPG.
                </span>
              </Field>
            )}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Tipo" required>
                <Select
                  value={attachment.type}
                  onValueChange={(v) =>
                    setAttachment({
                      ...attachment,
                      type: v as AttachmentInput["type"],
                      contractId: v === "Aditivo" ? attachment.contractId : "",
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {attachmentTypes.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {attachment.type === "Aditivo" && (
                <Field label="Contrato vinculado" required>
                  <Select
                    value={attachment.contractId || ""}
                    onValueChange={(v) =>
                      setAttachment({ ...attachment, contractId: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o contrato deste processo" />
                    </SelectTrigger>
                    <SelectContent>
                      {d.contracts.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.number} — {c.supplierName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!d.contracts.length && (
                    <span className="text-xs text-amber-800">
                      Este processo ainda não possui contrato vinculado.
                    </span>
                  )}
                </Field>
              )}
              <Field label="Data do documento" required>
                <Input
                  type="date"
                  value={attachment.documentDate}
                  onChange={(e) =>
                    setAttachment({
                      ...attachment,
                      documentDate: e.target.value,
                    })
                  }
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Descrição">
                  <Textarea
                    value={attachment.description}
                    onChange={(e) =>
                      setAttachment({
                        ...attachment,
                        description: e.target.value,
                      })
                    }
                  />
                </Field>
              </div>
            </div>
            {dialog === "editAttachment" && (
              <Field label="Justificativa" required>
                <Textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
            )}
            <p className="mt-3 text-sm text-rose-700">{actionError}</p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={close}>
                Cancelar
              </Button>
              <Button
                disabled={
                  busy ||
                  (dialog === "attachment" && !file) ||
                  (dialog === "attachment" &&
                    attachment.type === "Aditivo" &&
                    !attachment.contractId) ||
                  (dialog === "editAttachment" && reason.trim().length < 5)
                }
                onClick={() =>
                  dialog === "attachment"
                    ? void upload()
                    : void editAttachment(reason)
                }
              >
                {busy ? "Salvando…" : "Salvar documento"}
              </Button>
            </div>
          </Panel>
        </div>
      )}
      {dialog === "withdraw" && editing && (
        <ReasonDialog
          title={`Retirar documento “${editing.fileName}”`}
          onConfirm={withdraw}
          onCancel={close}
        />
      )}
    </PageShell>
  );
}
