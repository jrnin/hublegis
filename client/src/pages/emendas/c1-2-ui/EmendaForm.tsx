import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useParams } from "wouter";
import { Save, LockKeyhole } from "lucide-react";
import { defaultDraftService, DraftServiceUnavailableError } from "./service";
import type { DraftDetail, DraftForm as DraftFormData, DraftFormState, DraftReferences, DraftService } from "./types";
import { BackLink, BlockedNotice, ErrorNotice, PageFrame, PageHeader } from "./shared";
import { isValidExactDecimal } from "./viewModel";
import { EmendaFormFields } from "./EmendaFormFields";

const emptyForm: DraftFormState = {
  exerciseYear: 0, number: "", authorIds: [], description: "", justification: "",
  proposedAmount: "", currency: "", fractionDigits: 0,
  recipient: { kind: "", displayName: "" }, applicationArea: "", destinationObject: "",
};

function toForm(record: DraftDetail["record"]): DraftFormState {
  const negative = record.proposedAmount.amountMinorUnits < 0;
  const digits = String(Math.abs(record.proposedAmount.amountMinorUnits))
    .padStart(record.proposedAmount.fractionDigits + 1, "0");
  const splitAt = record.proposedAmount.fractionDigits === 0
    ? digits.length
    : digits.length - record.proposedAmount.fractionDigits;
  const proposedAmount = `${negative ? "-" : ""}${digits.slice(0, splitAt)}${record.proposedAmount.fractionDigits ? `.${digits.slice(splitAt)}` : ""}`;
  return {
    exerciseYear: record.exerciseYear, number: record.number, authorIds: [...record.authorIds],
    description: record.description, justification: record.justification, proposedAmount,
    currency: record.proposedAmount.currency, fractionDigits: record.proposedAmount.fractionDigits,
    recipient: { kind: record.recipient.kind, displayName: record.recipient.displayName, ...(record.recipient.externalReference ? { externalReference: record.recipient.externalReference } : {}) },
    applicationArea: record.applicationArea, destinationObject: record.destinationObject,
  };
}

