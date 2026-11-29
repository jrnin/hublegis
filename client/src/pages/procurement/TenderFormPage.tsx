import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FilePlus2,
  Save,
  Trash2,
} from "lucide-react";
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
  tenderInputSchema,
  tenderModalities,
  judgmentCriteria,
  tenderSectors,
  type TenderInput,
  type TenderDetail,
  type AttachmentInput,
  MAX_PROCUREMENT_FILE_BYTES,
  attachmentTypes,
} from "@shared/procurement";
import {
  A,
  ErrorState,
  ErrorText,
  Field,
  LoadingState,
  PageShell,
  Panel,
  localDate,
  moneyLabel,
  procurementRequest,
  todayLocal,
  invalidateProcurement,
  useMeta,
} from "./shared";

type DocDraft = { file: File; data: AttachmentInput };
const blank: TenderInput = {
  modality: tenderModalities[0],
  number: "",
  year: new Date().getFullYear(),
  administrativeProcess: "",
  description: "",
  judgmentCriterion: judgmentCriteria[0],
  estimatedValue: "",
  sectors: [],
  budgetSheet: "",
  budgetAllocation: "",
  publicationDate: todayLocal(),
  sessionDate: "",
  sessionTime: "",
  location: "",
};
const stages = [
  "Identificação",
  "Planejamento",
  "Publicação e sessão",
  "Revisão",
];
const stepFields: (keyof TenderInput)[][] = [
  ["modality", "number", "year", "administrativeProcess"],
  [
    "description",
    "judgmentCriterion",
    "estimatedValue",
    "sectors",
    "budgetSheet",
    "budgetAllocation",
  ],
  ["publicationDate", "sessionDate", "sessionTime", "location"],
  [],
];
const allowed = /\.(pdf|doc|docx|xls|xlsx|odt|png|jpe?g)$/i;
const MAX_TENDER_UPLOAD_BYTES = 50 * 1024 * 1024;

