import { and, asc, desc, eq, getTableColumns, inArray, or, sql, type SQLWrapper } from "drizzle-orm";
import {
  ouvidoriaAdministrativeUnits,
  ouvidoriaAuditEvents,
  ouvidoriaCategories,
  ouvidoriaManifestants,
  ouvidoriaManifestationAttachments,
  ouvidoriaManifestationTypes,
  ouvidoriaManifestations,
  ouvidoriaPriorityRequests,
  ouvidoriaSubjects,
  ouvidoriaTimelineEvents,
  ouvidoriaWorkflowStates,
  ouvidoriaWorkflowTransitions,
} from "@shared/schema";
import { db } from "../db";
import { ManifestationStoreError } from "./errors";
import { selectRows } from "./selectRows";
import { canExtendDeadline, remainingExtensionDays } from "./deadlineExtension";
import {
  calculateBaseDeadline,
  canAccessManifestation,
  canManageModuleConfiguration,
  canTransition,
  type ManifestationDomain,
} from "./domain";
import type {
  ManifestationStaffContext,
  ManifestationStaffStore,
} from "./manifestationApi";

export { ManifestationStoreError } from "./errors";

const httpError = (status: number, message: string): never => {
  throw new ManifestationStoreError(message, status);
};

type StaffRow = typeof ouvidoriaManifestations.$inferSelect;
type JsonRecord = Record<string, unknown>;

// Read timestamp-without-time-zone fields as PostgreSQL text. The HTTP transport
// can otherwise return ISO strings ending in Z, to which Drizzle appends a second
// timezone suffix, producing Invalid Date. Keep the column's UTC date decoder.
const manifestationFields = {
  ...getTableColumns(ouvidoriaManifestations),
  openedAt: sql<Date>`${ouvidoriaManifestations.openedAt}::text`.mapWith(ouvidoriaManifestations.openedAt),
  legalDueAt: sql<Date>`${ouvidoriaManifestations.legalDueAt}::text`.mapWith(ouvidoriaManifestations.legalDueAt),
  currentDueAt: sql<Date>`${ouvidoriaManifestations.currentDueAt}::text`.mapWith(ouvidoriaManifestations.currentDueAt),
  createdAt: sql<Date>`${ouvidoriaManifestations.createdAt}::text`.mapWith(ouvidoriaManifestations.createdAt),
  updatedAt: sql<Date>`${ouvidoriaManifestations.updatedAt}::text`.mapWith(ouvidoriaManifestations.updatedAt),
};

function asRecord(value: unknown): JsonRecord | undefined {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as JsonRecord;
  }
  return undefined;
}

