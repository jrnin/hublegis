import type { PublicConfig, PublicReceipt, PublicSubject, PublicSubmissionInput, PublicType, PublicUnit, StagedPublicAttachment } from "@shared/ouvidoriaPublic";

export type Domain = "OUVIDORIA" | "ESIC";
export type StepKey = "type" | "identification" | "destination" | "description" | "attachments" | "priority" | "review" | "confirmation";
export type FormState = {
  typeId: string;
  identificationMode: "IDENTIFIED" | "ANONYMOUS";
  name: string;
  email: string;
  emailConfirmation: string;
  phone: string;
  privacyAcknowledged: boolean;
  unitId: string;
  subjectId: string;
  categoryId: string;
  description: string;
  priorityEligibility: { age60Plus: boolean | null; hasDisability: boolean | null; dateOfBirth: string };
  website: string;
  attachments: StagedPublicAttachment[];
};
export type ReceiptDetails = { receipt: PublicReceipt; unitName: string; typeLabel: string; domain: Domain; attachmentsCount?: number };
export const blankForm: FormState = {
  typeId: "", identificationMode: "IDENTIFIED", name: "", email: "", emailConfirmation: "",
  phone: "", privacyAcknowledged: false, unitId: "", subjectId: "", categoryId: "",
  description: "", priorityEligibility: { age60Plus: null, hasDisability: null, dateOfBirth: "" }, website: "", attachments: [],
};

export function eligibleTypes(config: PublicConfig | null, domain: Domain): PublicType[] {
  return config?.types.filter((type) => type.domain === domain) ?? [];
}
export function domainRegistrationAvailability(config: PublicConfig | null, domain: Domain): boolean | null {
  if (!config) return null;
  return eligibleTypes(config, domain).some((type) => type.registrationAvailable);
}
export function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeStyle: "short" }).format(date);
}
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}
export function selectType(form: FormState, type: PublicType): FormState {
  const canAnonymize = type.domain === "OUVIDORIA" && type.allowsAnonymous && !type.requiresIdentity;
  return {
    ...form,
    typeId: type.id,
    identificationMode: canAnonymize ? form.identificationMode : "IDENTIFIED",
    ...(form.identificationMode === "ANONYMOUS" && !canAnonymize
      ? { name: "", email: "", emailConfirmation: "", phone: "" }
      : {}),
  };
}
export function makeSubmission(form: FormState, domain: Domain): PublicSubmissionInput {
  const data: PublicSubmissionInput = {
    domain, typeId: form.typeId, unitId: form.unitId, subjectId: form.subjectId,
    categoryId: form.categoryId || null, identificationMode: form.identificationMode,
    privacyAcknowledged: form.privacyAcknowledged, description: form.description.trim(),
    priorityEligibility: {
      age60Plus: form.priorityEligibility.age60Plus === true,
      hasDisability: form.priorityEligibility.hasDisability === true,
      ...(form.priorityEligibility.age60Plus && form.priorityEligibility.dateOfBirth
        ? { dateOfBirth: form.priorityEligibility.dateOfBirth } : {}),
    },
    ...(form.attachments.length ? { attachments: form.attachments } : {}),
    website: form.website,
  };
  if (form.identificationMode === "IDENTIFIED") {
    data.identity = {
      name: form.name.trim(), email: form.email.trim().toLowerCase(),
      emailConfirmation: form.emailConfirmation.trim().toLowerCase(),
      ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
    };
  }
  return data;
}
export function lookupError(): string {
  return "Não foi possível localizar uma manifestação com os dados informados.";
}
export type DestinationData = { units: PublicUnit[]; subjects: PublicSubject[] };