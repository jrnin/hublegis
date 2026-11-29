import { sql } from "drizzle-orm";
import { pgTable, uuid, text, varchar, bigint, timestamp, jsonb, unique, foreignKey, check, index } from "drizzle-orm/pg-core";
import { users } from "../../../../shared/schema";
import { organizations } from "./institutions";
import { amendments, scopeColumns } from "./amendments";

export const documents = pgTable("emendas_documents", {
  ...scopeColumns(),
  fileName: text("file_name").notNull(),
  mediaType: varchar("media_type", { length: 128 }).notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
  sha256: varchar("sha256", { length: 64 }).notNull(),
  classification: text("classification").notNull(),
  recordedAt: timestamp("recorded_at", { withTimezone: true, mode: "string" }).notNull(),
}, t => [
  unique("em_document_scope_uq").on(t.municipalityId, t.organizationId, t.id),
  foreignKey({ name: "em_document_org_fk", columns: [t.municipalityId, t.organizationId], foreignColumns: [organizations.municipalityId, organizations.id] }).onDelete("restrict").onUpdate("restrict"),
  check("em_document_size_ck", sql`${t.sizeBytes} between 0 and 9007199254740991`),
  check("em_document_hash_ck", sql`${t.sha256} ~ '^[a-f0-9]{64}$'`),
  check("em_document_fields_ck", sql`length(trim(${t.fileName})) between 1 and 500 and length(trim(${t.mediaType})) > 0 and length(trim(${t.classification})) between 1 and 500`),
]);

export const documentReferences = pgTable("emendas_document_references", {
  id: uuid("id").primaryKey(),
  municipalityId: uuid("municipality_id").notNull(),
  documentOrganizationId: uuid("document_organization_id").notNull(),
  documentId: uuid("document_id").notNull(),
  amendmentOrganizationId: uuid("amendment_organization_id").notNull(),
  amendmentId: uuid("amendment_id").notNull(),
}, t => [
  unique("em_document_reference_uq").on(t.documentId, t.amendmentId),
  foreignKey({ name: "em_docref_document_fk", columns: [t.municipalityId, t.documentOrganizationId, t.documentId], foreignColumns: [documents.municipalityId, documents.organizationId, documents.id] }).onDelete("restrict").onUpdate("restrict"),
  foreignKey({ name: "em_docref_amendment_fk", columns: [t.municipalityId, t.amendmentOrganizationId, t.amendmentId], foreignColumns: [amendments.municipalityId, amendments.organizationId, amendments.id] }).onDelete("restrict").onUpdate("restrict"),
  index("em_docref_document_ix").on(t.municipalityId, t.documentOrganizationId, t.documentId),
  index("em_docref_amendment_ix").on(t.municipalityId, t.amendmentOrganizationId, t.amendmentId),
]);

export const domainEvents = pgTable("emendas_domain_events", {
  eventId: uuid("event_id").primaryKey(),
  type: text("type").notNull(),
  version: bigint("version", { mode: "number" }).notNull(),
  municipalityId: uuid("municipality_id").notNull(),
  sourceOrganizationId: uuid("source_organization_id").notNull(),
  destinationOrganizationId: uuid("destination_organization_id").notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "string" }).notNull(),
  correlationId: uuid("correlation_id").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  classification: text("classification").notNull(),
}, t => [
  foreignKey({ name: "em_event_source_fk", columns: [t.municipalityId, t.sourceOrganizationId], foreignColumns: [organizations.municipalityId, organizations.id] }).onDelete("restrict").onUpdate("restrict"),
  foreignKey({ name: "em_event_destination_fk", columns: [t.municipalityId, t.destinationOrganizationId], foreignColumns: [organizations.municipalityId, organizations.id] }).onDelete("restrict").onUpdate("restrict"),
  index("em_event_source_ix").on(t.municipalityId, t.sourceOrganizationId, t.occurredAt),
  index("em_event_destination_ix").on(t.municipalityId, t.destinationOrganizationId, t.occurredAt),
  index("em_event_correlation_ix").on(t.correlationId),
  check("em_event_version_ck", sql`${t.version} between 1 and 9007199254740991`),
  check("em_event_payload_ck", sql`jsonb_typeof(${t.payload}) = 'object'`),
  check("em_event_fields_ck", sql`length(trim(${t.type})) between 1 and 500 and length(trim(${t.classification})) between 1 and 500`),
]);

export const auditEvents = pgTable("emendas_audit_events", {
  ...scopeColumns(),
  actorId: varchar("actor_id", { length: 256 }).notNull().references(() => users.id, { onDelete: "restrict", onUpdate: "restrict" }),
  action: text("action").notNull(),
  resourceType: text("resource_type").notNull(),
  resourceId: uuid("resource_id").notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "string" }).notNull(),
  correlationId: uuid("correlation_id").notNull(),
  version: bigint("version", { mode: "number" }).notNull(),
}, t => [
  foreignKey({ name: "em_audit_org_fk", columns: [t.municipalityId, t.organizationId], foreignColumns: [organizations.municipalityId, organizations.id] }).onDelete("restrict").onUpdate("restrict"),
  index("em_audit_resource_ix").on(t.municipalityId, t.organizationId, t.resourceType, t.resourceId, t.occurredAt),
  index("em_audit_actor_ix").on(t.actorId, t.occurredAt),
  index("em_audit_correlation_ix").on(t.correlationId),
  check("em_audit_version_ck", sql`${t.version} between 1 and 9007199254740991`),
  check("em_audit_fields_ck", sql`length(trim(${t.action})) between 1 and 500 and length(trim(${t.resourceType})) between 1 and 500`),
]);

export const amendmentRevisions = pgTable("emendas_amendment_revisions", {
  id: uuid("id").primaryKey(),
  municipalityId: uuid("municipality_id").notNull(),
  organizationId: uuid("organization_id").notNull(),
  amendmentId: uuid("amendment_id").notNull(),
  version: bigint("version", { mode: "number" }).notNull(),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
  recordedAt: timestamp("recorded_at", { withTimezone: true, mode: "string" }).notNull(),
  actorId: varchar("actor_id", { length: 256 }).notNull().references(() => users.id, { onDelete: "restrict", onUpdate: "restrict" }),
  correlationId: uuid("correlation_id").notNull(),
}, t => [
  unique("em_revision_version_uq").on(t.amendmentId, t.version),
  foreignKey({ name: "em_revision_amendment_fk", columns: [t.municipalityId, t.organizationId, t.amendmentId], foreignColumns: [amendments.municipalityId, amendments.organizationId, amendments.id] }).onDelete("restrict").onUpdate("restrict"),
  index("em_revision_amendment_ix").on(t.municipalityId, t.organizationId, t.amendmentId, t.version),
  index("em_revision_actor_ix").on(t.actorId),
  check("em_revision_version_ck", sql`${t.version} between 1 and 9007199254740991`),
  check("em_revision_snapshot_ck", sql`jsonb_typeof(${t.snapshot}) = 'object'`),
]);