function staffWhere(context: ManifestationStaffContext) {
  if (context.globalRole === "admin" || context.roles.some((role) => role.roleName === "OUVIDORIA_ADMIN")) {
    return undefined;
  }
  const clauses = [];
  const fullDomains: ManifestationDomain[] = [];
  if (context.roles.some((role) => role.roleName === "OUVIDORIA_GESTOR" && role.unitId === null)) {
    fullDomains.push("OUVIDORIA");
  }
  if (context.roles.some((role) => role.roleName === "SIC_GESTOR" && role.unitId === null)) {
    fullDomains.push("ESIC");
  }
  if (fullDomains.length) clauses.push(inArray(ouvidoriaManifestations.domain, fullDomains));

  const domainScopedUnits = new Map<ManifestationDomain, Set<string>>();
  const addUnits = (domain: ManifestationDomain, values: Iterable<string>) => {
    const set = domainScopedUnits.get(domain) ?? new Set<string>();
    Array.from(values).forEach((value) => set.add(value));
    if (set.size) domainScopedUnits.set(domain, set);
  };
  const hasOuvidoriaAttendant = context.roles.some((role) => role.roleName === "OUVIDORIA_ATENDENTE");
  const hasSicAttendant = context.roles.some((role) => role.roleName === "SIC_ATENDENTE");
  const hasUnitResponsible = context.roles.some((role) => role.roleName === "UNIT_RESPONSIBLE");
  addUnits("OUVIDORIA", context.roles.filter((role) => role.roleName === "OUVIDORIA_GESTOR" && role.unitId).map((role) => role.unitId!));
  addUnits("ESIC", context.roles.filter((role) => role.roleName === "SIC_GESTOR" && role.unitId).map((role) => role.unitId!));
  if (hasOuvidoriaAttendant) {
    addUnits("OUVIDORIA", context.roles.filter((role) => role.roleName === "OUVIDORIA_ATENDENTE" && role.unitId).map((role) => role.unitId!));
    addUnits("OUVIDORIA", context.assignedUnitIds);
  }
  if (hasSicAttendant) {
    addUnits("ESIC", context.roles.filter((role) => role.roleName === "SIC_ATENDENTE" && role.unitId).map((role) => role.unitId!));
    addUnits("ESIC", context.assignedUnitIds);
  }
  if (hasUnitResponsible) {
    const units = context.roles.filter((role) => role.roleName === "UNIT_RESPONSIBLE" && role.unitId).map((role) => role.unitId!);
    addUnits("OUVIDORIA", units);
    addUnits("ESIC", units);
  }
  Array.from(domainScopedUnits.entries()).forEach(([domain, unitIds]) => {
    if (unitIds.size) {
      clauses.push(and(
        eq(ouvidoriaManifestations.domain, domain),
        inArray(ouvidoriaManifestations.administrativeUnitId, Array.from(unitIds)),
      ));
    }
  });
  return clauses.length
    ? or(...clauses)
    : eq(ouvidoriaManifestations.id, "00000000-0000-0000-0000-000000000000");
}

function notDeletedManifestation() {
  return sql`NOT EXISTS (
    SELECT 1 FROM ouvidoria_audit_events deleted
    WHERE deleted.entity_type='MANIFESTATION'
      AND deleted.entity_id=${ouvidoriaManifestations.id}::text
      AND deleted.action='MANIFESTATION_DELETED'
  )`;
}

function titleFor(record: Pick<StaffRow, "description">): string {
  const compact = record.description.replace(/\s+/g, " ").trim();
  return compact.length > 120 ? `${compact.slice(0, 117)}…` : compact;
}

export class DrizzleManifestationStore implements ManifestationStaffStore {
  constructor(private readonly database: typeof db = db) {}

  private rows<Row>(query: SQLWrapper & PromiseLike<Row[]>): Promise<Row[]> {
    return selectRows(query, this.database);
  }

  private async visibleRows(context: ManifestationStaffContext): Promise<StaffRow[]> {
    const filter = staffWhere(context);
    const query = this.database.select(manifestationFields).from(ouvidoriaManifestations);
    const rows = filter
      ? await this.rows(query.where(and(filter, notDeletedManifestation())).orderBy(desc(ouvidoriaManifestations.openedAt)))
      : await this.rows(query.where(notDeletedManifestation()).orderBy(desc(ouvidoriaManifestations.openedAt)));
    return rows.filter((row) => canAccessManifestation(
      context,
      row.domain as ManifestationDomain,
      row.administrativeUnitId,
    ));
  }

