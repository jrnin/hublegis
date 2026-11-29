import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowLeft, ArrowRight, Check, Save } from "lucide-react";
import { BackLink, ErrorNotice, PageFrame, PageHeader, inputClass } from "../c1-2-ui/shared";
import {
  emendasRegistrationApi,
  minorUnitsToFormValue,
  type RegistrationDetail,
  type RegistrationInput,
  type RegistrationReferences,
} from "../registrationApi";

const steps = ["Identificação e autoria", "Classificação", "Beneficiário", "Objeto e revisão"] as const;
const empty: RegistrationInput = {
  exerciseYear: 0,
  authors: [{ councilorUserId: "", indicatedAmount: "", isPrimary: true }],
  hasCoauthorship: false,
  presentationDate: "",
  totalAmount: "",
  code: "",
  sphereId: "",
  processingOrganizationId: "",
  object: "",
  situationId: "",
  executionMethod: "",
  recipientName: "",
  recipientLegalNature: "",
  recipientLegalNatureOther: "",
  recipientCnpj: "",
  transferAmount: "",
};

function Field({ label, htmlFor, children, optional = false }: {
  label: string;
  htmlFor: string;
  children: ReactNode;
  optional?: boolean;
}) {
  return <div>
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-foreground">
      {label}
      {optional
        ? <span className="ml-1 text-xs font-normal text-muted-foreground">(opcional)</span>
        : <span className="ml-1 text-amber-700" aria-hidden="true">*</span>}
    </label>
    {children}
  </div>;
}

const selectClass = () => `${inputClass} min-h-11`;
const moneyInputClass = `${inputClass} min-h-11`;

function formFromDetail(detail: RegistrationDetail, references: RegistrationReferences): RegistrationInput {
  const record = detail.record;
  const storedAuthors = record.authors ?? [];
  let authors = storedAuthors
    .filter((author) => author.councilorUserId)
    .map((author) => ({
      councilorUserId: author.councilorUserId!,
      indicatedAmount: minorUnitsToFormValue(author.indicatedAmountMinorUnits),
      isPrimary: author.isPrimary === true,
    }));
  if (authors.length > 0 && !authors.some((author) => author.isPrimary)) {
    authors = authors.map((author, index) => ({ ...author, isPrimary: index === 0 }));
  }
  if (authors.length === 0 && record.authorId) {
    const linked = references.authors.find((author) => author.id === record.authorId);
    if (linked?.councilorUserId) {
      authors = [{
        councilorUserId: linked.councilorUserId,
        indicatedAmount: "",
        isPrimary: true,
      }];
    }
  }
  return {
    exerciseYear: record.exerciseYear,
    authors: authors.length ? authors : empty.authors,
    hasCoauthorship: record.hasCoauthorship ?? authors.length > 1,
    presentationDate: record.presentationDate ?? "",
    totalAmount: minorUnitsToFormValue(record.totalAmountMinorUnits),
    code: record.code,
    sphereId: record.sphereId,
    processingOrganizationId: record.processingOrganizationId,
    object: record.object,
    situationId: record.situationId,
    executionMethod: record.executionMethod ?? "",
    recipientName: record.recipientName ?? "",
    recipientLegalNature: record.recipientLegalNature ?? "",
    recipientLegalNatureOther: record.recipientLegalNatureOther ?? "",
    recipientCnpj: record.recipientCnpj ?? "",
    transferAmount: minorUnitsToFormValue(record.transferAmountMinorUnits),
  };
}

