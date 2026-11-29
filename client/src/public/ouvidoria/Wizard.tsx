import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowLeft, ArrowRight, Check, FileText, ShieldCheck, Trash2, Upload } from "lucide-react";
import { Link } from "wouter";
import "./styles.css";
import type { PublicConfig, PublicSubject, PublicType } from "@shared/ouvidoriaPublic";
import { deletePublicAttachment, loadPublicConfig, loadUnitSubjects, submitManifestation, uploadPublicAttachments, PublicApiError } from "./api";
import Confirmation from "./Confirmation";
import VoiceDictation from "./VoiceDictation";
import { blankForm, eligibleTypes, makeSubmission, selectType, type Domain, type FormState, type ReceiptDetails, type StepKey } from "./types";

type Props = { domain: Domain; onConsult: (protocol: string) => void };
const baseLabels: Record<StepKey, string> = {
  type: "Tipo", identification: "Identificação", destination: "Destino", description: "Manifestação",
  attachments: "Anexos", priority: "Prioridade", review: "Revisão", confirmation: "Confirmação",
};

function FieldError({ id, children }: { id: string; children?: string }) {
  return children ? <span className="hl-error" id={id}>{children}</span> : null;
}

function saoPauloDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const part = (name: string) => parts.find((item) => item.type === name)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function isAtLeast60Client(birthDate: string) {
  const [birthYear, birthMonth, birthDay] = birthDate.split("-").map(Number);
  const [year, month, day] = saoPauloDate().split("-").map(Number);
  const age = year - birthYear;
  return age > 60 || (age === 60 && (month > birthMonth || (month === birthMonth && day >= birthDay)));
}