  private async staffDetail(record: StaffRow, context: ManifestationStaffContext) {
    const [[type], [subject], [category], [unit], [identity], [initialEvent], auditEvents, transitions, [state]] = await Promise.all([
      this.rows(this.database.select({ label: ouvidoriaManifestationTypes.label })
        .from(ouvidoriaManifestationTypes).where(eq(ouvidoriaManifestationTypes.id, record.manifestationTypeId))),
      this.rows(this.database.select({ name: ouvidoriaSubjects.name })
        .from(ouvidoriaSubjects).where(eq(ouvidoriaSubjects.id, record.subjectId))),
      record.categoryId
        ? this.rows(this.database.select({ name: ouvidoriaCategories.name }).from(ouvidoriaCategories)
          .where(eq(ouvidoriaCategories.id, record.categoryId)))
        : Promise.resolve([]),
      this.rows(this.database.select({ name: ouvidoriaAdministrativeUnits.name })
        .from(ouvidoriaAdministrativeUnits).where(eq(ouvidoriaAdministrativeUnits.id, record.administrativeUnitId))),
      this.rows(this.database.select({
        name: ouvidoriaManifestants.name,
        email: ouvidoriaManifestants.email,
        phone: ouvidoriaManifestants.phone,
      }).from(ouvidoriaManifestants).where(eq(ouvidoriaManifestants.manifestationId, record.id))),
      this.rows(this.database.select({
        publicDescription: ouvidoriaTimelineEvents.publicDescription,
        createdAt: sql<Date>`${ouvidoriaTimelineEvents.createdAt}::text`.mapWith(ouvidoriaTimelineEvents.createdAt),
      }).from(ouvidoriaTimelineEvents).where(and(
        eq(ouvidoriaTimelineEvents.manifestationId, record.id),
        eq(ouvidoriaTimelineEvents.eventType, "MANIFESTATION_CREATED"),
      ))),
      this.rows(this.database.select({
        ...getTableColumns(ouvidoriaAuditEvents),
        createdAt: sql<Date>`${ouvidoriaAuditEvents.createdAt}::text`.mapWith(ouvidoriaAuditEvents.createdAt),
      }).from(ouvidoriaAuditEvents).where(and(
        eq(ouvidoriaAuditEvents.entityType, "MANIFESTATION"),
        eq(ouvidoriaAuditEvents.entityId, record.id),
        inArray(ouvidoriaAuditEvents.action, ["MANIFESTATION_TRANSITIONED", "MANIFESTATION_DEADLINE_EXTENDED", "MANIFESTATION_WORKFLOW_SIMPLIFIED", "MANIFESTATION_RESPONSE_SENT", "MANIFESTATION_FORWARDED"]),
      )).orderBy(asc(ouvidoriaAuditEvents.createdAt))),
      this.rows(this.database.select().from(ouvidoriaWorkflowTransitions).where(and(
        eq(ouvidoriaWorkflowTransitions.domain, record.domain),
        eq(ouvidoriaWorkflowTransitions.fromState, record.status),
      ))),
      this.rows(this.database.select({ terminal: ouvidoriaWorkflowStates.terminal, label: ouvidoriaWorkflowStates.label })
        .from(ouvidoriaWorkflowStates).where(and(
          eq(ouvidoriaWorkflowStates.domain, record.domain),
          eq(ouvidoriaWorkflowStates.code, record.status),
        ))),
    ]);
    const isAdmin = context.globalRole === "admin" ||
      context.roles.some((role) => role.roleName === "OUVIDORIA_ADMIN");
    const [priorityRequest] = record.priorityRequested
      ? await this.rows(this.database.select({
        reason: ouvidoriaPriorityRequests.reason,
        status: ouvidoriaPriorityRequests.status,
      }).from(ouvidoriaPriorityRequests).where(eq(ouvidoriaPriorityRequests.manifestationId, record.id)))
      : [];
    const attachmentRows = await this.rows(this.database.select({
      id: ouvidoriaManifestationAttachments.id,
      originalName: ouvidoriaManifestationAttachments.originalName,
      verifiedMimeType: ouvidoriaManifestationAttachments.verifiedMimeType,
      byteLength: ouvidoriaManifestationAttachments.byteLength,
    }).from(ouvidoriaManifestationAttachments).where(and(
      eq(ouvidoriaManifestationAttachments.manifestationId, record.id),
      eq(ouvidoriaManifestationAttachments.state, "ATTACHED"),
    )).orderBy(asc(ouvidoriaManifestationAttachments.createdAt)));
    const days = Math.max(1, Math.ceil(
      (record.currentDueAt.getTime() - record.openedAt.getTime()) / (24 * 60 * 60 * 1000),
    ));
    const deadline = calculateBaseDeadline(record.openedAt, days, new Date());
    const history = [
      ...(initialEvent ? [{
        fromState: null,
        toState: record.status,
        internalNote: null,
        publicNote: initialEvent.publicDescription,
        actorId: null,
        createdAt: initialEvent.createdAt,
      }] : []),
      ...auditEvents.map((event) => {
        const before = asRecord(event.beforeState);
        const after = asRecord(event.afterState);
        const metadata = asRecord(event.metadata);
        return {
          action: event.action,
          previousDueAt: typeof before?.currentDueAt === "string" ? before.currentDueAt : null,
          newDueAt: typeof after?.currentDueAt === "string" ? after.currentDueAt : null,
          fromState: typeof before?.status === "string" ? before.status : null,
          toState: typeof after?.status === "string" ? after.status : record.status,
          internalNote: typeof metadata?.internalNote === "string" ? metadata.internalNote : null,
          publicNote: typeof metadata?.publicNote === "string" ? metadata.publicNote : null,
          actorId: event.actorId,
          createdAt: event.createdAt,
        };
      }),
    ].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    return {
      id: record.id,
      protocol: record.protocol,
      domain: record.domain,
      manifestationTypeId: record.manifestationTypeId,
      typeLabel: type?.label ?? "Manifestação",
      subjectId: record.subjectId,
      subjectName: subject?.name ?? null,
      categoryId: record.categoryId,
      categoryName: category?.name ?? null,
      unitId: record.administrativeUnitId,
      unitName: unit?.name ?? null,
      title: titleFor(record),
      description: record.description,
      isAnonymous: record.identificationMode === "ANONYMOUS",
      identity: identity ?? null,
      priorityRequest: priorityRequest ?? null,
      attachments: attachmentRows.map((attachment) => ({
        ...attachment,
        kind: auditEvents.some((event) => event.action === "MANIFESTATION_RESPONSE_SENT" &&
          Array.isArray((event.metadata as { attachmentIds?: string[] })?.attachmentIds) &&
          (event.metadata as { attachmentIds: string[] }).attachmentIds.includes(attachment.id))
          ? "response" : "citizen",
      })),
      state: record.status,
      isTerminal: state?.terminal ?? null,
      stateLabel: state?.label ?? record.status,
      legalDueAt: record.legalDueAt,
      currentDueAt: record.currentDueAt,
      deadlineStatus: deadline.deadlineStatus,
      receivedAt: record.openedAt,
      updatedAt: record.updatedAt,
      availableTransitions: transitions
        .filter((transition) => !transition.adminOnly || isAdmin)
        .map(({ toState, action }) => ({ toState, action })),
      canDelete: record.domain === "OUVIDORIA" &&
        canManageModuleConfiguration(context.globalRole, context.roles.map((role) => role.roleName)),
      extension: {
        allowed: canExtendDeadline(context, record.domain as ManifestationDomain, record.administrativeUnitId) &&
          state?.terminal === false && remainingExtensionDays(record.deadlineRuleSnapshot, record.legalDueAt, record.currentDueAt) > 0,
        remainingDays: remainingExtensionDays(record.deadlineRuleSnapshot, record.legalDueAt, record.currentDueAt),
      },
      history,
    };
  }

