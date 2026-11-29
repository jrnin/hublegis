import type { ZodType } from "zod";
import { DomainError } from "../errors";
import {
  allocationSchema,
  amendmentSchema,
  auditEventSchema,
  budgetExerciseSchema,
  budgetExecutionSchema,
  beneficiarySchema,
  documentMetadataSchema,
  institutionalMembershipSchema,
  integrationEventSchema,
  moneySchema,
  municipalitySchema,
  organizationSchema,
  parliamentaryAuthorSchema,
  reassignmentSchema,
  technicalImpedimentSchema,
  type Allocation,
  type Amendment,
  type Beneficiary,
} from "../schemas";

export function parseDomain<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new DomainError("VALIDATION", issue?.message ?? "Dados de domínio inválidos.", issue?.path.join("."));
  }
  return result.data;
}

export const parseAmendment = (value: unknown) => parseDomain(amendmentSchema, value);
export const parseMunicipality = (value: unknown) => parseDomain(municipalitySchema, value);
export const parseOrganization = (value: unknown) => parseDomain(organizationSchema, value);
export const parseBudgetExercise = (value: unknown) => parseDomain(budgetExerciseSchema, value);
export const parseMembership = (value: unknown) => parseDomain(institutionalMembershipSchema, value);
export const parseAuthor = (value: unknown) => parseDomain(parliamentaryAuthorSchema, value);
export const parseMoney = (value: unknown) => parseDomain(moneySchema, value);
export const parseBeneficiary = (value: unknown) => parseDomain(beneficiarySchema, value);
export const parseAllocation = (value: unknown) => parseDomain(allocationSchema, value);
export const parseTechnicalImpediment = (value: unknown) => parseDomain(technicalImpedimentSchema, value);
export const parseReassignment = (value: unknown) => parseDomain(reassignmentSchema, value);
export const parseBudgetExecution = (value: unknown) => parseDomain(budgetExecutionSchema, value);
export const parseDocumentMetadata = (value: unknown) => parseDomain(documentMetadataSchema, value);
export const parseAuditEvent = (value: unknown) => parseDomain(auditEventSchema, value);
export const parseIntegrationEvent = (value: unknown) => parseDomain(integrationEventSchema, value);

/** Exact decimal-text conversion. Scale is mandatory; no locale/currency is guessed. */
export function decimalToMinorUnits(decimal: string, fractionDigits: number): number {
  if (!Number.isInteger(fractionDigits) || fractionDigits < 0 || fractionDigits > 9)
    throw new DomainError("VALIDATION", "A escala monetária deve ser informada entre 0 e 9.");
  if (typeof decimal !== "string" || !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(decimal))
    throw new DomainError("VALIDATION", "Valor decimal inválido; use ponto e sem notação exponencial.");

  const negative = decimal.startsWith("-");
  const unsigned = negative ? decimal.slice(1) : decimal;
  const [whole, fraction = ""] = unsigned.split(".");
  if (fraction.length > fractionDigits)
    throw new DomainError("VALIDATION", "O valor contém casas decimais além da escala informada.");
  const paddedFraction = fraction.padEnd(fractionDigits, "0");
  const unitsDigits = `${whole}${paddedFraction}`.replace(/^0+(?=\d)/, "");
  const maxSafeDigits = String(Number.MAX_SAFE_INTEGER);
  if (unitsDigits.length > maxSafeDigits.length ||
      (unitsDigits.length === maxSafeDigits.length && unitsDigits > maxSafeDigits))
    throw new DomainError("VALIDATION", "Valor monetário fora da faixa inteira segura.");
  if (/^0+$/.test(unitsDigits)) return 0;
  const signedDigits = negative ? `-${unitsDigits}` : unitsDigits;
  const amountMinorUnits = Number(signedDigits);
  if (!Number.isSafeInteger(amountMinorUnits))
    throw new DomainError("VALIDATION", "Valor monetário fora da faixa inteira segura.");
  return amountMinorUnits;
}

