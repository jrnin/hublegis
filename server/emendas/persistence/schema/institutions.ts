import { sql } from "drizzle-orm";
import { pgTable, uuid, varchar, text, integer, timestamp, unique, foreignKey, check, index } from "drizzle-orm/pg-core";
import { users } from "../../../../shared/schema";
import type { Organization, InstitutionalMembership } from "../../domain/types";

export const municipalities = pgTable("emendas_municipalities", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  stateCode: varchar("state_code", { length: 2 }).notNull(),
  externalCode: varchar("external_code", { length: 64 }),
}, t => [
  check("em_mun_name_ck", sql`length(trim(${t.name})) between 1 and 500`),
  check("em_mun_state_ck", sql`${t.stateCode} ~ '^[A-Z]{2}$'`),
  unique("em_mun_external_uq").on(t.externalCode),
]);

export const organizations = pgTable("emendas_organizations", {
  id: uuid("id").primaryKey(),
  municipalityId: uuid("municipality_id").notNull().references(() => municipalities.id, { onDelete: "restrict", onUpdate: "restrict" }),
  kind: text("kind").$type<Organization["kind"]>().notNull(),
  name: text("name").notNull(),
  externalCode: varchar("external_code", { length: 128 }),
}, t => [
  unique("em_org_scope_uq").on(t.municipalityId, t.id),
  unique("em_org_external_uq").on(t.municipalityId, t.externalCode),
  check("em_org_kind_ck", sql`${t.kind} in ('chamber','executive','other')`),
  check("em_org_name_ck", sql`length(trim(${t.name})) between 1 and 500`),
]);

export const memberships = pgTable("emendas_memberships", {
  id: uuid("id").primaryKey(),
  municipalityId: uuid("municipality_id").notNull(),
  organizationId: uuid("organization_id").notNull(),
  userId: varchar("user_id", { length: 256 }).notNull().references(() => users.id, { onDelete: "restrict", onUpdate: "restrict" }),
  status: text("status").$type<InstitutionalMembership["status"]>().notNull(),
  validFrom: timestamp("valid_from", { withTimezone: true, mode: "string" }).notNull(),
  validUntil: timestamp("valid_until", { withTimezone: true, mode: "string" }),
}, t => [
  foreignKey({ name: "em_membership_org_fk", columns: [t.municipalityId, t.organizationId], foreignColumns: [organizations.municipalityId, organizations.id] }).onDelete("restrict").onUpdate("restrict"),
  unique("em_membership_period_uq").on(t.organizationId, t.userId, t.validFrom),
  index("em_membership_lookup_ix").on(t.municipalityId, t.organizationId, t.userId, t.status),
  index("em_membership_user_ix").on(t.userId),
  check("em_membership_state_ck", sql`${t.status} in ('active','suspended','revoked')`),
  check("em_membership_dates_ck", sql`${t.validUntil} is null or ${t.validUntil} >= ${t.validFrom}`),
]);

export const exercises = pgTable("emendas_exercises", {
  id: uuid("id").primaryKey(),
  municipalityId: uuid("municipality_id").notNull().references(() => municipalities.id, { onDelete: "restrict", onUpdate: "restrict" }),
  year: integer("year").notNull(),
  label: varchar("label", { length: 100 }),
}, t => [
  unique("em_exercise_year_uq").on(t.municipalityId, t.year),
  check("em_exercise_year_ck", sql`${t.year} between 1 and 9999`),
]);

export const authors = pgTable("emendas_authors", {
  id: varchar("id", { length: 256 }).primaryKey(),
  municipalityId: uuid("municipality_id").notNull(),
  organizationId: uuid("organization_id").notNull(),
  displayName: text("display_name").notNull(),
}, t => [
  unique("em_author_scope_uq").on(t.municipalityId, t.organizationId, t.id),
  foreignKey({ name: "em_author_org_fk", columns: [t.municipalityId, t.organizationId], foreignColumns: [organizations.municipalityId, organizations.id] }).onDelete("restrict").onUpdate("restrict"),
  check("em_author_name_ck", sql`length(trim(${t.displayName})) between 1 and 500`),
  check("em_author_id_ck", sql`length(trim(${t.id})) > 0`),
]);