  async listStaffManifestations(context: ManifestationStaffContext) {
    const rows = await this.visibleRows(context);
    if (!rows.length) return [];
    const [states, units, forwarded] = await Promise.all([
      this.rows(this.database.select({
        domain: ouvidoriaWorkflowStates.domain,
        code: ouvidoriaWorkflowStates.code,
        label: ouvidoriaWorkflowStates.label,
        terminal: ouvidoriaWorkflowStates.terminal,
      }).from(ouvidoriaWorkflowStates)),
      this.rows(this.database.select({
        id: ouvidoriaAdministrativeUnits.id, name: ouvidoriaAdministrativeUnits.name,
      }).from(ouvidoriaAdministrativeUnits)),
      // Only the latest forwarding for each already-authorized manifestation.
      this.rows(this.database.selectDistinctOn([ouvidoriaAuditEvents.entityId], {
        entityId: ouvidoriaAuditEvents.entityId,
        beforeState: ouvidoriaAuditEvents.beforeState,
        afterState: ouvidoriaAuditEvents.afterState,
        metadata: ouvidoriaAuditEvents.metadata,
        createdAt: sql<Date>`${ouvidoriaAuditEvents.createdAt}::text`.mapWith(ouvidoriaAuditEvents.createdAt),
      }).from(ouvidoriaAuditEvents).where(and(
        eq(ouvidoriaAuditEvents.entityType, "MANIFESTATION"),
        eq(ouvidoriaAuditEvents.action, "MANIFESTATION_FORWARDED"),
        inArray(ouvidoriaAuditEvents.entityId, rows.map((record) => record.id)),
      )).orderBy(asc(ouvidoriaAuditEvents.entityId), desc(ouvidoriaAuditEvents.createdAt), desc(ouvidoriaAuditEvents.id))),
    ]);
    const stateInfo = new Map(states.map((state) => [`${state.domain}:${state.code}`, state]));
    const unitNames = new Map(units.map((unit) => [unit.id, unit.name]));
    const latestForwarding = new Map(forwarded.map((event) => [event.entityId, event]));
    return rows.map((record) => {
      const event = latestForwarding.get(record.id);
      const before = asRecord(event?.beforeState);
      const after = asRecord(event?.afterState);
      const metadata = asRecord(event?.metadata);
      // Older forwarding audits recorded IDs, but did not snapshot unit names.
      const nameFor = (snapshot: unknown, unitId: unknown) =>
        typeof snapshot === "string" && snapshot.trim() ? snapshot :
          typeof unitId === "string" ? unitNames.get(unitId) ?? null : null;
      return {
        id: record.id,
        protocol: record.protocol,
        domain: record.domain,
        title: titleFor(record),
        state: record.status,
        stateLabel: stateInfo.get(`${record.domain}:${record.status}`)?.label ?? record.status,
        isTerminal: stateInfo.get(`${record.domain}:${record.status}`)?.terminal ?? null,
        unitId: record.administrativeUnitId,
        unitName: unitNames.get(record.administrativeUnitId) ?? null,
        forwarding: event ? {
          fromUnitName: nameFor(metadata?.fromUnitName, before?.unitId),
          toUnitName: nameFor(metadata?.toUnitName, after?.unitId),
          forwardedAt: event.createdAt.toISOString(),
        } : null,
        isAnonymous: record.identificationMode === "ANONYMOUS",
        receivedAt: record.openedAt,
        currentDueAt: record.currentDueAt,
      };
    });
  }