export function minorUnitsToDecimal(amountMinorUnits: number, fractionDigits: number): string {
  if (!Number.isSafeInteger(amountMinorUnits) ||
      !Number.isInteger(fractionDigits) || fractionDigits < 0 || fractionDigits > 9)
    throw new DomainError("VALIDATION", "Valor ou escala monetária inválida.");
  const signedDigits = String(amountMinorUnits);
  const negative = signedDigits.startsWith("-");
  const magnitude = (negative ? signedDigits.slice(1) : signedDigits).padStart(fractionDigits + 1, "0");
  if (fractionDigits === 0) return `${negative ? "-" : ""}${magnitude}`;
  const splitAt = magnitude.length - fractionDigits;
  return `${negative ? "-" : ""}${magnitude.slice(0, splitAt)}.${magnitude.slice(splitAt)}`;
}

export function validateAmendmentStructure(input: {
  amendment: Amendment;
  municipality: unknown;
  organizations: readonly unknown[];
  authors: readonly unknown[];
  allocations: readonly Allocation[];
  beneficiaries: readonly Beneficiary[];
}): void {
  const amendment = parseAmendment(input.amendment);
  const municipality = parseMunicipality(input.municipality);
  if (municipality.id !== amendment.municipalityId)
    throw new DomainError("STRUCTURAL_INTEGRITY", "Município da emenda não corresponde ao contexto.", "municipality");

  const organizations = input.organizations.map(parseOrganization);
  const organizationById = new Map(organizations.map((organization) => [organization.id, organization]));
  if (organizationById.size !== organizations.length)
    throw new DomainError("STRUCTURAL_INTEGRITY", "A lista de organizações contém identificadores repetidos.", "organizations");
  if (organizations.some((organization) => organization.municipalityId !== municipality.id))
    throw new DomainError("STRUCTURAL_INTEGRITY", "Organização vinculada a outro município.", "organizations");

  const authors = input.authors.map(parseAuthor);
  const authorIds = new Set(authors.map((author) => author.id));
  if (authorIds.size !== authors.length)
    throw new DomainError("STRUCTURAL_INTEGRITY", "A lista de autores contém identificadores repetidos.", "authors");
  if (authors.some((author) => !organizationById.has(author.organizationId)))
    throw new DomainError("STRUCTURAL_INTEGRITY", "Organização do autor não foi informada.", "authors");
  if (amendment.authorIds.some((id) => !authorIds.has(id)))
    throw new DomainError("STRUCTURAL_INTEGRITY", "Autor da emenda não foi informado.", "authors");

  const beneficiariesList = input.beneficiaries.map(parseBeneficiary);
  const beneficiaries = new Set(beneficiariesList.map((value) => value.id));
  if (beneficiaries.size !== beneficiariesList.length)
    throw new DomainError("STRUCTURAL_INTEGRITY", "A lista de beneficiários contém identificadores repetidos.", "beneficiaries");
  const allocationIds = new Set<string>();
  for (const allocation of input.allocations) {
    parseAllocation(allocation);
    if (allocationIds.has(allocation.id))
      throw new DomainError("STRUCTURAL_INTEGRITY", "Identificador de destinação duplicado.", "allocations");
    allocationIds.add(allocation.id);
    if (allocation.amendmentId !== amendment.id)
      throw new DomainError("STRUCTURAL_INTEGRITY", "Destinação vinculada a outra emenda.", "allocations");
    if (!beneficiaries.has(allocation.beneficiaryId))
      throw new DomainError("STRUCTURAL_INTEGRITY", "Beneficiário da destinação não foi informado.", "beneficiaries");
  }
}

export function validateIntegrationEventContext(
  value: unknown,
  organizationValues: readonly unknown[],
): void {
  const event = parseIntegrationEvent(value);
  const organizations = organizationValues.map(parseOrganization);
  const byId = new Map(organizations.map((organization) => [organization.id, organization]));
  if (byId.size !== organizations.length)
    throw new DomainError("STRUCTURAL_INTEGRITY", "A lista de organizações contém identificadores repetidos.", "organizations");
  for (const organizationId of [event.sourceOrganizationId, event.destinationOrganizationId]) {
    const organization = byId.get(organizationId);
    if (!organization)
      throw new DomainError("STRUCTURAL_INTEGRITY", "Organização do evento não foi informada.", "organizations");
    if (organization.municipalityId !== event.municipalityId)
      throw new DomainError("STRUCTURAL_INTEGRITY", "Organização do evento pertence a outro município.", "organizations");
  }
}
