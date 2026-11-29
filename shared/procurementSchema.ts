import { sql } from "drizzle-orm";
import { pgTable, uuid, jsonb, integer, text, timestamp, date, unique, uniqueIndex, foreignKey, check, index } from "drizzle-orm/pg-core";
import type { TenderInput, SupplierInput, ContractInput, AttachmentInput, ContractNoticeSettings, ContractNotice, AmendmentInput, ContractAmendment } from "./procurement";

export const procurementSuppliers = pgTable("procurement_suppliers", {
  id: uuid("id").primaryKey(), data: jsonb("data").$type<SupplierInput>().notNull(),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("procurement_supplier_document_unique").on(sql`(${t.data}->>'document')`)]);
export const procurementTenders = pgTable("procurement_tenders", {
  id: uuid("id").primaryKey(), data: jsonb("data").$type<TenderInput>().notNull(),
  status: text("status").notNull().default("Em andamento"),
  winnerSupplierId: uuid("winner_supplier_id").references(() => procurementSuppliers.id),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique("procurement_tender_winner_unique").on(t.id, t.winnerSupplierId),
  uniqueIndex("procurement_tender_number_unique").on(sql`(${t.data}->>'modality')`, sql`(${t.data}->>'number')`, sql`(${t.data}->>'year')`),
  check("procurement_tender_status_check", sql`${t.status} IN ('Em andamento','Suspensa','Adjudicada','Homologada','Concluída','Revogada','Anulada','Deserta','Fracassada')`),
]);
export const procurementContracts = pgTable("procurement_contracts", {
  id: uuid("id").primaryKey(),
  tenderId: uuid("tender_id").notNull().references(() => procurementTenders.id),
  supplierId: uuid("supplier_id").notNull().references(() => procurementSuppliers.id),
  data: jsonb("data").$type<Omit<ContractInput, "tenderId" | "supplierId">>().notNull(),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique("procurement_contract_tender_unique").on(t.id, t.tenderId),
  foreignKey({ name: "procurement_contract_winner_fk", columns: [t.tenderId, t.supplierId], foreignColumns: [procurementTenders.id, procurementTenders.winnerSupplierId] }),
  uniqueIndex("procurement_contract_number_unique").on(t.tenderId, sql`(${t.data}->>'number')`),
  check("procurement_contract_dates_check", sql`(${t.data}->>'endDate') >= (${t.data}->>'startDate')`),
]);
export const procurementContractAmendments = pgTable("procurement_contract_amendments", {
  id: uuid("id").primaryKey(),
  contractId: uuid("contract_id").notNull(),
  tenderId: uuid("tender_id").notNull(),
  data: jsonb("data").$type<AmendmentInput>().notNull(),
  before: jsonb("before").$type<ContractAmendment["before"]>().notNull(),
  after: jsonb("after").$type<ContractAmendment["after"]>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  foreignKey({ name: "procurement_amendment_contract_fk", columns: [t.contractId, t.tenderId], foreignColumns: [procurementContracts.id, procurementContracts.tenderId] }),
  uniqueIndex("procurement_amendment_number_unique").on(t.contractId, sql`lower(btrim(${t.data}->>'number'))`),
]);

export const procurementAttachments = pgTable("procurement_attachments", {
  id: uuid("id").primaryKey(), tenderId: uuid("tender_id").notNull().references(() => procurementTenders.id),
  contractId: uuid("contract_id"), data: jsonb("data").$type<Omit<AttachmentInput, "contractId"> & { fileName: string; mimeType: string; size: number }>().notNull(),
  objectPath: text("object_path").notNull(), version: integer("version").notNull().default(1),
  withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }), withdrawalReason: text("withdrawal_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  foreignKey({ name: "procurement_attachment_contract_fk", columns: [t.contractId, t.tenderId], foreignColumns: [procurementContracts.id, procurementContracts.tenderId] }),
  index("procurement_attachments_tender_idx").on(t.tenderId),
]);
export const procurementEvents = pgTable("procurement_events", {
  id: uuid("id").primaryKey(), tenderId: uuid("tender_id").references(() => procurementTenders.id),
  supplierId: uuid("supplier_id").references(() => procurementSuppliers.id), contractId: uuid("contract_id").references(() => procurementContracts.id),
  actorId: text("actor_id").notNull(), actorName: text("actor_name").notNull(),
  action: text("action").notNull(), summary: text("summary").notNull(), reason: text("reason").notNull().default(""),
  before: jsonb("before"), after: jsonb("after"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("procurement_events_tender_idx").on(t.tenderId, t.occurredAt)]);

export const procurementNoticeSettings = pgTable("procurement_notice_settings", {
  id: integer("id").primaryKey(),
  data: jsonb("data").$type<ContractNoticeSettings>().notNull().default({ enabled: false, sender: "", recipients: [] }),
  updatedBy: text("updated_by").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [check("procurement_notice_settings_id_check", sql`${t.id}=1`)]);

export const procurementContractNotices = pgTable("procurement_contract_notices", {
  id: uuid("id").primaryKey(),
  contractId: uuid("contract_id").notNull().references(() => procurementContracts.id),
  endDate: date("end_date").notNull(),
  recipient: text("recipient").notNull(), payload: jsonb("payload").notNull(),
  status: text("status").notNull().default("pending"), attempts: integer("attempts").notNull().default(0),
  providerId: text("provider_id"), lastError: text("last_error"),
  firstAttemptAt: timestamp("first_attempt_at", { withTimezone: true }),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  leaseUntil: timestamp("lease_until", { withTimezone: true }), claimToken: uuid("claim_token"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  attemptLog: jsonb("attempt_log").$type<ContractNotice["attemptLog"]>().notNull().default([]),
}, t => [
  unique("procurement_contract_notices_contract_id_end_date_recipient_key").on(t.contractId, t.endDate, t.recipient),
  index("procurement_notices_due_idx").on(t.status, t.nextAttemptAt),
]);