  async getStaffManifestation(id: string, context: ManifestationStaffContext) {
    const [record] = await this.rows(this.database.select(manifestationFields).from(ouvidoriaManifestations)
      .where(and(eq(ouvidoriaManifestations.id, id), notDeletedManifestation())));
    if (!record || !canAccessManifestation(
      context,
      record.domain as ManifestationDomain,
      record.administrativeUnitId,
    )) return undefined;
    return this.staffDetail(record, context);
  }

  async getStaffAttachment(manifestationId: string, attachmentId: string, context: ManifestationStaffContext) {
    const [record] = await this.rows(this.database.select(manifestationFields).from(ouvidoriaManifestations)
      .where(and(eq(ouvidoriaManifestations.id, manifestationId), notDeletedManifestation())));
    if (!record || !canAccessManifestation(
      context,
      record.domain as ManifestationDomain,
      record.administrativeUnitId,
    )) return undefined;
    const [attachment] = await this.rows(this.database.select({
      id: ouvidoriaManifestationAttachments.id,
      originalName: ouvidoriaManifestationAttachments.originalName,
      verifiedMimeType: ouvidoriaManifestationAttachments.verifiedMimeType,
      byteLength: ouvidoriaManifestationAttachments.byteLength,
      privateObjectKey: ouvidoriaManifestationAttachments.privateObjectKey,
    }).from(ouvidoriaManifestationAttachments).where(and(
      eq(ouvidoriaManifestationAttachments.id, attachmentId),
      eq(ouvidoriaManifestationAttachments.manifestationId, manifestationId),
      eq(ouvidoriaManifestationAttachments.state, "ATTACHED"),
    )));
    return attachment;
  }