export default function Wizard({ domain, onConsult }: Props) {
  const labels: Record<StepKey, string> = { ...baseLabels, description: domain === "ESIC" ? "Pedido de informação" : "Manifestação" };
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [subjects, setSubjects] = useState<PublicSubject[]>([]);
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [subjectsError, setSubjectsError] = useState("");
  const [form, setForm] = useState<FormState>(blankForm);
  const [step, setStep] = useState<StepKey>("type");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uploadingAttachments, setUploadingAttachments] = useState(false);
  const [removingAttachmentId, setRemovingAttachmentId] = useState("");
  const [attachmentError, setAttachmentError] = useState("");
  const [receiptDetails, setReceiptDetails] = useState<ReceiptDetails | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const submittingRef = useRef(false);
  const types = useMemo(() => eligibleTypes(config, domain), [config, domain]);
  const units = config?.units ?? [];
  const selectedType = types.find((type) => type.id === form.typeId);
  const selectedUnit = units.find((unit) => unit.id === form.unitId);
  const selectedSubject = subjects.find((subject) => subject.id === form.subjectId);
  const selectedCategory = selectedSubject?.categories.find((category) => category.id === form.categoryId);
  const age60Plus = form.priorityEligibility.age60Plus === true;
  const priorityRequested = age60Plus || form.priorityEligibility.hasDisability === true;
  const today = saoPauloDate();
  const requiresTypeStep = domain === "OUVIDORIA" || types.length !== 1;
  const attachmentsEnabled = domain === "OUVIDORIA" && config?.attachments.enabled === true &&
    config.attachments.enabledDomains.includes("OUVIDORIA");
  const steps: StepKey[] = [...(requiresTypeStep ? ["type" as const] : []), "identification", "destination", "description",
    ...(attachmentsEnabled ? ["attachments" as const] : []), "priority", "review", "confirmation"];
  const currentIndex = steps.indexOf(step);
  // registrationAvailable is the API's authoritative signal that the service is open;
  // do not infer availability or deadline settings from absent frontend data.
  const deadlineReady = selectedType?.registrationAvailable === true;
  const canRegister = deadlineReady;

  useEffect(() => {
    let mounted = true;
    setLoadingConfig(true);
    loadPublicConfig().then((data) => {
      if (!mounted) return;
      setConfig(data);
      const active = eligibleTypes(data, domain);
      if (domain === "ESIC" && active.length === 1) {
        setForm((previous) => selectType(previous, active[0]));
        setStep("identification");
      } else if (!requiresTypeStep) {
        setStep("identification");
      }
      setLoadError("");
    }).catch(() => {
      if (mounted) setLoadError("Não foi possível carregar as opções oficiais agora. Tente novamente mais tarde.");
    }).finally(() => { if (mounted) setLoadingConfig(false); });
    return () => { mounted = false; };
  }, [domain, requiresTypeStep]);

  useEffect(() => { titleRef.current?.focus(); }, [step]);
  useEffect(() => {
    if (!form.unitId) { setSubjects([]); return; }
    let active = true;
    setSubjectsLoading(true);
    setSubjectsError("");
    loadUnitSubjects(form.unitId).then((result) => { if (active) setSubjects(result); })
      .catch(() => { if (active) { setSubjects([]); setSubjectsError("Não foi possível carregar os assuntos desta unidade. Tente novamente."); } })
      .finally(() => { if (active) setSubjectsLoading(false); });
    return () => { active = false; };
  }, [form.unitId]);

  const update = (patch: Partial<FormState>) => setForm((previous) => ({ ...previous, ...patch }));
  const changeUnit = (unitId: string) => {
    setSubjects([]);
    update({ unitId, subjectId: "", categoryId: "" });
    setErrors((previous) => ({ ...previous, unitId: "", subjectId: "", categoryId: "" }));
  };
  const changeSubject = (subjectId: string) => update({ subjectId, categoryId: "" });
  const changeType = (type: PublicType) => update(selectType(form, type));

  const validate = (target: StepKey): Record<string, string> => {
    const next: Record<string, string> = {};
    if (target === "type" && (!selectedType || !selectedType.registrationAvailable)) next.typeId = "Selecione um tipo disponível para registro.";
    if (target === "identification") {
      if (form.identificationMode === "IDENTIFIED") {
        if (form.name.trim().length < 2) next.name = "Informe seu nome com pelo menos 2 caracteres.";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = "Informe um e-mail válido.";
        if (!form.emailConfirmation.trim()) next.emailConfirmation = "Confirme seu e-mail.";
        else if (form.email.trim().toLowerCase() !== form.emailConfirmation.trim().toLowerCase()) next.emailConfirmation = "Os e-mails informados não são iguais.";
        if (!/^[0-9+()\s.-]*$/.test(form.phone)) next.phone = "Informe apenas números e símbolos de telefone.";
      }
      if (!form.privacyAcknowledged) next.privacyAcknowledged = "Confirme que leu as informações de privacidade e tratamento de dados.";
    }
    if (target === "destination") {
      if (!form.unitId) next.unitId = "Selecione uma secretaria ou departamento.";
      if (!form.subjectId) next.subjectId = "Selecione um assunto.";
      if (selectedSubject?.categories.length && !form.categoryId) next.categoryId = "Selecione uma categoria.";
    }
    if (target === "description") {
      if (form.description.trim().length < 20) next.description = "Descreva sua solicitação com pelo menos 20 caracteres.";
      if (form.description.length > 10000) next.description = "A descrição deve ter no máximo 10.000 caracteres.";
    }
    if (target === "priority") {
      if (form.priorityEligibility.age60Plus === null) next.age60Plus = "Informe se você tem 60 anos ou mais.";
      if (form.priorityEligibility.hasDisability === null) next.hasDisability = "Informe se você é uma pessoa com deficiência.";
      if (age60Plus && !form.priorityEligibility.dateOfBirth) next.dateOfBirth = "Informe sua data de nascimento.";
      else if (age60Plus && form.priorityEligibility.dateOfBirth && !isAtLeast60Client(form.priorityEligibility.dateOfBirth)) {
        next.dateOfBirth = "A data informada não confirma 60 anos ou mais.";
      }
      if (age60Plus && form.identificationMode === "ANONYMOUS") {
        next.age60Plus = "A data de nascimento pode identificar você. Volte à etapa Identificação e escolha se deseja registrar com seus dados para solicitar prioridade por idade.";
      }
    }
    return next;
  };
  const advance = () => {
    const found = validate(step);
    setErrors(found);
    if (Object.keys(found).length) {
      const first = Object.keys(found)[0];
      window.setTimeout(() => {
        const field = document.getElementById(first) ?? document.querySelector<HTMLElement>(".hl-choice:not(:disabled)");
        field?.focus();
      }, 0);
      return;
    }
    setStep(steps[Math.min(currentIndex + 1, steps.length - 1)]);
  };
  const goBack = () => {
    if (currentIndex > 0) setStep(steps[currentIndex - 1]);
  };
  const submit = async () => {
    setSubmitError("");
    if (submittingRef.current) return;
    if (!canRegister) {
      setSubmitError("Este serviço não está disponível para receber registros no momento. O registro só poderá ser enviado quando a instituição configurar oficialmente o prazo e liberar o recebimento.");
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const receipt = await submitManifestation(makeSubmission(form, domain));
      setReceiptDetails({ receipt, unitName: receipt.unitName, typeLabel: receipt.typeLabel, domain, attachmentsCount: form.attachments.length });
      setStep("confirmation");
    } catch (error: unknown) {
      setSubmitError(error instanceof PublicApiError ? error.message :
        "Não foi possível confirmar o registro. Seus dados permanecem nesta tela. Se o envio foi interrompido, evite reenviar imediatamente para não duplicar a manifestação.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };
  const onSubmit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); if (step === "review") void submit(); else advance(); };

  if (step === "confirmation" && receiptDetails) return <Confirmation {...receiptDetails} onConsult={onConsult} />;
  const pageTitle = domain === "ESIC" ? "Pedido de acesso à informação" : "Nova manifestação";
  if (loadingConfig) return <main className="hl-public"><div className="hl-wrap"><p className="hl-kicker">HubLegis · {pageTitle}</p><div className="hl-panel hl-step-panel" role="status" aria-label="Carregando opções"><div className="hl-skeleton" /><div className="hl-skeleton" style={{ width: "72%" }} /><div className="hl-skeleton" style={{ width: "54%" }} /></div></div></main>;
  return (
    <main className="hl-public">
      <div className="hl-wrap">
        <Link href="/ouvidoria" className="hl-button hl-button-link"><ArrowLeft size={17} aria-hidden="true" />Sair para os serviços</Link>
        <div className="hl-wizard-head">
          <div><p className="hl-breadcrumb">{pageTitle}</p><p className="hl-kicker">{domain === "ESIC" ? "Acesso à informação" : "Ouvidoria"}</p></div>
          <div className="hl-progress" aria-label={`Etapa ${currentIndex + 1} de ${steps.length}`}>
            <span>Etapa {currentIndex + 1} de {steps.length}</span>
            <div className="hl-progress-track" aria-hidden="true"><div className="hl-progress-value" style={{ width: `${((currentIndex + 1) / steps.length) * 100}%` }} /></div>
          </div>
        </div>
        {loadError ? <section className="hl-panel hl-step-panel"><div className="hl-alert" role="alert">{loadError}</div><button type="button" className="hl-button hl-button-secondary" onClick={() => window.location.reload()}>Tentar novamente</button></section> :
          <form className="hl-panel hl-step-panel" onSubmit={onSubmit} noValidate>
            <div aria-hidden="true" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}>
              <label htmlFor="website">Deixe este campo vazio</label><input id="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={(event) => update({ website: event.target.value })} />
            </div>
            <p className="hl-kicker">{labels[step]}</p>
            <h1 ref={titleRef} tabIndex={-1}>{step === "review" ? "Revise sua manifestação" : labels[step]}</h1>
            <p className="hl-step-intro">{step === "identification" ? "Escolha como deseja se identificar. Seus dados não são solicitados quando o tipo permite registro sem identificação." :
              step === "destination" ? "Selecione a unidade responsável e o assunto relacionado." :
              step === "description" ? (domain === "ESIC" ? "Descreva de forma objetiva a informação ou documento que deseja acessar." : "Descreva os fatos com clareza e forneça as informações necessárias para análise.") :
              step === "attachments" ? "Envie documentos relacionados que ajudem a compreender sua manifestação. Os arquivos ficam privados e disponíveis apenas à equipe autorizada." :
              step === "priority" ? "Informe se tem 60 anos ou mais ou se é uma pessoa com deficiência. As respostas afirmativas registram um pedido de prioridade, sujeito à análise." :
              step === "review" ? "Confira os dados antes de registrar. O envio só acontecerá ao acionar o botão de registro." :
              step === "type" ? "Escolha uma das opções oficiais disponíveis." : "Preencha as informações para continuar."}</p>
            {submitError && <div className="hl-alert" role="alert">{submitError}</div>}
            {step === "type" && <div className="hl-choices" role="group" aria-label="Tipos de manifestação" aria-describedby={errors.typeId ? "type-error" : undefined}>
              {types.length ? types.map((type, index) => <button id={index === 0 ? "typeId" : undefined} key={type.id} type="button" className="hl-choice" aria-pressed={form.typeId === type.id} disabled={!type.registrationAvailable} onClick={() => changeType(type)}>
                <span className="hl-radio" aria-hidden="true" /><span><strong>{type.label}</strong><small>{type.registrationAvailable ? "Disponível para registro." : "Recebimento temporariamente indisponível."}</small></span>
              </button>) : <div className="hl-empty">Nenhum tipo oficial está disponível para este serviço.</div>}
              <FieldError id="type-error">{errors.typeId}</FieldError>
            </div>}
            {step === "identification" && <>
              {selectedType && domain === "OUVIDORIA" && selectedType.allowsAnonymous && !selectedType.requiresIdentity &&
                <div className="hl-checkrow"><input id="anonymous" type="checkbox" checked={form.identificationMode === "ANONYMOUS"} onChange={(event) => {
                  const anonymous = event.target.checked;
                  update(anonymous
                    ? { identificationMode: "ANONYMOUS", name: "", email: "", emailConfirmation: "", phone: "" }
                    : { identificationMode: "IDENTIFIED" });
                }} /><label htmlFor="anonymous">Quero registrar sem informar meus dados de identificação (anônimo).</label></div>}
              {form.identificationMode === "ANONYMOUS" ? <div className="hl-info"><ShieldCheck size={18} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: 8 }} />Nenhum dado de identificação será solicitado neste formulário.</div> :
                <div className="hl-fields two-col">
                  <div className="hl-field span-two"><label htmlFor="name">Nome <span aria-hidden="true">*</span></label><input id="name" className="hl-control" autoComplete="name" maxLength={160} value={form.name} onChange={(event) => update({ name: event.target.value })} aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-error" : undefined} /><FieldError id="name-error">{errors.name}</FieldError></div>
                  <div className="hl-field"><label htmlFor="email">E-mail <span aria-hidden="true">*</span></label><input id="email" className="hl-control" type="email" autoComplete="email" maxLength={254} value={form.email} onChange={(event) => update({ email: event.target.value })} aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-error" : undefined} /><FieldError id="email-error">{errors.email}</FieldError></div>
                  <div className="hl-field"><label htmlFor="emailConfirmation">Confirmar e-mail <span aria-hidden="true">*</span></label><input id="emailConfirmation" className="hl-control" type="email" autoComplete="off" maxLength={254} value={form.emailConfirmation} onChange={(event) => update({ emailConfirmation: event.target.value })} aria-invalid={!!errors.emailConfirmation} aria-describedby={errors.emailConfirmation ? "emailConfirmation-error" : undefined} /><FieldError id="emailConfirmation-error">{errors.emailConfirmation}</FieldError></div>
                  <div className="hl-field"><label htmlFor="phone">Telefone <span className="hl-help">(opcional)</span></label><input id="phone" className="hl-control" type="tel" autoComplete="tel" maxLength={30} value={form.phone} onChange={(event) => update({ phone: event.target.value })} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? "phone-error" : undefined} /><FieldError id="phone-error">{errors.phone}</FieldError></div>
                </div>}
               <p className="hl-info">Se informados, nome, e-mail e telefone são usados para receber e acompanhar seu pedido. Sem identificação, esses dados não são coletados neste formulário. Evite incluir dados pessoais desnecessários na descrição. O e-mail informado ainda não será verificado nesta etapa.</p>
              <div className="hl-checkrow"><input id="privacyAcknowledged" type="checkbox" checked={form.privacyAcknowledged} onChange={(event) => update({ privacyAcknowledged: event.target.checked })} aria-invalid={!!errors.privacyAcknowledged} aria-describedby={errors.privacyAcknowledged ? "privacy-error" : undefined} /><label htmlFor="privacyAcknowledged">Li as informações sobre privacidade e tratamento de dados.{config?.privacyPolicyUrls[domain] && <> <a href={config.privacyPolicyUrls[domain] ?? undefined} target="_blank" rel="noreferrer">Consultar política de privacidade</a></>}</label></div>
              <FieldError id="privacy-error">{errors.privacyAcknowledged}</FieldError>
            </>}
            {step === "destination" && <>
              <div className="hl-fields two-col">
                <div className="hl-field"><label htmlFor="unitId">Secretaria / Departamento <span aria-hidden="true">*</span></label><select id="unitId" className="hl-control" value={form.unitId} onChange={(event) => changeUnit(event.target.value)} aria-invalid={!!errors.unitId} aria-describedby={errors.unitId ? "unit-error" : undefined}><option value="">Selecione uma unidade</option>{units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</select><FieldError id="unit-error">{errors.unitId}</FieldError></div>
                <div className="hl-field"><label htmlFor="subjectId">Assunto <span aria-hidden="true">*</span></label><select id="subjectId" className="hl-control" value={form.subjectId} disabled={!form.unitId || subjectsLoading} onChange={(event) => changeSubject(event.target.value)} aria-invalid={!!errors.subjectId} aria-describedby={errors.subjectId ? "subject-error" : undefined}><option value="">{subjectsLoading ? "Carregando assuntos…" : "Selecione um assunto"}</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select><FieldError id="subject-error">{errors.subjectId}</FieldError></div>
                {!!selectedSubject?.categories.length && <div className="hl-field"><label htmlFor="categoryId">Categoria <span aria-hidden="true">*</span></label><select id="categoryId" className="hl-control" value={form.categoryId} onChange={(event) => update({ categoryId: event.target.value })} aria-invalid={!!errors.categoryId} aria-describedby={errors.categoryId ? "category-error" : undefined}><option value="">Selecione uma categoria</option>{selectedSubject.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select><FieldError id="category-error">{errors.categoryId}</FieldError></div>}
              </div>
              {subjectsError && <div className="hl-alert" role="alert">{subjectsError}<button type="button" className="hl-button hl-button-link" onClick={() => { if (form.unitId) loadUnitSubjects(form.unitId).then(setSubjects).catch(() => setSubjectsError("Não foi possível carregar os assuntos desta unidade.")); }}>Tentar novamente</button></div>}
              {units.length === 0 && <div className="hl-alert" role="status">Nenhuma unidade pública está configurada para receber solicitações.</div>}
            </>}
            {step === "description" && <div className="hl-field"><label htmlFor="description">{domain === "ESIC" ? "Qual informação você deseja solicitar?" : "Descreva sua manifestação"} <span aria-hidden="true">*</span></label><textarea id="description" className="hl-control" maxLength={10000} value={form.description} onChange={(event) => update({ description: event.target.value })} aria-invalid={!!errors.description} aria-describedby="description-hint description-count description-error" /><VoiceDictation value={form.description} onChange={(description) => update({ description })} /><span className="hl-help" id="description-hint">{domain === "ESIC" ? "Descreva de forma objetiva a informação ou documento que deseja acessar." : "Descreva os fatos com clareza e forneça as informações necessárias para análise."}</span><span className="hl-help" id="description-count">{form.description.length} de 10.000 caracteres · mínimo 20</span><FieldError id="description-error">{errors.description}</FieldError></div>}
            {step === "attachments" && <section className="hl-attachments">
              <div className="hl-info"><ShieldCheck size={18} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: 8 }} />Anexe somente documentos relacionados à manifestação. Remova senhas dos arquivos e evite dados pessoais desnecessários. Os anexos ficam privados e acessíveis apenas à equipe autorizada da unidade responsável.</div>
              <div className="hl-field">
                <label htmlFor="public-attachments">Arquivos (opcional)</label>
                <input id="public-attachments" className="hl-control" type="file" multiple
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  disabled={uploadingAttachments || form.attachments.length >= (config?.attachments.maximumFiles ?? 5)}
                  onChange={async (event) => {
                    const files = Array.from(event.currentTarget.files ?? []);
                    event.currentTarget.value = "";
                    setAttachmentError("");
                    const maxFiles = config?.attachments.maximumFiles ?? 5;
                    const maxFileBytes = config?.attachments.maximumFileBytes ?? 5 * 1024 * 1024;
                    const maxTotalBytes = config?.attachments.maximumTotalBytes ?? 10 * 1024 * 1024;
                    if (form.attachments.length + files.length > maxFiles) {
                      setAttachmentError(`Você pode anexar até ${maxFiles} arquivos.`);
                      return;
                    }
                    if (files.some((file) => file.size > maxFileBytes)) {
                      setAttachmentError("Cada arquivo pode ter no máximo 5 MB.");
                      return;
                    }
                    if (form.attachments.reduce((total, item) => total + item.byteLength, 0) +
                      files.reduce((total, file) => total + file.size, 0) > maxTotalBytes) {
                      setAttachmentError("O tamanho total dos anexos pode ser de até 10 MB.");
                      return;
                    }
                    setUploadingAttachments(true);
                    try {
                      const staged = await uploadPublicAttachments(files);
                      update({ attachments: [...form.attachments, ...staged] });
                    } catch (error) {
                      setAttachmentError(error instanceof PublicApiError ? error.message : "Não foi possível enviar os arquivos. Tente novamente.");
                    } finally {
                      setUploadingAttachments(false);
                    }
                  }} />
                <span className="hl-help">PDF, JPG, JPEG ou PNG · até {config?.attachments.maximumFiles ?? 5} arquivos · 5 MB por arquivo · 10 MB no total.</span>
                {uploadingAttachments && <p className="hl-help" role="status">Enviando anexos com segurança…</p>}
                {attachmentError && <div className="hl-alert" role="alert">{attachmentError}</div>}
                {form.attachments.length > 0 && <ul className="hl-attachment-list" aria-label="Arquivos anexados">
                  {form.attachments.map((attachment) => <li key={attachment.id}>
                    <FileText size={17} aria-hidden="true" />
                    <span>{attachment.name} · {(attachment.byteLength / (1024 * 1024)).toFixed(2)} MB</span>
                    <button type="button" className="hl-button hl-button-link" aria-label={`Remover ${attachment.name}`}
                      disabled={uploadingAttachments || Boolean(removingAttachmentId)}
                      onClick={async () => {
                        setAttachmentError("");
                        setRemovingAttachmentId(attachment.id);
                        try {
                          await deletePublicAttachment(attachment);
                          update({ attachments: form.attachments.filter((item) => item.id !== attachment.id) });
                        } catch {
                          setAttachmentError("Não foi possível remover o arquivo agora. Tente novamente.");
                        } finally {
                          setRemovingAttachmentId("");
                        }
                      }}>
                      <Trash2 size={16} aria-hidden="true" /> Remover
                    </button>
                  </li>)}
                </ul>}
                {!uploadingAttachments && form.attachments.length < (config?.attachments.maximumFiles ?? 5) &&
                  <label className="hl-button hl-button-secondary hl-file-picker" htmlFor="public-attachments"><Upload size={17} aria-hidden="true" />Selecionar arquivos</label>}
              </div>
            </section>}
            {step === "priority" && <>
              <fieldset id="age60Plus" tabIndex={-1} className="hl-eligibility-field">
                <legend>Você tem 60 anos ou mais? <span aria-hidden="true">*</span></legend>
                <div className="hl-eligibility-options" role="radiogroup" aria-label="Você tem 60 anos ou mais?" aria-describedby={errors.age60Plus ? "age60Plus-error" : undefined}>
                  {[{ value: true, label: "Sim" }, { value: false, label: "Não" }].map((choice) =>
                    <label key={choice.label} className="hl-eligibility-choice">
                      <input type="radio" name="age60Plus" value={String(choice.value)} checked={form.priorityEligibility.age60Plus === choice.value}
                        onChange={() => update({ priorityEligibility: { ...form.priorityEligibility, age60Plus: choice.value, ...(choice.value ? {} : { dateOfBirth: "" }) } })} />
                      <span>{choice.label}</span>
                    </label>)}
                </div>
                <FieldError id="age60Plus-error">{errors.age60Plus}</FieldError>
              </fieldset>
              <fieldset id="hasDisability" tabIndex={-1} className="hl-eligibility-field">
                <legend>Você é uma pessoa com deficiência? <span aria-hidden="true">*</span></legend>
                <div className="hl-eligibility-options" role="radiogroup" aria-label="Você é uma pessoa com deficiência?" aria-describedby={errors.hasDisability ? "hasDisability-error" : undefined}>
                  {[{ value: true, label: "Sim" }, { value: false, label: "Não" }].map((choice) =>
                    <label key={choice.label} className="hl-eligibility-choice">
                      <input type="radio" name="hasDisability" value={String(choice.value)} checked={form.priorityEligibility.hasDisability === choice.value}
                        onChange={() => update({ priorityEligibility: { ...form.priorityEligibility, hasDisability: choice.value } })} />
                      <span>{choice.label}</span>
                    </label>)}
                </div>
                <FieldError id="hasDisability-error">{errors.hasDisability}</FieldError>
              </fieldset>
              {age60Plus && <>
                {form.identificationMode === "ANONYMOUS" && <div className="hl-alert" role="note">A data de nascimento pode identificar você. Para solicitar prioridade por idade, volte à etapa Identificação e escolha se deseja registrar com seus dados.</div>}
                <div className="hl-field">
                  <label htmlFor="dateOfBirth">Data de nascimento <span aria-hidden="true">*</span></label>
                  <input id="dateOfBirth" className="hl-control" type="date" max={today} value={form.priorityEligibility.dateOfBirth}
                    onChange={(event) => update({ priorityEligibility: { ...form.priorityEligibility, dateOfBirth: event.target.value } })}
                    aria-invalid={!!errors.dateOfBirth} aria-describedby={errors.dateOfBirth ? "dateOfBirth-error" : "dateOfBirth-help"} />
                  <FieldError id="dateOfBirth-error">{errors.dateOfBirth}</FieldError>
                  {!errors.dateOfBirth && <span className="hl-help" id="dateOfBirth-help">Necessária para confirmar o enquadramento por idade.</span>}
                </div>
              </>}
              <p className="hl-help">As informações serão usadas para analisar a prioridade e encaminhadas à equipe responsável. A data de nascimento só é solicitada quando você informa ter 60 anos ou mais; esses dados não aparecem na consulta pública.</p>
              <p className="hl-help">A solicitação está sujeita à análise e ao enquadramento nas hipóteses legais aplicáveis. Informar os dados não significa que a prioridade foi concedida.</p>
            </>}
            {step === "review" && <div className="hl-review">
              <dl className="hl-review-item"><dt>Tipo</dt><dd>{selectedType?.label ?? "—"}</dd></dl>
              <dl className="hl-review-item"><dt>Identificação</dt><dd>{form.identificationMode === "ANONYMOUS" ? "Sem dados de identificação" : `${form.name} · ${form.email}`}</dd></dl>
              <dl className="hl-review-item"><dt>Unidade</dt><dd>{selectedUnit?.name ?? "—"}</dd></dl>
              <dl className="hl-review-item"><dt>Assunto / categoria</dt><dd>{selectedSubject?.name ?? "—"}{selectedCategory ? ` / ${selectedCategory.name}` : ""}</dd></dl>
              <dl className="hl-review-item"><dt>{domain === "ESIC" ? "Pedido de informação" : "Manifestação"}</dt><dd>{form.description}</dd></dl>
              <dl className="hl-review-item"><dt>Anexos</dt><dd>{form.attachments.length ? form.attachments.map((item) => item.name).join(", ") : "Nenhum documento anexado."}</dd></dl>
              <dl className="hl-review-item"><dt>Prioridade</dt><dd>{priorityRequested
                ? `Solicitada: ${[
                  age60Plus ? `60 anos ou mais (nascimento: ${form.priorityEligibility.dateOfBirth.split("-").reverse().join("/")})` : "",
                  form.priorityEligibility.hasDisability ? "pessoa com deficiência" : "",
                ].filter(Boolean).join("; ")}.`
                : "Não solicitada."}</dd></dl>
              <div className="hl-info">Confira os dados. O registro definitivo só será feito ao selecionar “Registrar manifestação”.</div>
              {!deadlineReady && <div className="hl-alert">Este tipo não está recebendo registros neste momento. O envio só será liberado quando a instituição configurar oficialmente o prazo e habilitar o recebimento.</div>}
            </div>}
            <div className="hl-step-actions">
              <button type="button" className="hl-button hl-button-secondary" onClick={goBack} disabled={currentIndex === 0}><ArrowLeft size={17} aria-hidden="true" />Voltar</button>
              {step === "review" ?
                <button type="button" className="hl-button hl-button-primary" onClick={submit} disabled={submitting || !canRegister}>{submitting ? "Registrando…" : "Registrar manifestação"} <Check size={17} aria-hidden="true" /></button> :
                <button type="submit" className="hl-button hl-button-primary" disabled={step === "attachments" && (uploadingAttachments || Boolean(removingAttachmentId))}>{step === "priority" ? "Revisar manifestação" : "Continuar"} <ArrowRight size={17} aria-hidden="true" /></button>}
            </div>
          </form>}
      </div>
    </main>
  );
}