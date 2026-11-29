import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  evaluateAuthorization,
  type AuthorizationPolicy,
  type AuthenticatedInstitutionalIdentity,
  type InstitutionalAuthorizationContext,
} from "../domain/authorization";
import {
  amendmentStatusSchema,
  beneficiarySchema,
  moneySchema,
  type AmendmentStatus,
  type AuditEvent,
  type Beneficiary,
  type IntegrationEvent,
  type Money,
} from "../domain/schemas";
import { decimalToMinorUnits } from "../domain/validators";
import type { InstitutionalMembership, Municipality, Organization } from "../domain/types";

const text = (max: number) => z.string().trim().min(1).max(max);
const opaqueId = text(256);

export const draftFormSchema = z.object({
  exerciseYear: z.number().int().min(1900).max(2200),
  number: text(100),
  authorIds: z.array(opaqueId).min(1).max(50).refine(
    (ids) => new Set(ids).size === ids.length,
    "Não repita a autoria.",
  ),
  description: text(5000),
  justification: text(10000),
  proposedAmount: z.string().trim().regex(
    /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/,
    "Informe o valor usando ponto como separador decimal.",
  ),
  currency: z.string().regex(/^[A-Z]{3}$/, "Informe o código monetário."),
  fractionDigits: z.number().int().min(0).max(9),
  recipient: z.object({
    kind: z.enum(["individual", "legal_entity", "other"]),
    displayName: text(500),
    externalReference: z.string().trim().min(1).max(128).optional(),
  }).strict(),
  applicationArea: text(500),
  destinationObject: text(5000),
}).strict();

export const draftListQuerySchema = z.object({
  q: z.string().trim().max(200).default(""),
  exerciseYear: z.number().int().min(1900).max(2200).optional(),
  status: amendmentStatusSchema.optional(),
  page: z.number().int().min(1).max(100000).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
}).strict();

export type DraftForm = z.infer<typeof draftFormSchema>;
export type DraftListQuery = z.infer<typeof draftListQuerySchema>;

const instantSchema = z.string().datetime({ offset: true });
export const draftRecordSchema = z.object({
  id: z.string().uuid(),
  allocationId: z.string().uuid(),
  municipalityId: z.string().uuid(),
  organizationId: z.string().uuid(),
  exerciseYear: z.number().int().min(1900).max(2200),
  number: text(100),
  status: amendmentStatusSchema,
  authorIds: z.array(opaqueId).min(1).max(50),
  description: text(5000),
  justification: text(10000),
  proposedAmount: moneySchema,
  recipient: beneficiarySchema,
  applicationArea: text(500),
  destinationObject: text(5000),
  version: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  createdAt: instantSchema,
  updatedAt: instantSchema,
}).strict();