  async transitionManifestation(
    id: string,
    context: ManifestationStaffContext,
    transition: { toState: string; internalNote?: string; publicNote?: string },
    now: Date,
  ) {
    const [record] = await this.rows(this.database.select(manifestationFields).from(ouvidoriaManifestations)
      .where(and(eq(ouvidoriaManifestations.id, id), notDeletedManifestation())));
    if (!record || !canAccessManifestation(
      context,
      record.domain as ManifestationDomain,
      record.administrativeUnitId,
    )) return undefined;
    const availableTransitions = await this.rows(this.database.select().from(ouvidoriaWorkflowTransitions)
      .where(and(
        eq(ouvidoriaWorkflowTransitions.domain, record.domain),
        eq(ouvidoriaWorkflowTransitions.fromState, record.status),
        eq(ouvidoriaWorkflowTransitions.toState, transition.toState),
      )));
    const isAdmin = context.globalRole === "admin" ||
      context.roles.some((role) => role.roleName === "OUVIDORIA_ADMIN");
    if (!canTransition(availableTransitions, record.domain as ManifestationDomain, record.status, transition.toState, isAdmin)) {
      httpError(409, "Você não pode alterar esta manifestação para a situação selecionada.");
    }
    const [movedState] = await this.rows(this.database.select({
      id: ouvidoriaWorkflowStates.id,
      label: ouvidoriaWorkflowStates.label,
    })
      .from(ouvidoriaWorkflowStates).where(and(
        eq(ouvidoriaWorkflowStates.domain, record.domain),
        eq(ouvidoriaWorkflowStates.code, transition.toState),
      )));
    if (!movedState) httpError(409, "A situação selecionada não está configurada.");

    const beforeState = JSON.stringify({ status: record.status });
    const afterState = JSON.stringify({ status: transition.toState });
    const metadata = JSON.stringify({
      internalNote: transition.internalNote?.trim() || null,
      publicNote: transition.publicNote?.trim() || null,
    });
    const publicNote = transition.publicNote?.trim() || null;
    const result = await this.database.execute(sql`
      WITH moved AS (
        UPDATE ouvidoria_manifestations
        SET status = ${transition.toState}, updated_at = ${now}, version = version + 1
        WHERE id = ${id} AND status = ${record.status} AND version = ${record.version}
          AND ${notDeletedManifestation()}
          AND EXISTS (
            SELECT 1 FROM ouvidoria_workflow_transitions t
            WHERE t.domain=${record.domain} AND t.from_state=${record.status}
              AND t.to_state=${transition.toState} AND (NOT t.admin_only OR ${isAdmin})
          )
        RETURNING id
      ),
      timeline AS (
        INSERT INTO ouvidoria_timeline_events
          (manifestation_id, event_type, public_description, is_public, created_at)
        SELECT id, 'MANIFESTATION_STATUS_UPDATED', ${publicNote}, ${Boolean(publicNote)}, ${now}
        FROM moved
        RETURNING manifestation_id
      )
      , audit AS (INSERT INTO ouvidoria_audit_events
        (actor_id, action, entity_type, entity_id, before_state, after_state, metadata, created_at)
      SELECT ${context.userId}, 'MANIFESTATION_TRANSITIONED', 'MANIFESTATION', id::text,
        ${beforeState}::jsonb, ${afterState}::jsonb, ${metadata}::jsonb, ${now}
      FROM moved
      RETURNING entity_id)
      SELECT (SELECT count(*)::int FROM moved) AS updated_count,
        (SELECT count(*)::int FROM timeline) AS timeline_count,
        (SELECT count(*)::int FROM audit) AS audit_count
    `) as unknown as { rows: Array<{ updated_count: number }> };
    if (Number(result.rows?.[0]?.updated_count) !== 1) {
      httpError(409, "A manifestação mudou durante a atualização. Atualize a tela e tente novamente.");
    }
    const [updated] = await this.rows(this.database.select(manifestationFields).from(ouvidoriaManifestations)
      .where(eq(ouvidoriaManifestations.id, id)));
    if (!updated) return undefined;
    const detail = await this.staffDetail(updated, context);
    return detail ? { ...detail, stateLabel: movedState.label } : undefined;
  }