export default function TenderFormPage() {
  const params = useParams<{ id?: string }>();
  const id = params.id;
  const isEdit = Boolean(id && id !== "new");
  const [, setLocation] = useLocation();
  const meta = useMeta();
  const [values, setValues] = useState<TenderInput>(blank);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [docs, setDocs] = useState<DocDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [initial, setInitial] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [originalVersion, setOriginalVersion] = useState<number | null>(null);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    if (!isEdit || !id) return;
    let active = true;
    setInitial(false);
    setLoadError("");
    procurementRequest<TenderDetail>(`${A}/tenders/${id}`)
      .then((r) => {
        if (!active) return;
        const { tender } = r;
        const {
          id: _id,
          version: _v,
          status: _s,
          winnerSupplierId: _w,
          createdAt: _c,
          updatedAt: _u,
          ...fields
        } = tender;
        setValues(fields);
        setOriginalVersion(tender.version);
        setInitial(true);
      })
      .catch((e) => {
        if (!active) return;
        setLoadError(
          e instanceof Error
            ? e.message
            : "Não foi possível carregar o processo.",
        );
        setInitial(true);
      });
    return () => {
      active = false;
    };
  }, [id, isEdit]);
  const percent = completed
    ? 100
    : step === 0
      ? 0
      : step === 3
        ? 90
        : Math.round((step / 3) * 90);
  const setField = <K extends keyof TenderInput>(
    key: K,
    value: TenderInput[K],
  ) => setValues((v) => ({ ...v, [key]: value }));
  const validateStep = () => {
    const parsed = tenderInputSchema.safeParse(values);
    const next: Record<string, string> = {};
    if (!parsed.success) {
      parsed.error.issues.forEach((issue) => {
        const k = String(issue.path[0]);
        if (
          stepFields[step].includes(k as keyof TenderInput) ||
          ((k === "sessionTime" || k === "sessionDate") && step === 2)
        )
          next[k] = issue.message;
      });
    }
    setErrors(next);
    return !Object.keys(next).length;
  };
  const changeStep = (next: number) => {
    if (next > step && !validateStep()) return;
    setStep(Math.max(0, Math.min(3, next)));
    window.scrollTo(0, 0);
  };
  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const next = [...docs];
    for (const file of Array.from(files)) {
      if (next.length >= 10) {
        setError("É permitido anexar até 10 documentos por envio.");
        break;
      }
      if (file.size > MAX_PROCUREMENT_FILE_BYTES) {
        setError(`${file.name}: o limite por arquivo é 20 MB.`);
        continue;
      }
      if (
        next.reduce((sum, draft) => sum + draft.file.size, 0) + file.size >
        MAX_TENDER_UPLOAD_BYTES
      ) {
        setError(
          "O conjunto de documentos não pode ultrapassar 50 MB por cadastro.",
        );
        break;
      }
      if (!allowed.test(file.name)) {
        setError(`${file.name}: formato não aceito.`);
        continue;
      }
      next.push({
        file,
        data: {
          type: "Edital",
          documentDate: todayLocal(),
          description: "",
          contractId: "",
        },
      });
    }
    setDocs(next);
  };
  const submit = async () => {
    if (
      !isEdit &&
      docs.reduce((sum, draft) => sum + draft.file.size, 0) >
        MAX_TENDER_UPLOAD_BYTES
    ) {
      setError(
        "O conjunto de documentos não pode ultrapassar 50 MB por cadastro.",
      );
      setStep(2);
      return;
    }
    const parsed = tenderInputSchema.safeParse(values);
    if (!parsed.success) {
      const all: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (all[String(i.path[0])] = i.message));
      setErrors(all);
      setError("Revise os campos obrigatórios antes de concluir.");
      setStep(0);
      return;
    }
    if (isEdit && reason.trim().length < 5) {
      setError("Informe uma justificativa com pelo menos 5 caracteres.");
      return;
    }
    if (isEdit && originalVersion === null) {
      setError(
        "A versão original do processo não está disponível. Recarregue antes de editar.",
      );
      return;
    }
    setSaving(true);
    setError("");
    try {
      let result: TenderDetail;
      if (isEdit) {
        result = await procurementRequest<TenderDetail>(
          `${A}/tenders/${id}`,
          "PUT",
          { ...parsed.data, version: originalVersion, reason: reason.trim() },
        );
      } else if (docs.length) {
        const form = new FormData();
        form.set("data", JSON.stringify(parsed.data));
        form.set("documents", JSON.stringify(docs.map((d) => d.data)));
        docs.forEach((d) => form.append("files", d.file));
        result = await procurementRequest<TenderDetail>(
          `${A}/tenders`,
          "POST",
          form,
        );
      } else
        result = await procurementRequest<TenderDetail>(
          `${A}/tenders`,
          "POST",
          parsed.data,
        );
      await invalidateProcurement();
      setCompleted(true);
      setTimeout(() => setLocation(`/procurement/${result.tender.id}`), 450);
    } catch (e) {
      const message =
        e instanceof Error
          ? e.message
          : "Não foi possível salvar. Atualize os dados e tente novamente.";
      setError(
        /409|conflito|vers[aã]o|alterad|atualiz|outro usuário/i.test(message)
          ? `${message} Recarregue o processo para revisar a versão atual antes de tentar novamente.`
          : message,
      );
    } finally {
      setSaving(false);
    }
  };
  const inputClass = "bg-white border-slate-300";
  if (meta.isLoading)
    return (
      <PageShell title={isEdit ? "Editar licitação" : "Nova licitação"} tone="neutral">
        <LoadingState />
      </PageShell>
    );
  if (meta.error)
    return (
      <PageShell title="Permissão indisponível" tone="neutral">
        <ErrorState error={meta.error} retry={() => void meta.refetch()} />
      </PageShell>
    );
  if (!meta.data?.canManage)
    return (
      <PageShell
        title={isEdit ? "Editar licitação" : "Nova licitação"}
        tone="neutral"
        intro="Este perfil pode consultar os processos, mas não possui permissão para alterar dados."
      >
        <Panel>
          <h2 className="font-bold text-slate-900">Acesso somente leitura</h2>
          <p className="mt-2 text-sm text-stone-600">
            O cadastro e a edição de licitações estão disponíveis somente para
            administradores.
          </p>
          <Link
            href="/procurement"
            className="mt-4 inline-flex text-sm font-semibold text-blue-700 underline"
          >
            Voltar ao módulo
          </Link>
        </Panel>
      </PageShell>
    );
  return (
    <PageShell
      title={isEdit ? "Editar licitação" : "Nova licitação"}
      tone="neutral"
      intro="Cadastre o processo em etapas. Seus dados e documentos permanecem no formulário ao navegar entre as etapas."
      actions={
        <Link
          href="/procurement"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao módulo
        </Link>
      }
    >
      <Panel>
        <div className="mb-6">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-bold text-slate-800">
              {isEdit
                ? "Edição do processo"
                : `Etapa ${step + 1} de ${stages.length}`}
            </span>
            <span className="font-mono text-sm text-slate-600">{`${percent}%`}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-blue-600 transition-all"
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {stages.map((s, i) => (
              <button
                type="button"
                key={s}
                onClick={() => i <= step && setStep(i)}
                className={`text-left text-xs ${i === step ? "font-bold text-blue-700" : "text-slate-500"}`}
              >
                <span className="mr-1 inline-grid h-5 w-5 place-items-center rounded-full border">
                  {i < step ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                {s}
              </button>
            ))}
          </div>
        </div>
        {isEdit && loadError ? (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-4"
          >
            <h2 className="font-bold text-rose-900">
              Não foi possível carregar esta licitação
            </h2>
            <p className="mt-1 text-sm text-rose-800">{loadError}</p>
            <Button
              className="mt-3"
              variant="outline"
              onClick={() => window.location.reload()}
            >
              Recarregar página
            </Button>
          </div>
        ) : !initial && isEdit ? (
          <LoadingState />
        ) : (
          <form onSubmit={(e) => e.preventDefault()} className="space-y-5">
            {step === 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Modalidade" required>
                  <Select
                    value={values.modality}
                    onValueChange={(v) =>
                      setField("modality", v as TenderInput["modality"])
                    }
                  >
                    <SelectTrigger className={inputClass}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {tenderModalities.map((v) => (
                        <SelectItem key={v} value={v}>
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field
                  label="Número da licitação"
                  required
                  error={errors.number}
                >
                  <Input
                    className={inputClass}
                    value={values.number}
                    maxLength={60}
                    onChange={(e) => setField("number", e.target.value)}
                  />
                </Field>
                <Field label="Ano" required error={errors.year}>
                  <Input
                    className={inputClass}
                    type="number"
                    min="1900"
                    max="2200"
                    value={values.year}
                    onChange={(e) => setField("year", Number(e.target.value))}
                  />
                </Field>
                <Field
                  label="Processo administrativo"
                  required
                  error={errors.administrativeProcess}
                >
                  <Input
                    className={inputClass}
                    value={values.administrativeProcess}
                    onChange={(e) =>
                      setField("administrativeProcess", e.target.value)
                    }
                  />
                </Field>
              </div>
            )}
            {step === 1 && (
              <div className="space-y-4">
                <Field
                  label="Objeto / descrição"
                  required
                  error={errors.description}
                >
                  <Textarea
                    rows={5}
                    maxLength={20000}
                    className={inputClass}
                    value={values.description}
                    onChange={(e) => setField("description", e.target.value)}
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Critério de julgamento" required>
                    <Select
                      value={values.judgmentCriterion}
                      onValueChange={(v) =>
                        setField(
                          "judgmentCriterion",
                          v as TenderInput["judgmentCriterion"],
                        )
                      }
                    >
                      <SelectTrigger className={inputClass}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {judgmentCriteria.map((v) => (
                          <SelectItem key={v} value={v}>
                            {v}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field
                    label="Valor estimado (R$)"
                    required
                    error={errors.estimatedValue}
                  >
                    <Input
                      inputMode="decimal"
                      className={inputClass}
                      value={values.estimatedValue}
                      placeholder="0,00"
                      onChange={(e) =>
                        setField(
                          "estimatedValue",
                          e.target.value
                            .replace(",", ".")
                            .replace(/[^\d.]/g, ""),
                        )
                      }
                    />
                    <span className="text-xs text-stone-500">
                      Use vírgula ou ponto; armazenado como decimal.
                    </span>
                  </Field>
                </div>
                <Field
                  label="Setores atendidos"
                  required
                  error={errors.sectors}
                >
                  <div className="flex flex-wrap gap-2">
                    {tenderSectors.map((s) => (
                      <label
                        key={s}
                        className={`cursor-pointer rounded-full border px-4 py-2 text-sm ${values.sectors.includes(s) ? "border-blue-300 bg-blue-50 text-blue-800" : "border-slate-300"}`}
                      >
                        <input
                          className="sr-only"
                          type="checkbox"
                          checked={values.sectors.includes(s)}
                          onChange={(e) =>
                            setField(
                              "sectors",
                              e.target.checked
                                ? [...values.sectors, s]
                                : values.sectors.filter((v) => v !== s),
                            )
                          }
                        />
                        {s}
                      </label>
                    ))}
                  </div>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Ficha orçamentária">
                    <Input
                      className={inputClass}
                      value={values.budgetSheet}
                      onChange={(e) => setField("budgetSheet", e.target.value)}
                    />
                  </Field>
                  <Field label="Dotação orçamentária">
                    <Input
                      className={inputClass}
                      value={values.budgetAllocation}
                      onChange={(e) =>
                        setField("budgetAllocation", e.target.value)
                      }
                    />
                  </Field>
                </div>
              </div>
            )}
            {step === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Data de publicação"
                  required
                  error={errors.publicationDate}
                >
                  <Input
                    className={inputClass}
                    type="date"
                    value={values.publicationDate}
                    onChange={(e) =>
                      setField("publicationDate", e.target.value)
                    }
                  />
                </Field>
                <Field label="Data da sessão" error={errors.sessionDate}>
                  <Input
                    className={inputClass}
                    type="date"
                    value={values.sessionDate}
                    onChange={(e) => setField("sessionDate", e.target.value)}
                  />
                </Field>
                <Field label="Horário da sessão" error={errors.sessionTime}>
                  <Input
                    className={inputClass}
                    type="time"
                    value={values.sessionTime}
                    onChange={(e) => setField("sessionTime", e.target.value)}
                  />
                </Field>
                <Field
                  label="Local de realização"
                  required
                  error={errors.location}
                >
                  <Textarea
                    rows={3}
                    className={inputClass}
                    value={values.location}
                    onChange={(e) => setField("location", e.target.value)}
                  />
                </Field>
                {!isEdit && (
                  <div className="sm:col-span-2">
                    <Field label="Documentos iniciais">
                      <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-sm">
                        <FilePlus2 className="h-5 w-5 text-blue-700" />
                        Selecionar documentos (até 10 arquivos, 20 MB cada)
                        <input
                          type="file"
                          multiple
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.odt,.png,.jpg,.jpeg"
                          className="sr-only"
                          onChange={(e) => addFiles(e.target.files)}
                        />
                      </label>
                      <p className="mt-1 text-xs text-stone-500">
                        Limite total de 50 MB por envio. Cada arquivo terá tipo,
                        data e descrição editáveis. O processo só será criado
                        após persistência integral dos anexos.
                      </p>
                      {docs.map((d, i) => (
                        <div
                          key={`${d.file.name}-${i}`}
                          className="mt-3 grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_150px_150px_auto]"
                        >
                          <span className="truncate self-center text-sm font-medium">
                            {d.file.name}
                          </span>
                          <select
                            aria-label={`Tipo do documento ${i + 1}`}
                            className="rounded-md border p-2 text-sm"
                            value={d.data.type}
                            onChange={(e) =>
                              setDocs((old) =>
                                old.map((x, j) =>
                                  j === i
                                    ? {
                                        ...x,
                                        data: {
                                          ...x.data,
                                          type: e.target
                                            .value as AttachmentInput["type"],
                                        },
                                      }
                                    : x,
                                ),
                              )
                            }
                          >
                            {attachmentTypes.map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                          </select>
                          <Input
                            aria-label={`Data do documento ${i + 1}`}
                            type="date"
                            value={d.data.documentDate}
                            onChange={(e) =>
                              setDocs((old) =>
                                old.map((x, j) =>
                                  j === i
                                    ? {
                                        ...x,
                                        data: {
                                          ...x.data,
                                          documentDate: e.target.value,
                                        },
                                      }
                                    : x,
                                ),
                              )
                            }
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            aria-label={`Remover ${d.file.name}`}
                            onClick={() =>
                              setDocs((old) => old.filter((_, j) => j !== i))
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                          <Input
                            className="sm:col-span-4"
                            aria-label={`Descrição do documento ${i + 1}`}
                            placeholder="Descrição opcional"
                            value={d.data.description}
                            onChange={(e) =>
                              setDocs((old) =>
                                old.map((x, j) =>
                                  j === i
                                    ? {
                                        ...x,
                                        data: {
                                          ...x.data,
                                          description: e.target.value,
                                        },
                                      }
                                    : x,
                                ),
                              )
                            }
                          />
                        </div>
                      ))}
                    </Field>
                  </div>
                )}
              </div>
            )}
            {step === 3 && (
              <div className="space-y-4">
                <h2 className="text-xl font-bold text-slate-900">
                  Revisão final
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    ["Modalidade", values.modality],
                    ["Número / ano", `${values.number} / ${values.year}`],
                    ["Processo administrativo", values.administrativeProcess],
                    ["Critério", values.judgmentCriterion],
                    ["Valor estimado", moneyLabel(values.estimatedValue)],
                    ["Setores", values.sectors.join(", ")],
                    ["Publicação", localDate(values.publicationDate)],
                    [
                      "Sessão",
                      values.sessionDate
                        ? `${localDate(values.sessionDate)} às ${values.sessionTime}`
                        : "Não informada",
                    ],
                    ["Local", values.location],
                    ["Documentos", `${docs.length} arquivo(s)`],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-slate-50 p-3">
                      <div className="text-xs uppercase tracking-wide text-stone-500">
                        {k}
                      </div>
                      <div className="mt-1 font-semibold">{v || "—"}</div>
                    </div>
                  ))}
                </div>
                {isEdit ? (
                  <Field label="Justificativa da alteração" required>
                    <Textarea
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Mínimo de 5 caracteres"
                    />
                  </Field>
                ) : (
                  <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                    Ao concluir, o processo será registrado com status “Em
                    andamento”.
                  </p>
                )}
              </div>
            )}
            <ErrorText error={error} />
            <div className="flex flex-wrap justify-between gap-3 border-t pt-5">
              {step > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(step - 1)}
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Voltar
                </Button>
              ) : (
                <span />
              )}
              {step < 3 ? (
                <Button type="button" onClick={() => changeStep(step + 1)}>
                  Avançar
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={
                    saving || completed || (isEdit && reason.trim().length < 5)
                  }
                  onClick={submit}
                >
                  <Save className="mr-2 h-4 w-4" />
                  {saving
                    ? "Salvando…"
                    : completed
                      ? "Cadastro concluído"
                      : isEdit
                        ? "Salvar alterações"
                        : "Concluir cadastro"}
                </Button>
              )}
            </div>
          </form>
        )}
      </Panel>
    </PageShell>
  );
}
