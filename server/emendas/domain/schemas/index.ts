import { z } from "zod";

const uuidSchema = z.string().uuid();
const opaqueIdSchema = z.string().trim().min(1).max(256);
const nonEmptyText = z.string().trim().min(1).max(500);
const isValidIsoDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const isoDateSchema = z.string().refine(
  isValidIsoDate,
  "Data deve ser uma data ISO válida (AAAA-MM-DD).",
);
const isoInstantSchema = z.string().refine((value) => {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
  if (!match || !isValidIsoDate(match[1])) return false;
  const [, , hours, minutes, seconds, , , offsetHours, offsetMinutes] = match;
  if (Number(hours) > 23 || Number(minutes) > 59 || Number(seconds) > 59) return false;
  if (offsetHours !== undefined &&
      (Number(offsetHours) > 14 || Number(offsetMinutes) > 59 ||
        (Number(offsetHours) === 14 && Number(offsetMinutes) !== 0))) return false;
  return Number.isFinite(Date.parse(value));
}, "Data/hora deve ser ISO válida e incluir fuso horário explícito.");
const safeIntegerSchema = z.number().int().refine(Number.isSafeInteger, "Inteiro fora da faixa segura.");
const positiveVersionSchema = safeIntegerSchema.refine((value) => value > 0, "Versão deve ser positiva.");

export const municipalitySchema = z.object({
  id: uuidSchema,
  name: nonEmptyText,
  stateCode: z.string().regex(/^[A-Z]{2}$/),
  externalCode: z.string().trim().min(1).max(64).optional(),
}).strict();

export const organizationSchema = z.object({
  id: uuidSchema,
  municipalityId: uuidSchema,
  kind: z.enum(["chamber", "executive", "other"]),
  name: nonEmptyText,
  externalCode: z.string().trim().min(1).max(128).optional(),
}).strict();

export const institutionalMembershipSchema = z.object({
  id: uuidSchema,
  userId: opaqueIdSchema,
  organizationId: uuidSchema,
  status: z.enum(["active", "suspended", "revoked"]),
  validFrom: isoInstantSchema,
  validUntil: isoInstantSchema.nullable(),
}).strict().refine(
  (membership) => membership.validUntil === null || Date.parse(membership.validUntil) >= Date.parse(membership.validFrom),
  { message: "O fim da vigência não pode anteceder o início.", path: ["validUntil"] },
);

export const budgetExerciseSchema = z.object({
  year: z.number().int().min(1).max(9999),
  label: z.string().trim().min(1).max(100).optional(),
}).strict();

export const amendmentStatusSchema = z.enum([
  "elaboration",
  "proposition",
  "approval",
  "forwarding",
  "technical_analysis",
  "technical_impediment",
  "reallocation",
  "execution",
  "completion",
]);

export const amendmentSchema = z.object({
  id: uuidSchema,
  municipalityId: uuidSchema,
  exerciseYear: z.number().int().min(1900).max(2200),
  number: z.string().trim().min(1).max(100),
  status: amendmentStatusSchema,
  authorIds: z.array(opaqueIdSchema).min(1),
  version: positiveVersionSchema,
  createdAt: isoInstantSchema,
  updatedAt: isoInstantSchema,
}).strict().refine(
  (amendment) => new Set(amendment.authorIds).size === amendment.authorIds.length,
  { message: "A lista de autores contém identificadores repetidos.", path: ["authorIds"] },
);

export const parliamentaryAuthorSchema = z.object({
  id: opaqueIdSchema,
  displayName: nonEmptyText,
  organizationId: uuidSchema,
}).strict();

export const moneySchema = z.object({
  /** Integer in the explicitly selected minor unit; no floating-point amount. */
  amountMinorUnits: safeIntegerSchema,
  /** ISO-like currency code shape only; no currency/default is inferred. */
  currency: z.string().regex(/^[A-Z]{3}$/),
  /** Number of decimal places is supplied as domain configuration. */
  fractionDigits: z.number().int().min(0).max(9),
}).strict();

export const beneficiarySchema = z.object({
  id: uuidSchema,
  kind: z.enum(["individual", "legal_entity", "other"]),
  displayName: nonEmptyText,
  externalReference: z.string().trim().min(1).max(128).optional(),
}).strict();

export const allocationSchema = z.object({
  id: uuidSchema,
  amendmentId: uuidSchema,
  beneficiaryId: uuidSchema,
  description: nonEmptyText,
  amount: moneySchema,
}).strict();