  async deleteManifestation(
    id: string,
    context: ManifestationStaffContext,
    reason: string,
    now: Date,
  ): Promise<void> {
    if (!canManageModuleConfiguration(context.globalRole, context.roles.map((role) => role.roleName))) {
      httpError(403, "Somente administradores da Ouvidoria podem excluir manifestações.");
    }
    const justification = reason.trim();
    if (justification.length < 5 || justification.length > 1000) {
      httpError(400, "Informe uma justificativa de 5 a 1000 caracteres.");
    }
    const result = await this.database.execute(sql`
      WITH previous AS MATERIALIZED (
        SELECT m.id,m.status,m.version
        FROM ouvidoria_manifestations m
        WHERE m.id=${id}::uuid AND m.domain='OUVIDORIA'
          AND NOT EXISTS (
            SELECT 1 FROM ouvidoria_audit_events deleted
            WHERE deleted.entity_type='MANIFESTATION'
              AND deleted.entity_id=m.id::text
              AND deleted.action='MANIFESTATION_DELETED'
          )
      ), removed AS (
        UPDATE ouvidoria_manifestations m
        SET version=m.version+1,updated_at=${now}
        FROM previous p
        WHERE m.id=p.id AND m.version=p.version
        RETURNING m.id,m.status,m.version,p.version AS previous_version
      ), audit AS (
        INSERT INTO ouvidoria_audit_events
          (actor_id,action,entity_type,entity_id,before_state,after_state,metadata,created_at)
        SELECT ${context.userId},'MANIFESTATION_DELETED','MANIFESTATION',id::text,
          jsonb_build_object('status',status,'version',previous_version),
          jsonb_build_object('deleted',true,'version',version),
          ${JSON.stringify({ reason: justification, publicTrackingDisabled: true })}::jsonb,
          ${now}
        FROM removed
        RETURNING id
      )
      SELECT (SELECT count(*)::int FROM removed) AS removed_count,
        (SELECT count(*)::int FROM audit) AS audit_count
    `);
    if (Number((result.rows[0] as { removed_count?: number } | undefined)?.removed_count) !== 1) {
      const [record] = await this.rows(this.database.select({
        domain: ouvidoriaManifestations.domain,
      }).from(ouvidoriaManifestations).where(eq(ouvidoriaManifestations.id, id)));
      if (record?.domain === "ESIC") {
        httpError(409, "A exclusão está disponível somente para manifestações da Ouvidoria.");
      }
      httpError(404, "Manifestação não encontrada ou já excluída.");
    }
  }