export type DraftRecord = {
  id: string;
  allocationId: string;
  municipalityId: string;
  organizationId: string;
  exerciseYear: number;
  number: string;
  status: AmendmentStatus;
  authorIds: string[];
  description: string;
  justification: string;
  proposedAmount: Money;
  recipient: Beneficiary;
  applicationArea: string;
  destinationObject: string;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type DraftHistoryEntry = {
  version: number;
  action: "created" | "updated";
  recordedAt: string;
  actorId: string;
  snapshot: DraftRecord;
};

export const draftHistoryEntrySchema = z.object({
  version: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  action: z.enum(["created", "updated"]),
  recordedAt: instantSchema,
  actorId: opaqueId,
  snapshot: draftRecordSchema,
}).strict();

export type DraftDetail = {
  record: DraftRecord;
  history: DraftHistoryEntry[];
};

export type DraftBundle = {
  record: DraftRecord;
  revisionId: string;
  event: IntegrationEvent;
  audit: AuditEvent;
  historyEntry: DraftHistoryEntry;
};

export type DraftUpdateBundle = DraftBundle & { expectedVersion: number };

/**
 * Repository writes must persist the aggregate, relationship rows, immutable
 * revision, domain event, and audit event atomically. Physical deletion is not
 * part of this port.
 */
export interface DraftRepository {
  list(
    scope: { municipalityId: string; organizationId: string },
    query: DraftListQuery,
  ): Promise<{ items: DraftRecord[]; total: number }>;
  get(
    scope: { municipalityId: string; organizationId: string },
    id: string,
  ): Promise<DraftDetail | null>;
  createAtomic(bundle: DraftBundle): Promise<void>;
  updateAtomic(bundle: DraftUpdateBundle): Promise<boolean>;
}

export type DraftActor = {
  identity: AuthenticatedInstitutionalIdentity;
  context: InstitutionalAuthorizationContext;
  membership: InstitutionalMembership;
  municipality: Municipality;
  organization: Organization;
};

export type DraftServiceOptions = {
  repository: DraftRepository;
  policy: AuthorizationPolicy;
  /** Required; no security classification is inferred by this module. */
  classification: string;
  now?: () => string;
  uuid?: () => string;
};

export class DraftApplicationError extends Error {
  constructor(
    public readonly code:
      | "FORBIDDEN"
      | "NOT_FOUND"
      | "CONFLICT"
      | "DRAFT_NOT_EDITABLE"
      | "CONFIGURATION_REQUIRED",
    message: string,
  ) {
    super(message);
    this.name = "DraftApplicationError";
  }
}

function authorize(
  options: DraftServiceOptions,
  actor: DraftActor,
  action: string,
  id: string,
  status?: string,
): void {
  const now = (options.now ?? (() => new Date().toISOString()))();
  const decision = evaluateAuthorization({
    identity: actor.identity,
    context: actor.context,
    membership: actor.membership,
    municipality: actor.municipality,
    organization: actor.organization,
    resource: {
      type: "amendment",
      id,
      municipalityId: actor.context.municipalityId,
      organizationId: actor.context.organizationId,
      ...(status ? { state: status } : {}),
    },
    action,
    policy: options.policy,
    now,
    correlationId: (options.uuid ?? randomUUID)(),
  });
  if (!decision.allowed) {
    throw new DraftApplicationError("FORBIDDEN", "Acesso institucional não autorizado.");
  }
}

function buildRecord(
  actor: DraftActor,
  input: DraftForm,
  id: string,
  allocationId: string,
  recipientId: string,
  version: number,
  createdAt: string,
  updatedAt: string,
): DraftRecord {
  return {
    id,
    allocationId,
    municipalityId: actor.context.municipalityId,
    organizationId: actor.context.organizationId,
    exerciseYear: input.exerciseYear,
    number: input.number,
    status: "elaboration",
    authorIds: [...input.authorIds],
    description: input.description,
    justification: input.justification,
    proposedAmount: moneySchema.parse({
      amountMinorUnits: decimalToMinorUnits(input.proposedAmount, input.fractionDigits),
      currency: input.currency,
      fractionDigits: input.fractionDigits,
    }),
    recipient: beneficiarySchema.parse({
      id: recipientId,
      kind: input.recipient.kind,
      displayName: input.recipient.displayName,
      ...(input.recipient.externalReference
        ? { externalReference: input.recipient.externalReference }
        : {}),
    }),
    applicationArea: input.applicationArea,
    destinationObject: input.destinationObject,
    version,
    createdAt,
    updatedAt,
  };
}

function makeBundle(
  options: DraftServiceOptions,
  actor: DraftActor,
  record: DraftRecord,
  action: "created" | "updated",
): DraftBundle {
  if (!options.classification.trim()) {
    throw new DraftApplicationError(
      "CONFIGURATION_REQUIRED",
      "A classificação institucional do evento precisa ser aprovada e configurada.",
    );
  }
  const now = record.updatedAt;
  const eventId = (options.uuid ?? randomUUID)();
  const correlationId = (options.uuid ?? randomUUID)();
  const revisionId = (options.uuid ?? randomUUID)();
  const allocationId = (options.uuid ?? randomUUID)();
  const event: IntegrationEvent = {
    eventId,
    type: `emendas.draft.${action}`,
    version: record.version,
    municipalityId: record.municipalityId,
    sourceOrganizationId: record.organizationId,
    destinationOrganizationId: record.organizationId,
    occurredAt: now,
    correlationId,
    payload: { amendmentId: record.id, version: record.version, action },
    classification: options.classification,
  };
  const audit: AuditEvent = {
    id: (options.uuid ?? randomUUID)(),
    municipalityId: record.municipalityId,
    organizationId: record.organizationId,
    actorId: actor.identity.userId,
    action: `amendment.draft.${action}`,
    resourceType: "amendment",
    resourceId: record.id,
    occurredAt: now,
    correlationId,
    version: record.version,
  };
  if (!event.type.trim() || !event.classification.trim()) {
    throw new DraftApplicationError(
      "CONFIGURATION_REQUIRED",
      "Tipo e classificação do evento precisam estar configurados.",
    );
  }
  return {
    record,
    revisionId,
    event,
    audit,
    historyEntry: {
      version: record.version,
      action,
      recordedAt: now,
      actorId: actor.identity.userId,
      snapshot: structuredClone(record),
    },
  };
}

export function createDraftService(options: DraftServiceOptions) {
  const now = options.now ?? (() => new Date().toISOString());
  const uuid = options.uuid ?? randomUUID;

  return {
    async list(actor: DraftActor, rawQuery: unknown) {
      const query = draftListQuerySchema.parse(rawQuery);
      authorize(options, actor, "amendment.read", "amendment-list");
      return options.repository.list({
        municipalityId: actor.context.municipalityId,
        organizationId: actor.context.organizationId,
      }, query);
    },

    async detail(actor: DraftActor, id: string) {
      const detail = await options.repository.get({
        municipalityId: actor.context.municipalityId,
        organizationId: actor.context.organizationId,
      }, id);
      if (!detail) throw new DraftApplicationError("NOT_FOUND", "Emenda não encontrada.");
      authorize(options, actor, "amendment.read", id, detail.record.status);
      return detail;
    },

    async create(actor: DraftActor, rawInput: unknown) {
      const input = draftFormSchema.parse(rawInput);
      const id = uuid();
      authorize(options, actor, "amendment.draft.create", id, "elaboration");
      const timestamp = now();
      const record = buildRecord(
        actor,
        input,
        id,
        uuid(),
        uuid(),
        1,
        timestamp,
        timestamp,
      );
      const bundle = makeBundle(options, actor, record, "created");
      await options.repository.createAtomic(bundle);
      return record;
    },

    async update(
      actor: DraftActor,
      id: string,
      expectedVersion: number,
      rawInput: unknown,
    ) {
      if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
        throw new DraftApplicationError("CONFLICT", "Versão da emenda inválida.");
      }
      const input = draftFormSchema.parse(rawInput);
      const scope = {
        municipalityId: actor.context.municipalityId,
        organizationId: actor.context.organizationId,
      };
      const existing = await options.repository.get(scope, id);
      if (!existing) throw new DraftApplicationError("NOT_FOUND", "Emenda não encontrada.");
      if (existing.record.status !== "elaboration") {
        throw new DraftApplicationError(
          "DRAFT_NOT_EDITABLE",
          "Somente rascunhos podem ser editados nesta etapa.",
        );
      }
      authorize(options, actor, "amendment.draft.update", id, existing.record.status);
      if (existing.record.version !== expectedVersion) {
        throw new DraftApplicationError("CONFLICT", "O rascunho foi alterado. Atualize a página.");
      }
      const record = buildRecord(
        actor,
        input,
        id,
        existing.record.allocationId,
        existing.record.recipient.id,
        existing.record.version + 1,
        existing.record.createdAt,
        now(),
      );
      const bundle = {
        ...makeBundle(options, actor, record, "updated"),
        expectedVersion,
      };
      const saved = await options.repository.updateAtomic(bundle);
      if (!saved) {
        throw new DraftApplicationError("CONFLICT", "O rascunho foi alterado. Atualize a página.");
      }
      return record;
    },
  };
}