export function EmendaForm({ service = defaultDraftService, recordId }: { service?: DraftService; recordId?: string }) {
  const params = useParams<{ id?: string }>();
  const id = recordId ?? params.id;
  const isEdit = Boolean(id && id !== "new");
  const [, setLocation] = useLocation();
  const [form, setForm] = useState<DraftFormState>(emptyForm);
  const [references, setReferences] = useState<DraftReferences | null>(null);
  const [version, setVersion] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [editable, setEditable] = useState(false);
  const [validation, setValidation] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError(""); setBlocked(false);
      try {
        const refs = await service.references();
        let detail: DraftDetail | null = null;
        if (isEdit && id) detail = await service.detail(id);
        if (!active) return;
        setReferences(refs);
        if (detail) {
          setForm(toForm(detail.record)); setVersion(detail.record.version);
          const canEdit = detail.record.status === "elaboration";
          setEditable(canEdit);
          if (!canEdit) setError("Esta emenda não está em elaboração. A edição só é permitida quando a situação é exatamente “Em elaboração”.");
        } else setEditable(true);
      } catch (caught) {
        if (!active) return;
        setReferences(null); setEditable(false);
        const message = caught instanceof Error ? caught.message : "Acesso institucional indisponível.";
        setBlocked(caught instanceof DraftServiceUnavailableError); setError(message);
      } finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, [service, isEdit, id]);

  const update = <K extends keyof DraftFormState>(key: K, value: DraftFormState[K]) => setForm((current) => ({ ...current, [key]: value }));
  const referenceReady = Boolean(
    references?.organization.id &&
    references.municipality.id &&
    references.exercises.length &&
    references.authors.length &&
    references.units.length &&
    references.currencies.length,
  );
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setValidation(""); setError("");
    if (!references || !referenceReady || !editable) return;
    const currencyReference = references.currencies.find((currency) =>
      currency.code === form.currency && currency.fractionDigits === form.fractionDigits,
    );
    const unitReference = references.units.find((unit) =>
      unit.id === form.recipient.externalReference ||
      (unit.externalReference && unit.externalReference === form.recipient.externalReference),
    );
    if (!Number.isInteger(form.exerciseYear) ||
        !references.exercises.some((exercise) => exercise.year === form.exerciseYear) ||
        !form.number.trim() ||
        form.authorIds.length < 1 ||
        form.authorIds.some((id) => !references.authors.some((author) => author.id === id)) ||
        !form.description.trim() || !form.justification.trim() ||
        !form.proposedAmount.trim() || !currencyReference ||
        !form.recipient.kind || !unitReference ||
        !form.applicationArea.trim() || !form.destinationObject.trim()) {
      setValidation("Preencha todos os campos obrigatórios. Autoria deve conter ao menos uma referência disponível."); return;
    }
    if (!isValidExactDecimal(form.proposedAmount, form.fractionDigits)) {
      setValidation("O valor precisa ser decimal exato para a escala selecionada, sem separador de milhar ou arredondamento."); return;
    }
    setSaving(true);
    try {
      const payload: DraftFormData = {
        ...form,
        recipient: {
          ...form.recipient,
          kind: form.recipient.kind,
        },
      };
      const result = isEdit && id && version !== null
        ? await service.update(id, version, payload)
        : await service.create(payload);
      setLocation(`/emendas/${encodeURIComponent(result.id)}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível salvar a proposta.");
      setBlocked(caught instanceof DraftServiceUnavailableError);
    } finally { setSaving(false); }
  };

  const disabled = loading || saving || !referenceReady || !editable;
  return <PageFrame>
    <div className="mb-5"><BackLink /></div>
    <PageHeader title={isEdit ? "Editar rascunho" : "Nova emenda"} description="Dados da proposta. A autoria, o exercício, a moeda e a escala decimal dependem das referências autorizadas para a organização.">
      <span className="inline-flex items-center gap-2 rounded-md border border-[#dfd1a9] bg-[#f7f0de] px-3 py-2 text-xs font-semibold text-[#725b27]"><LockKeyhole size={14} aria-hidden="true" /> Rascunho auditável</span>
    </PageHeader>
    {references && <p className="mb-4 rounded-md border border-[#d7e1d8] bg-[#edf3ed] px-3 py-2 text-xs font-semibold text-[#315c49]">Escopo validado: {references.organization.name} · {references.municipality.name}</p>}
    {blocked && error ? <BlockedNotice message={error} /> : error ? <ErrorNotice message={error} /> : null}
    {!loading && !references && !blocked && !error && <BlockedNotice />}
    {!loading && references && !referenceReady && <BlockedNotice message="Os cadastros oficiais necessários — exercício, autoria, unidade destinatária e moeda/escala — não estão disponíveis. Nenhum rascunho pode ser salvo sem essas referências." />}
    {!loading && referenceReady && references && (!isEdit || editable) && <form onSubmit={submit} className="space-y-5">
      <fieldset disabled={disabled} className="space-y-5">
        <legend className="sr-only">Dados da emenda</legend>
        <EmendaFormFields form={form} references={references} onChange={update} />
      </fieldset>
      {validation && <p role="alert" className="rounded-md border border-[#e2c7ba] bg-[#fbf2ed] p-3 text-sm text-[#785847]">{validation}</p>}
      <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
        <button type="button" onClick={() => setLocation("/emendas")} className="rounded-md border border-[#cbd8cf] bg-[#fbfcfa] px-4 py-2.5 text-sm font-semibold text-[#315c49] hover:bg-[#edf3ed]">Cancelar</button>
        <button type="submit" disabled={disabled} title={disabled ? "A gravação depende de acesso institucional aprovado e referências disponíveis." : undefined} className="inline-flex items-center justify-center gap-2 rounded-md bg-[#24563f] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#194632] disabled:cursor-not-allowed disabled:bg-[#aebbb2]"><Save size={16} aria-hidden="true" />{saving ? "Salvando…" : isEdit ? "Salvar alterações" : "Criar rascunho"}</button>
      </div>
    </form>}
    {loading && <div aria-label="Carregando formulário" className="space-y-4"><div className="h-52 animate-pulse rounded-lg bg-[#e4ebe5]" /><div className="h-64 animate-pulse rounded-lg bg-[#e4ebe5]" /></div>}
  </PageFrame>;
}

export default EmendaForm;