  async extendManifestationDeadline(
    id: string,
    context: ManifestationStaffContext,
    extension: { days: number; reason: string },
    now: Date,
  ) {
    const [record] = await this.rows(this.database.select(manifestationFields).from(ouvidoriaManifestations)
      .where(and(eq(ouvidoriaManifestations.id, id), notDeletedManifestation())));
    if (!record || !canAccessManifestation(context, record.domain as ManifestationDomain, record.administrativeUnitId)) {
      return undefined;
    }
    if (!canExtendDeadline(context, record.domain as ManifestationDomain, record.administrativeUnitId)) {
      httpError(403, "Seu papel não permite prorrogar o prazo desta manifestação.");
    }
    const reason = extension.reason.trim();
    if (!reason || reason.length > 5000) httpError(400, "Informe uma justificativa de até 5000 caracteres.");
    const remaining = remainingExtensionDays(record.deadlineRuleSnapshot, record.legalDueAt, record.currentDueAt);
    if (!Number.isInteger(extension.days) || extension.days < 1 || extension.days > remaining) {
      httpError(409, `A prorrogação excede o limite disponível de ${remaining} dia(s).`);
    }
    const newDueAt = new Date(record.currentDueAt.getTime() + extension.days * 86400000);
    const publicNote = `Prazo prorrogado em ${extension.days} dia(s). Nova data: ${newDueAt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.`;
    // Optimistic version check serializes competing extensions/transitions. All three
    // writes are one statement; the SELECT envelope also works with Neon HTTP.
    const result = await this.database.execute(sql`
      WITH moved AS (
        UPDATE ouvidoria_manifestations m
        SET current_due_at = current_due_at + ${extension.days} * interval '1 day',
          updated_at = ${now}, version = version + 1
        WHERE m.id = ${id} AND m.version = ${record.version}
          AND NOT EXISTS (
            SELECT 1 FROM ouvidoria_audit_events deleted
            WHERE deleted.entity_type='MANIFESTATION'
              AND deleted.entity_id=m.id::text
              AND deleted.action='MANIFESTATION_DELETED'
          )
          AND m.deadline_rule_snapshot = ${JSON.stringify(record.deadlineRuleSnapshot)}::jsonb
          AND m.current_due_at + ${extension.days} * interval '1 day'
            <= m.legal_due_at + ${(record.deadlineRuleSnapshot as JsonRecord).extensionDays as number} * interval '1 day'
          AND EXISTS (
            SELECT 1 FROM ouvidoria_workflow_states s
            WHERE s.domain = m.domain AND s.code = m.status AND NOT s.terminal
          )
        RETURNING id
      ), timeline AS (
        INSERT INTO ouvidoria_timeline_events
          (manifestation_id, event_type, public_description, is_public, created_at)
        SELECT id, 'MANIFESTATION_DEADLINE_EXTENDED', ${publicNote}, true, ${now} FROM moved
        RETURNING id
      ), audit AS (
        INSERT INTO ouvidoria_audit_events
          (actor_id, action, entity_type, entity_id, before_state, after_state, metadata, created_at)
        SELECT ${context.userId}, 'MANIFESTATION_DEADLINE_EXTENDED', 'MANIFESTATION', id::text,
          ${JSON.stringify({ status: record.status, currentDueAt: record.currentDueAt.toISOString() })}::jsonb,
          ${JSON.stringify({ status: record.status, currentDueAt: newDueAt.toISOString() })}::jsonb,
          ${JSON.stringify({ days: extension.days, internalNote: reason, publicNote })}::jsonb, ${now}
        FROM moved RETURNING id
      )
      SELECT (SELECT count(*)::int FROM moved) AS updated_count,
        (SELECT count(*)::int FROM timeline) AS timeline_count,
        (SELECT count(*)::int FROM audit) AS audit_count
    `);
    if (Number((result.rows[0] as { updated_count?: number } | undefined)?.updated_count) !== 1) {
      httpError(409, "A manifestação mudou ou está encerrada. Atualize a tela e tente novamente.");
    }
    return this.getStaffManifestation(id, context);
  }
}