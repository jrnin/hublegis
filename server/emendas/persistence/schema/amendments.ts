import { sql } from "drizzle-orm";
import { pgTable, uuid, text, varchar, integer, bigint, timestamp, unique, foreignKey, check, index, primaryKey } from "drizzle-orm/pg-core";
import { organizations, exercises, authors } from "./institutions";
import type { AmendmentStatus, Beneficiary } from "../../domain/types";

/** Each call returns fresh builders. Money is integer minor units, never float. */
export const moneyColumns = () => ({
  amountMinorUnits: bigint("amount_minor_units", { mode: "number" }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  fractionDigits: integer("fraction_digits").notNull(),
});
export const scopeColumns = () => ({
  id: uuid("id").primaryKey(),
  municipalityId: uuid("municipality_id").notNull(),
  organizationId: uuid("organization_id").notNull(),
});

export const amendments = pgTable("emendas_amendments", {
  ...scopeColumns(),
  exerciseYear: integer("exercise_year").notNull(),
  number: varchar("number", { length: 100 }).notNull(),
  status: text("status").$type<AmendmentStatus>().notNull(),
  version: bigint("version", { mode: "number" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull(),
}, t => [
  unique("em_amendment_scope_uq").on(t.municipalityId, t.organizationId, t.id),
  unique("em_amendment_number_uq").on(t.municipalityId, t.organizationId, t.exerciseYear, t.number),
  foreignKey({ name: "em_amendment_org_fk", columns: [t.municipalityId, t.organizationId], foreignColumns: [organizations.municipalityId, organizations.id] }).onDelete("restrict").onUpdate("restrict"),
  foreignKey({ name: "em_amendment_year_fk", columns: [t.municipalityId, t.exerciseYear], foreignColumns: [exercises.municipalityId, exercises.year] }).onDelete("restrict").onUpdate("restrict"),
  index("em_amendment_list_ix").on(t.municipalityId, t.organizationId, t.exerciseYear, t.status),
  index("em_amendment_exercise_ix").on(t.municipalityId, t.exerciseYear),
  check("em_amendment_number_ck", sql`length(trim(${t.number})) > 0`),
  // Structural ISO year range only, not a municipal legal/fiscal limit.
  check("em_amendment_year_ck", sql`${t.exerciseYear} between 1 and 9999`),
  check("em_amendment_version_ck", sql`${t.version} between 1 and 9007199254740991`),
  check("em_amendment_state_ck", sql`${t.status} in ('elaboration','proposition','approval','forwarding','technical_analysis','technical_impediment','reallocation','execution','completion')`),
]);

export const amendmentAuthors = pgTable("emendas_amendment_authors", {
  municipalityId: uuid("municipality_id").notNull(),
  amendmentOrganizationId: uuid("amendment_organization_id").notNull(),
  amendmentId: uuid("amendment_id").notNull(),
  authorOrganizationId: uuid("author_organization_id").notNull(),
  authorId: varchar("author_id", { length: 256 }).notNull(),
}, t => [
  primaryKey({ name: "em_authorship_pk", columns: [t.amendmentId, t.authorId] }),
  foreignKey({ name: "em_authorship_amendment_fk", columns: [t.municipalityId, t.amendmentOrganizationId, t.amendmentId], foreignColumns: [amendments.municipalityId, amendments.organizationId, amendments.id] }).onDelete("restrict").onUpdate("restrict"),
  foreignKey({ name: "em_authorship_author_fk", columns: [t.municipalityId, t.authorOrganizationId, t.authorId], foreignColumns: [authors.municipalityId, authors.organizationId, authors.id] }).onDelete("restrict").onUpdate("restrict"),
  index("em_authorship_author_ix").on(t.municipalityId, t.authorOrganizationId, t.authorId),
  index("em_authorship_amendment_ix").on(t.municipalityId, t.amendmentOrganizationId, t.amendmentId),
]);

export const beneficiaries = pgTable("emendas_beneficiaries", {
  ...scopeColumns(),
  kind: text("kind").$type<Beneficiary["kind"]>().notNull(),
  displayName: text("display_name").notNull(),
  externalReference: varchar("external_reference", { length: 128 }),
}, t => [
  unique("em_beneficiary_scope_uq").on(t.municipalityId, t.organizationId, t.id),
  foreignKey({ name: "em_beneficiary_org_fk", columns: [t.municipalityId, t.organizationId], foreignColumns: [organizations.municipalityId, organizations.id] }).onDelete("restrict").onUpdate("restrict"),
  check("em_beneficiary_kind_ck", sql`${t.kind} in ('individual','legal_entity','other')`),
  check("em_beneficiary_name_ck", sql`length(trim(${t.displayName})) between 1 and 500`),
]);

export const allocations = pgTable("emendas_allocations", {
  ...scopeColumns(),
  amendmentOrganizationId: uuid("amendment_organization_id").notNull(),
  amendmentId: uuid("amendment_id").notNull(),
  beneficiaryOrganizationId: uuid("beneficiary_organization_id").notNull(),
  beneficiaryId: uuid("beneficiary_id").notNull(),
  description: text("description").notNull(),
  ...moneyColumns(),
}, t => [
  unique("em_allocation_scope_uq").on(t.municipalityId, t.organizationId, t.amendmentOrganizationId, t.amendmentId, t.id, t.currency, t.fractionDigits),
  foreignKey({ name: "em_allocation_org_fk", columns: [t.municipalityId, t.organizationId], foreignColumns: [organizations.municipalityId, organizations.id] }).onDelete("restrict").onUpdate("restrict"),
  foreignKey({ name: "em_allocation_amendment_fk", columns: [t.municipalityId, t.amendmentOrganizationId, t.amendmentId], foreignColumns: [amendments.municipalityId, amendments.organizationId, amendments.id] }).onDelete("restrict").onUpdate("restrict"),
  foreignKey({ name: "em_allocation_beneficiary_fk", columns: [t.municipalityId, t.beneficiaryOrganizationId, t.beneficiaryId], foreignColumns: [beneficiaries.municipalityId, beneficiaries.organizationId, beneficiaries.id] }).onDelete("restrict").onUpdate("restrict"),
  index("em_allocation_amendment_ix").on(t.municipalityId, t.amendmentOrganizationId, t.amendmentId),
  index("em_allocation_beneficiary_ix").on(t.municipalityId, t.beneficiaryOrganizationId, t.beneficiaryId),
  check("em_allocation_money_ck", sql`${t.amountMinorUnits} between -9007199254740991 and 9007199254740991 and ${t.fractionDigits} between 0 and 9 and ${t.currency} ~ '^[A-Z]{3}$'`),
  check("em_allocation_description_ck", sql`length(trim(${t.description})) between 1 and 500`),
]);