export const technicalImpedimentSchema = z.object({
  id: uuidSchema,
  amendmentId: uuidSchema,
  reasonCode: nonEmptyText,
  description: nonEmptyText,
  reportedAt: isoInstantSchema,
  status: nonEmptyText,
}).strict();

export const reassignmentSchema = z.object({
  id: uuidSchema,
  amendmentId: uuidSchema,
  sourceAllocationId: uuidSchema,
  targetAllocationId: uuidSchema,
  amount: moneySchema,
  status: nonEmptyText,
  createdAt: isoInstantSchema,
}).strict().refine(
  (reassignment) => reassignment.sourceAllocationId !== reassignment.targetAllocationId,
  { message: "Origem e destino devem ser diferentes.", path: ["targetAllocationId"] },
);

export const budgetExecutionSchema = z.object({
  id: uuidSchema,
  amendmentId: uuidSchema,
  allocationId: uuidSchema,
  stage: nonEmptyText,
  amount: moneySchema,
  recordedAt: isoInstantSchema,
  externalReference: z.string().trim().min(1).max(128).optional(),
}).strict();

export const documentMetadataSchema = z.object({
  id: uuidSchema,
  ownerType: nonEmptyText,
  ownerId: uuidSchema,
  fileName: nonEmptyText,
  mediaType: z.string().trim().min(1).max(128),
  sizeBytes: safeIntegerSchema.refine((value) => value >= 0),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  classification: nonEmptyText,
  recordedAt: isoInstantSchema,
}).strict();

export const auditEventSchema = z.object({
  id: uuidSchema,
  municipalityId: uuidSchema,
  organizationId: uuidSchema,
  actorId: opaqueIdSchema,
  action: nonEmptyText,
  resourceType: nonEmptyText,
  resourceId: uuidSchema,
  occurredAt: isoInstantSchema,
  correlationId: uuidSchema,
  version: positiveVersionSchema,
}).strict();

const jsonValueSchema: z.ZodType<unknown> = z.lazy(() => z.union([
  z.null(),
  z.boolean(),
  z.number().finite(),
  z.string(),
  z.array(jsonValueSchema),
  z.record(jsonValueSchema),
]));

export const integrationEventSchema = z.object({
  eventId: uuidSchema,
  type: nonEmptyText,
  version: positiveVersionSchema,
  municipalityId: uuidSchema,
  sourceOrganizationId: uuidSchema,
  destinationOrganizationId: uuidSchema,
  occurredAt: isoInstantSchema,
  correlationId: uuidSchema,
  payload: z.record(jsonValueSchema),
  classification: nonEmptyText,
}).strict();

export const eventTransitionPolicySchema = z.array(z.tuple([
  amendmentStatusSchema,
  amendmentStatusSchema,
])).refine(
  (rules) => new Set(rules.map(([from, to]) => `${from}\u0000${to}`)).size === rules.length,
  "A política contém transições duplicadas.",
);

export const eventVersionSchema = z.object({
  previousVersion: safeIntegerSchema.refine((value) => value >= 0),
  nextVersion: positiveVersionSchema,
}).strict();

export type Municipality = z.infer<typeof municipalitySchema>;
export type Organization = z.infer<typeof organizationSchema>;
export type InstitutionalMembership = z.infer<typeof institutionalMembershipSchema>;
export type BudgetExercise = z.infer<typeof budgetExerciseSchema>;
export type AmendmentStatus = z.infer<typeof amendmentStatusSchema>;
export type Amendment = z.infer<typeof amendmentSchema>;
export type ParliamentaryAuthor = z.infer<typeof parliamentaryAuthorSchema>;
export type Money = z.infer<typeof moneySchema>;
export type Beneficiary = z.infer<typeof beneficiarySchema>;
export type Allocation = z.infer<typeof allocationSchema>;
export type TechnicalImpediment = z.infer<typeof technicalImpedimentSchema>;
export type Reassignment = z.infer<typeof reassignmentSchema>;
export type BudgetExecution = z.infer<typeof budgetExecutionSchema>;
export type DocumentMetadata = z.infer<typeof documentMetadataSchema>;
export type AuditEvent = z.infer<typeof auditEventSchema>;
export type IntegrationEvent = z.infer<typeof integrationEventSchema>;
export type EventTransitionPolicy = z.infer<typeof eventTransitionPolicySchema>;