export default function EmendaWizard() {
  const params = useParams<{ id?: string }>();
  const id = params.id;
  const isEdit = Boolean(id);
  const [, setLocation] = useLocation();
  const [form, setForm] = useState<RegistrationInput>(empty);
  const [references, setReferences] = useState<RegistrationReferences | null>(null);
  const [version, setVersion] = useState<number | null>(null);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [validation, setValidation] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const refs = await emendasRegistrationApi.references();
        const detail = id ? await emendasRegistrationApi.detail(id) : null;
        if (!active) return;
        setReferences(refs);
        if (detail) {
          setForm(formFromDetail(detail, refs));
          setVersion(detail.record.version);
        } else {
          const currentYear = new Date().getFullYear();
          if (refs.exercises.some((exercise) => exercise.isActive && exercise.year === currentYear)) {
            setForm((current) => ({ ...current, exerciseYear: currentYear }));
          }
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Falha ao abrir o formulário.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [id]);

  const primaryAuthor = useMemo(
    () => form.authors.find((author) => author.isPrimary) ?? form.authors[0],
    [form.authors],
  );
  const selectedSphere = useMemo(() => references?.spheres.find((item) => item.id === form.sphereId), [references, form.sphereId]);
  const selectedProcessing = useMemo(() => references?.processingOrganizations.find((item) => item.id === form.processingOrganizationId), [references, form.processingOrganizationId]);
  const selectedSituation = useMemo(() => references?.situations.find((item) => item.id === form.situationId), [references, form.situationId]);
  const councilors = references?.councilors ?? [];
  const primaryName = councilors.find((item) => item.id === primaryAuthor?.councilorUserId)?.name ?? "—";
  const legalNatureName = form.recipientLegalNature === "public_entity"
    ? "Órgão ou entidade pública"
    : form.recipientLegalNature === "private_nonprofit"
      ? "Entidade privada sem fins lucrativos"
      : form.recipientLegalNature === "other"
        ? form.recipientLegalNatureOther || "Outra"
        : "—";
  const percent = Math.round(((step + 1) / steps.length) * 100);

  const update = <K extends keyof RegistrationInput>(key: K, value: RegistrationInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  function updateAuthors(authors: RegistrationInput["authors"], hasCoauthorship = form.hasCoauthorship) {
    setForm((current) => ({ ...current, authors, hasCoauthorship }));
  }

  function validateStep(stepToValidate = step) {
    if (!references) return "As referências não foram carregadas.";
    if (stepToValidate === 0) {
      if (!references.exercises.some((item) => item.isActive && item.year === form.exerciseYear)) return "Selecione um exercício ativo.";
      if (!form.presentationDate) return "Informe a data de apresentação.";
      if (!form.code.trim()) return "Informe o código da emenda.";
      if (!primaryAuthor?.councilorUserId || !councilors.some((item) => item.id === primaryAuthor.councilorUserId)) return "Selecione o vereador responsável.";
      if (!primaryAuthor.indicatedAmount.trim()) return "Informe o valor indicado pelo vereador responsável.";
      if (!form.totalAmount.trim()) return "Informe o valor total da emenda.";
      if (form.hasCoauthorship && form.authors.filter((author) => !author.isPrimary).length === 0) return "Selecione ao menos um coautor.";
      if (form.authors.some((author) => !author.councilorUserId || !author.indicatedAmount.trim())) return "Informe o vereador e o valor indicado de cada autor.";
    }
    if (stepToValidate === 1) {
      if (!references.spheres.some((item) => item.isActive && item.id === form.sphereId)) return "Selecione uma esfera ativa.";
      if (!references.processingOrganizations.some((item) => item.isActive && item.id === form.processingOrganizationId)) return "Selecione um órgão processador ativo.";
      if (!references.situations.some((item) => item.isActive && item.id === form.situationId)) return "Selecione uma situação ativa.";
    }
    if (stepToValidate === 2) {
      if (!form.executionMethod) return "Selecione a forma de execução.";
      if (!form.recipientName.trim()) return "Informe o nome do destinatário.";
      if (!form.recipientLegalNature) return "Selecione a natureza jurídica.";
      if (form.recipientLegalNature === "other" && !form.recipientLegalNatureOther.trim()) return "Descreva a natureza jurídica.";
      if (form.executionMethod === "external_transfer" && !form.transferAmount.trim()) return "Informe o valor da transferência.";
      if (form.recipientCnpj && !/^(?:\d{14}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})$/.test(form.recipientCnpj.trim())) return "Informe um CNPJ válido com 14 dígitos.";
    }
    if (stepToValidate === 3 && !form.object.trim()) return "Descreva o objeto da emenda.";
    return "";
  }

  function next() {
    const issue = validateStep();
    setValidation(issue);
    if (!issue) setStep((current) => Math.min(steps.length - 1, current + 1));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const issue = [0, 1, 2, 3].map(validateStep).find(Boolean) ?? "";
    setValidation(issue);
    if (issue || !references) {
      const invalidStep = [0, 1, 2, 3].find((index) => validateStep(index));
      if (invalidStep !== undefined) setStep(invalidStep);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result = isEdit && id && version !== null
        ? await emendasRegistrationApi.update(id, version, form)
        : await emendasRegistrationApi.create(form);
      setLocation(`/emendas/${result.record.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível salvar a emenda.");
    } finally {
      setSaving(false);
    }
  }

  const noOptions = references && (
    !references.exercises.some((item) => item.isActive) ||
    councilors.length === 0 ||
    !references.spheres.some((item) => item.isActive) ||
    !references.processingOrganizations.some((item) => item.isActive) ||
    !references.situations.some((item) => item.isActive)
  );
  const otherCouncilors = councilors.filter((councilor) => councilor.id !== primaryAuthor?.councilorUserId);

  return <PageFrame>
    <div className="mb-5"><BackLink /></div>
    <PageHeader
      title={isEdit ? "Editar emenda" : "Nova emenda"}
      description="Preencha os dados por etapas. O progresso mostra quanto do cadastro foi concluído."
    />
    {error && <div className="mb-4"><ErrorNotice message={error} /></div>}
    {!loading && noOptions && <section className="rounded-lg border border-accent bg-accent/30 p-5">
      <h2 className="font-semibold text-foreground">Complete os cadastros de referência</h2>
      <p className="mt-1 text-sm text-muted-foreground">Exercício, vereadores, esfera, órgão processador e situação precisam estar ativos antes de registrar uma emenda.</p>
      <Link href="/emendas/configuracoes" className="mt-4 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Abrir cadastros <ArrowRight size={16} aria-hidden="true" /></Link>
    </section>}
    {loading && <div className="h-72 animate-pulse rounded-xl bg-muted" aria-label="Carregando formulário" />}
    {!loading && references && !noOptions && <form onSubmit={save} className="space-y-5">
      <section className="rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary">Etapa {step + 1} de {steps.length}</p>
            <h2 className="mt-1 text-lg font-semibold">{steps[step]}</h2>
          </div>
          <span className="rounded-full bg-secondary px-3 py-1.5 text-sm font-bold text-secondary-foreground">{percent}%</span>
        </div>
        <div role="progressbar" aria-label="Progresso do cadastro" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mb-6 h-2 overflow-hidden rounded-full bg-muted">
          <div className="emendas-brand-gradient h-full rounded-full transition-all" style={{ width: `${percent}%` }} />
        </div>
        <ol className="mb-6 grid gap-2 sm:grid-cols-4" aria-label="Etapas do cadastro">
          {steps.map((label, index) => <li key={label} className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm ${index === step ? "bg-secondary font-semibold text-secondary-foreground" : index < step ? "text-primary" : "text-muted-foreground"}`}>
            <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs ${index < step ? "bg-primary text-primary-foreground" : index === step ? "bg-background text-primary" : "bg-muted text-muted-foreground"}`}>
              {index < step ? <Check size={14} aria-hidden="true" /> : index + 1}
            </span>
            {label}
          </li>)}
        </ol>

        {step === 0 && <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Exercício" htmlFor="exerciseYear">
              <select id="exerciseYear" className={selectClass()} value={form.exerciseYear || ""} onChange={(event) => update("exerciseYear", Number(event.target.value))}>
                <option value="" disabled>Selecione o exercício</option>
                {references.exercises.filter((item) => item.isActive).map((item) => <option key={item.year} value={item.year}>{item.label || item.year}</option>)}
              </select>
            </Field>
            <Field label="Data de apresentação" htmlFor="presentationDate">
              <input id="presentationDate" type="date" className={inputClass} value={form.presentationDate} onChange={(event) => update("presentationDate", event.target.value)} />
            </Field>
            <Field label="Código da emenda" htmlFor="amendmentCode">
              <input id="amendmentCode" className={inputClass} maxLength={100} value={form.code} onChange={(event) => update("code", event.target.value)} placeholder="Ex.: 2026.001" />
            </Field>
            <Field label="Vereador responsável" htmlFor="primaryCouncilor">
              <select
                id="primaryCouncilor"
                className={selectClass()}
                value={primaryAuthor?.councilorUserId ?? ""}
                onChange={(event) => {
                  const selected = event.target.value;
                  const author = primaryAuthor ?? { councilorUserId: "", indicatedAmount: "", isPrimary: true };
                  updateAuthors([
                    { ...author, councilorUserId: selected, isPrimary: true },
                    ...form.authors.filter((item) => !item.isPrimary && item.councilorUserId !== selected),
                  ]);
                }}
              >
                <option value="" disabled>Selecione o vereador</option>
                {councilors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </Field>
            <Field label="Valor indicado pelo vereador responsável" htmlFor="primaryAmount">
              <input id="primaryAmount" className={moneyInputClass} inputMode="decimal" value={primaryAuthor?.indicatedAmount ?? ""} onChange={(event) => updateAuthors(form.authors.map((author) => author.isPrimary ? { ...author, indicatedAmount: event.target.value } : author))} placeholder="Ex.: 250.000,00" />
            </Field>
            <Field label="Valor total da emenda" htmlFor="totalAmount">
              <input id="totalAmount" className={moneyInputClass} inputMode="decimal" value={form.totalAmount} onChange={(event) => update("totalAmount", event.target.value)} placeholder="Ex.: 250.000,00" />
            </Field>
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">O valor total é informado separadamente e não é calculado pela soma dos valores indicados.</p>
          <fieldset className="rounded-lg border border-border p-4">
            <legend className="px-1 text-sm font-semibold">Há coautoria?</legend>
            <div className="flex flex-wrap gap-5">
              {[{ label: "Não", value: false }, { label: "Sim", value: true }].map((option) => <label key={option.label} className="inline-flex items-center gap-2 text-sm">
                <input type="radio" name="hasCoauthorship" checked={form.hasCoauthorship === option.value} onChange={() => updateAuthors(form.authors.filter((author) => author.isPrimary), option.value)} className="accent-primary" />
                {option.label}
              </label>)}
            </div>
          </fieldset>
          {form.hasCoauthorship && <fieldset className="space-y-3 rounded-lg border border-border p-4">
            <legend className="px-1 text-sm font-semibold">Coautores e valores indicados</legend>
            {otherCouncilors.length === 0 ? <p className="text-sm text-muted-foreground">Não há outros vereadores cadastrados.</p> : otherCouncilors.map((councilor) => {
              const selected = form.authors.find((author) => author.councilorUserId === councilor.id);
              return <div key={councilor.id} className="grid gap-3 rounded-md bg-muted/30 p-3 sm:grid-cols-[1fr_minmax(180px,280px)] sm:items-center">
                <label className="inline-flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={Boolean(selected)}
                    onChange={(event) => {
                      const authors = event.target.checked
                        ? [...form.authors, { councilorUserId: councilor.id, indicatedAmount: "", isPrimary: false }]
                        : form.authors.filter((author) => author.councilorUserId !== councilor.id);
                      updateAuthors(authors);
                    }}
                    className="accent-primary"
                  />
                  {councilor.name}
                </label>
                {selected && <label className="text-xs font-semibold text-muted-foreground">
                  Valor indicado
                  <input
                    aria-label={`Valor indicado por ${councilor.name}`}
                    className={`${moneyInputClass} mt-1`}
                    inputMode="decimal"
                    value={selected.indicatedAmount}
                    onChange={(event) => updateAuthors(form.authors.map((author) => author.councilorUserId === councilor.id ? { ...author, indicatedAmount: event.target.value } : author))}
                    placeholder="Ex.: 25.000,00"
                  />
                </label>}
              </div>;
            })}
          </fieldset>}
        </div>}

        {step === 1 && <div className="grid gap-4 md:grid-cols-2">
          <Field label="Esfera" htmlFor="sphere">
            <select id="sphere" className={selectClass()} value={form.sphereId} onChange={(event) => update("sphereId", event.target.value)}>
              <option value="" disabled>Selecione a esfera</option>
              {references.spheres.filter((item) => item.isActive).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </Field>
          <Field label="Órgão processador" htmlFor="processingOrganization">
            <select id="processingOrganization" className={selectClass()} value={form.processingOrganizationId} onChange={(event) => update("processingOrganizationId", event.target.value)}>
              <option value="" disabled>Selecione o órgão</option>
              {references.processingOrganizations.filter((item) => item.isActive).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </Field>
          <div className="md:col-span-2">
            <Field label="Situação" htmlFor="situation">
              <select id="situation" className={selectClass()} value={form.situationId} onChange={(event) => update("situationId", event.target.value)}>
                <option value="" disabled>Selecione a situação</option>
                {references.situations.filter((item) => item.isActive).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </Field>
          </div>
        </div>}

        {step === 2 && <div className="grid gap-4 md:grid-cols-2">
          <Field label="Forma de execução" htmlFor="executionMethod">
            <select id="executionMethod" className={selectClass()} value={form.executionMethod} onChange={(event) => update("executionMethod", event.target.value as RegistrationInput["executionMethod"])}>
              <option value="">Selecione a forma de execução</option>
              <option value="external_transfer">Transferência a destinatário externo pelo Município</option>
              <option value="direct_execution">Execução direta</option>
            </select>
          </Field>
          <Field label="Nome do destinatário" htmlFor="recipientName">
            <input id="recipientName" className={inputClass} maxLength={500} value={form.recipientName} onChange={(event) => update("recipientName", event.target.value)} placeholder="Nome do órgão, entidade ou destinatário" />
          </Field>
          <Field label="Natureza jurídica" htmlFor="recipientLegalNature">
            <select id="recipientLegalNature" className={selectClass()} value={form.recipientLegalNature} onChange={(event) => update("recipientLegalNature", event.target.value as RegistrationInput["recipientLegalNature"])}>
              <option value="">Selecione a natureza jurídica</option>
              <option value="public_entity">Órgão ou entidade pública</option>
              <option value="private_nonprofit">Entidade privada sem fins lucrativos</option>
              <option value="other">Outra</option>
            </select>
          </Field>
          {form.recipientLegalNature === "other" && <Field label="Especifique a natureza jurídica" htmlFor="recipientLegalNatureOther">
            <input id="recipientLegalNatureOther" className={inputClass} maxLength={500} value={form.recipientLegalNatureOther} onChange={(event) => update("recipientLegalNatureOther", event.target.value)} />
          </Field>}
          <Field label="CNPJ do destinatário" htmlFor="recipientCnpj" optional>
            <input id="recipientCnpj" className={inputClass} maxLength={18} inputMode="numeric" value={form.recipientCnpj} onChange={(event) => update("recipientCnpj", event.target.value)} placeholder="00.000.000/0000-00" />
          </Field>
          <Field label="Valor da transferência" htmlFor="transferAmount" optional={form.executionMethod !== "external_transfer"}>
            <input id="transferAmount" className={moneyInputClass} inputMode="decimal" value={form.transferAmount} onChange={(event) => update("transferAmount", event.target.value)} placeholder="Ex.: 74.577,70" />
          </Field>
        </div>}

        {step === 3 && <div className="space-y-5">
          <Field label="Objeto" htmlFor="object">
            <textarea id="object" className={`${inputClass} min-h-36`} maxLength={5000} value={form.object} onChange={(event) => update("object", event.target.value)} placeholder="Descreva o objeto da emenda" />
          </Field>
          <div className="rounded-lg border border-border bg-muted/40 p-4">
            <h3 className="mb-3 font-semibold">Conferência antes de salvar</h3>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Exercício / código</dt><dd className="mt-1 font-medium">{form.exerciseYear || "—"} · {form.code || "—"}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Data de apresentação</dt><dd className="mt-1 font-medium">{form.presentationDate || "—"}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Valor total</dt><dd className="mt-1 font-medium">{form.totalAmount || "—"}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Vereador responsável</dt><dd className="mt-1 font-medium">{primaryName} · {primaryAuthor?.indicatedAmount || "—"}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Coautoria</dt><dd className="mt-1 font-medium">{form.hasCoauthorship ? "Sim" : "Não"}</dd></div>
              {form.authors.filter((author) => !author.isPrimary).map((author) => {
                const name = councilors.find((item) => item.id === author.councilorUserId)?.name ?? "Vereador";
                return <div key={author.councilorUserId}><dt className="text-xs font-semibold uppercase text-muted-foreground">Coautor · valor indicado</dt><dd className="mt-1 font-medium">{name} · {author.indicatedAmount || "—"}</dd></div>;
              })}
              <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Esfera / órgão</dt><dd className="mt-1 font-medium">{selectedSphere?.label ?? "—"} / {selectedProcessing?.label ?? "—"}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Situação</dt><dd className="mt-1 font-medium">{selectedSituation?.label ?? "—"}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Forma de execução</dt><dd className="mt-1 font-medium">{form.executionMethod === "direct_execution" ? "Execução direta" : form.executionMethod === "external_transfer" ? "Transferência a destinatário externo pelo Município" : "—"}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Destinatário</dt><dd className="mt-1 font-medium">{form.recipientName || "—"}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Natureza jurídica / CNPJ</dt><dd className="mt-1 font-medium">{legalNatureName} · {form.recipientCnpj || "sem CNPJ informado"}</dd></div>
              <div><dt className="text-xs font-semibold uppercase text-muted-foreground">Valor da transferência</dt><dd className="mt-1 font-medium">{form.transferAmount || "—"}</dd></div>
              <div className="sm:col-span-2"><dt className="text-xs font-semibold uppercase text-muted-foreground">Objeto</dt><dd className="mt-1 whitespace-pre-wrap font-medium">{form.object || "—"}</dd></div>
            </dl>
          </div>
        </div>}
        {validation && <p role="alert" className="mt-4 rounded-md border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">{validation}</p>}
      </section>

      <div className="flex flex-col-reverse justify-between gap-3 sm:flex-row">
        <button type="button" onClick={() => step > 0 ? setStep((current) => current - 1) : setLocation("/emendas")} className="inline-flex items-center justify-center gap-2 rounded-md border border-input bg-background px-4 py-2.5 text-sm font-semibold text-primary hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <ArrowLeft size={16} aria-hidden="true" /> {step > 0 ? "Etapa anterior" : "Cancelar"}
        </button>
        {step < steps.length - 1 ? (
          <button type="button" onClick={next} className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Continuar <ArrowRight size={16} aria-hidden="true" />
          </button>
        ) : (
          <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Save size={16} aria-hidden="true" /> {saving ? "Salvando…" : isEdit ? "Salvar alterações" : "Salvar emenda"}
          </button>
        )}
      </div>
    </form>}
  </PageFrame>;
}
