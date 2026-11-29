import { sql } from "drizzle-orm";
import { pgTable, uuid, text, varchar, timestamp, unique, foreignKey, check, index } from "drizzle-orm/pg-core";
import { organizations } from "./institutions";
import { amendments, allocations, scopeColumns, moneyColumns } from "./amendments";

export const impediments = pgTable("emendas_impediments", {
  ...scopeColumns(),
  amendmentOrganizationId: uuid("amendment_organization_id").notNull(),
  amendmentId: uuid("amendment_id").notNull(),
  reasonCode: text("reason_code").notNull(),
  description: text("description").notNull(),
  status: text("status").notNull(),
  reportedAt: timestamp("reported_at", { withTimezone: true, mode: "string" }).notNull(),
}, t => [
  unique("em_impediment_scope_uq").on(t.municipalityId, t.organizationId, t.id),
  foreignKey({ name: "em_impediment_org_fk", columns: [t.municipalityId, t.organizationId], foreignColumns: [organizations.municipalityId, organizations.id] }).onDelete("restrict").onUpdate("restrict"),
  foreignKey({ name: "em_impediment_amendment_fk", columns: [t.municipalityId, t.amendmentOrganizationId, t.amendmentId], foreignColumns: [amendments.municipalityId, amendments.organizationId, amendments.id] }).onDelete("restrict").onUpdate("restrict"),
  index("em_impediment_amendment_ix").on(t.municipalityId, t.amendmentOrganizationId, t.amendmentId),
  check("em_impediment_fields_ck", sql`length(trim(${t.reasonCode})) between 1 and 500 and length(trim(${t.description})) between 1 and 500 and length(trim(${t.status})) between 1 and 500`),
]);

export const reassignments = pgTable("emendas_reassignments", {
  ...scopeColumns(),
  amendmentOrganizationId: uuid("amendment_organization_id").notNull(),
  amendmentId: uuid("amendment_id").notNull(),
  sourceAllocationOrganizationId: uuid("source_allocation_organization_id").notNull(),
  sourceAllocationId: uuid("source_allocation_id").notNull(),
  targetAllocationOrganizationId: uuid("target_allocation_organization_id").notNull(),
  targetAllocationId: uuid("target_allocation_id").notNull(),
  ...moneyColumns(),
  status: text("status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull(),
}, t => [
  foreignKey({ name: "em_reassignment_org_fk", columns: [t.municipalityId, t.organizationId], foreignColumns: [organizations.municipalityId, organizations.id] }).onDelete("restrict").onUpdate("restrict"),
  foreignKey({ name: "em_reassignment_source_fk", columns: [t.municipalityId, t.sourceAllocationOrganizationId, t.amendmentOrganizationId, t.amendmentId, t.sourceAllocationId, t.currency, t.fractionDigits], foreignColumns: [allocations.municipalityId, allocations.organizationId, allocations.amendmentOrganizationId, allocations.amendmentId, allocations.id, allocations.currency, allocations.fractionDigits] }).onDelete("restrict").onUpdate("restrict"),
  foreignKey({ name: "em_reassignment_target_fk", columns: [t.municipalityId, t.targetAllocationOrganizationId, t.amendmentOrganizationId, t.amendmentId, t.targetAllocationId, t.currency, t.fractionDigits], foreignColumns: [allocations.municipalityId, allocations.organizationId, allocations.amendmentOrganizationId, allocations.amendmentId, allocations.id, allocations.currency, allocations.fractionDigits] }).onDelete("restrict").onUpdate("restrict"),
  index("em_reassignment_source_ix").on(t.municipalityId, t.sourceAllocationOrganizationId, t.amendmentOrganizationId, t.amendmentId, t.sourceAllocationId),
  index("em_reassignment_owner_ix").on(t.municipalityId, t.organizationId),
  index("em_reassignment_target_ix").on(t.municipalityId, t.targetAllocationOrganizationId, t.amendmentOrganizationId, t.amendmentId, t.targetAllocationId),
  check("em_reassignment_distinct_ck", sql`${t.sourceAllocationId} <> ${t.targetAllocationId}`),
  check("em_reassignment_money_ck", sql`${t.amountMinorUnits} between -9007199254740991 and 9007199254740991 and ${t.fractionDigits} between 0 and 9 and ${t.currency} ~ '^[A-Z]{3}$'`),
  check("em_reassignment_status_ck", sql`length(trim(${t.status})) between 1 and 500`),
]);

export const executions = pgTable("emendas_executions", {
  ...scopeColumns(),
  amendmentOrganizationId: uuid("amendment_organization_id").notNull(),
  amendmentId: uuid("amendment_id").notNull(),
  allocationOrganizationId: uuid("allocation_organization_id").notNull(),
  allocationId: uuid("allocation_id").notNull(),
  stage: text("stage").notNull(),
  ...moneyColumns(),
  recordedAt: timestamp("recorded_at", { withTimezone: true, mode: "string" }).notNull(),
  externalReference: varchar("external_reference", { length: 128 }),
}, t => [
  foreignKey({ name: "em_execution_org_fk", columns: [t.municipalityId, t.organizationId], foreignColumns: [organizations.municipalityId, organizations.id] }).onDelete("restrict").onUpdate("restrict"),
  foreignKey({ name: "em_execution_allocation_fk", columns: [t.municipalityId, t.allocationOrganizationId, t.amendmentOrganizationId, t.amendmentId, t.allocationId, t.currency, t.fractionDigits], foreignColumns: [allocations.municipalityId, allocations.organizationId, allocations.amendmentOrganizationId, allocations.amendmentId, allocations.id, allocations.currency, allocations.fractionDigits] }).onDelete("restrict").onUpdate("restrict"),
  index("em_execution_allocation_ix").on(t.municipalityId, t.allocationOrganizationId, t.amendmentOrganizationId, t.amendmentId, t.allocationId),
  index("em_execution_owner_ix").on(t.municipalityId, t.organizationId),
  check("em_execution_money_ck", sql`${t.amountMinorUnits} between -9007199254740991 and 9007199254740991 and ${t.fractionDigits} between 0 and 9 and ${t.currency} ~ '^[A-Z]{3}$'`),
  check("em_execution_stage_ck", sql`length(trim(${t.stage})) between 1 and 500`),
]);
