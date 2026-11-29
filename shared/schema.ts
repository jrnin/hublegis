import {
  pgTable,
  text,
  varchar,
  timestamp,
  serial,
  integer,
  boolean,
  json,
  jsonb,
  primaryKey,
  index,
  date,
  uuid,
  unique,
  uniqueIndex,
  check,
  foreignKey,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
export * from "./procurementSchema";
import type { SessionAgendaSection, SessionAgendaStatus } from "./sessionAgendas";

export const siteMenuConfiguration = pgTable("site_menu_configuration", {
  id: integer("id").primaryKey(),
  revision: integer("revision").notNull().default(0),
  items: jsonb("items").notNull().default([]),
  updatedBy: integer("updated_by"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, table => [check("site_menu_configuration_id_check", sql`${table.id} = 1`)]);

// Tipo de resultado de busca
export type SearchResult = {
  id: string | number;
  title: string;
  description?: string;
  type: 'user' | 'legislature' | 'event' | 'activity' | 'document' | 'committee';
  date?: string;
  status?: string;
  category?: string;
  url: string;
  highlight?: string;
};

// Configurações administráveis para os campos de Atividades e Documentos
export const activityDocumentSettings = pgTable("activity_document_settings", {
  id: serial("id").primaryKey(),
  module: varchar("module").notNull(), // "activity" ou "document"
  settingType: varchar("setting_type").notNull(), // "type", "status" ou "exercise"
  value: varchar("value").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Marks one-time reference-data initialization; administrator deletions stay deleted.
export const activityDocumentSettingsInitializations = pgTable("activity_document_settings_initializations", {
  key: varchar("key", { length: 80 }).primaryKey(),
  initializedAt: timestamp("initialized_at").notNull().defaultNow(),
});

// Ouvidoria & e-SIC: cadastros configuráveis e estruturas de fundação.
// Os domínios e estados permanecem como dados para permitir evolução sem enums rígidos.
export const ouvidoriaManifestationTypes = pgTable(
  "ouvidoria_manifestation_types",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    domain: varchar("domain", { length: 20 }).notNull(),
    code: varchar("code", { length: 60 }).notNull(),
    label: varchar("label", { length: 120 }).notNull(),
    allowsAnonymous: boolean("allows_anonymous").notNull().default(false),
    requiresIdentity: boolean("requires_identity").notNull().default(true),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdBy: varchar("created_by"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ouvidoria_types_domain_code_uidx").on(table.domain, table.code),
    index("ouvidoria_types_active_order_idx").on(table.active, table.sortOrder),
    check("ouvidoria_types_domain_check", sql`${table.domain} in ('OUVIDORIA', 'ESIC')`),
  ],
);

export const ouvidoriaAdministrativeUnits = pgTable(
  "ouvidoria_administrative_units",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 60 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    description: text("description"),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdBy: varchar("created_by"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ouvidoria_units_code_uidx").on(table.code),
    index("ouvidoria_units_active_order_idx").on(table.active, table.sortOrder),
  ],
);

export const ouvidoriaSubjects = pgTable(
  "ouvidoria_subjects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 60 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    description: text("description"),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdBy: varchar("created_by"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ouvidoria_subjects_code_uidx").on(table.code),
    index("ouvidoria_subjects_active_order_idx").on(table.active, table.sortOrder),
  ],
);

export const ouvidoriaCategories = pgTable(
  "ouvidoria_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 60 }).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    description: text("description"),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdBy: varchar("created_by"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ouvidoria_categories_code_uidx").on(table.code),
    index("ouvidoria_categories_active_order_idx").on(table.active, table.sortOrder),
  ],
);

export const ouvidoriaSubjectCategories = pgTable(
  "ouvidoria_subject_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => ouvidoriaSubjects.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => ouvidoriaCategories.id, { onDelete: "restrict" }),
    active: boolean("active").notNull().default(true),
    createdBy: varchar("created_by"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ouvidoria_subject_categories_pair_uidx").on(table.subjectId, table.categoryId),
    index("ouvidoria_subject_categories_category_idx").on(table.categoryId),
  ],
);

export const ouvidoriaUnitSubjects = pgTable(
  "ouvidoria_unit_subjects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => ouvidoriaAdministrativeUnits.id, { onDelete: "restrict" }),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => ouvidoriaSubjects.id, { onDelete: "restrict" }),
    active: boolean("active").notNull().default(true),
    createdBy: varchar("created_by"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ouvidoria_unit_subjects_pair_uidx").on(table.unitId, table.subjectId),
    index("ouvidoria_unit_subjects_subject_idx").on(table.subjectId),
  ],
);

export const ouvidoriaUnitUsers = pgTable(
  "ouvidoria_unit_users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => ouvidoriaAdministrativeUnits.id, { onDelete: "restrict" }),
    userId: varchar("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    active: boolean("active").notNull().default(true),
    assignedBy: varchar("assigned_by"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ouvidoria_unit_users_pair_uidx").on(table.unitId, table.userId),
    index("ouvidoria_unit_users_user_active_idx").on(table.userId, table.active),
  ],
);

export const ouvidoriaModuleRoles = pgTable(
  "ouvidoria_module_roles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: varchar("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    roleName: varchar("role_name", { length: 40 }).notNull(),
    unitId: uuid("unit_id").references(() => ouvidoriaAdministrativeUnits.id, { onDelete: "restrict" }),
    scopeKey: varchar("scope_key", { length: 80 }).notNull().default("*"),
    active: boolean("active").notNull().default(true),
    grantedBy: varchar("granted_by"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    revokedAt: timestamp("revoked_at"),
  },
  (table) => [
    uniqueIndex("ouvidoria_module_roles_scope_uidx")
      .on(table.userId, table.roleName, table.scopeKey)
      .where(sql`${table.active} = true`),
    index("ouvidoria_module_roles_user_active_idx").on(table.userId, table.active),
    index("ouvidoria_module_roles_unit_idx").on(table.unitId),
    check("ouvidoria_module_roles_role_name_check", sql`${table.roleName} in ('OUVIDORIA_ADMIN', 'OUVIDORIA_GESTOR', 'OUVIDORIA_ATENDENTE', 'SIC_GESTOR', 'SIC_ATENDENTE', 'UNIT_RESPONSIBLE', 'AUDITOR')`),
  ],
);

export const ouvidoriaProtocolConfigurations = pgTable(
  "ouvidoria_protocol_configurations",
  {
    domain: varchar("domain", { length: 20 }).primaryKey(),
    prefix: varchar("prefix", { length: 8 }).notNull(),
    randomCodeLength: integer("random_code_length").notNull().default(6),
    alphabet: varchar("alphabet", { length: 40 }).notNull().default("23456789ABCDEFGHJKLMNPQRSTUVWXYZ"),
    privacyPolicyUrl: varchar("privacy_policy_url", { length: 2048 }),
    updatedBy: varchar("updated_by"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    check("ouvidoria_protocol_domain_check", sql`${table.domain} in ('OUVIDORIA', 'ESIC')`),
    check("ouvidoria_protocol_code_length_check", sql`${table.randomCodeLength} between 6 and 12`),
  ],
);

export const ouvidoriaDeadlineRules = pgTable(
  "ouvidoria_deadline_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    domain: varchar("domain", { length: 20 }).notNull(),
    manifestationTypeId: uuid("manifestation_type_id").references(
      () => ouvidoriaManifestationTypes.id,
      { onDelete: "restrict" },
    ),
    scopeKey: varchar("scope_key", { length: 80 }).notNull().default("*"),
    version: integer("version").notNull(),
    initialDays: integer("initial_days").notNull(),
    extensionDays: integer("extension_days").notNull().default(0),
    extensionRequiresReason: boolean("extension_requires_reason").notNull().default(true),
    effectiveFrom: timestamp("effective_from").notNull(),
    justification: text("justification").notNull(),
    createdBy: varchar("created_by"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ouvidoria_deadline_rules_version_uidx").on(
      table.domain,
      table.scopeKey,
      table.version,
    ),
    index("ouvidoria_deadline_rules_effective_idx").on(table.domain, table.effectiveFrom),
    check("ouvidoria_deadline_rules_domain_check", sql`${table.domain} in ('OUVIDORIA', 'ESIC')`),
    check("ouvidoria_deadline_rules_version_check", sql`${table.version} > 0`),
    check("ouvidoria_deadline_rules_initial_days_check", sql`${table.initialDays} > 0`),
    check("ouvidoria_deadline_rules_extension_days_check", sql`${table.extensionDays} >= 0`),
  ],
);

export const ouvidoriaWorkflowStates = pgTable(
  "ouvidoria_workflow_states",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    domain: varchar("domain", { length: 20 }).notNull(),
    code: varchar("code", { length: 60 }).notNull(),
    label: varchar("label", { length: 120 }).notNull(),
    initial: boolean("initial").notNull().default(false),
    terminal: boolean("terminal").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    unique("ouvidoria_workflow_states_domain_code_key").on(table.domain, table.code),
    index("ouvidoria_workflow_states_domain_order_idx").on(table.domain, table.sortOrder),
    check("ouvidoria_workflow_states_domain_check", sql`${table.domain} in ('OUVIDORIA', 'ESIC')`),
  ],
);

export const ouvidoriaWorkflowTransitions = pgTable(
  "ouvidoria_workflow_transitions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    domain: varchar("domain", { length: 20 }).notNull(),
    fromState: varchar("from_state", { length: 60 }).notNull(),
    toState: varchar("to_state", { length: 60 }).notNull(),
    action: varchar("action", { length: 100 }).notNull(),
    adminOnly: boolean("admin_only").notNull().default(false),
  },
  (table) => [
    uniqueIndex("ouvidoria_workflow_transitions_unique_idx").on(
      table.domain,
      table.fromState,
      table.toState,
    ),
    index("ouvidoria_workflow_transitions_lookup_idx").on(table.domain, table.fromState),
    check("ouvidoria_workflow_transitions_domain_check", sql`${table.domain} in ('OUVIDORIA', 'ESIC')`),
  ],
);

export const ouvidoriaAuditEvents = pgTable(
  "ouvidoria_audit_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: varchar("actor_id"),
    action: varchar("action", { length: 80 }).notNull(),
    entityType: varchar("entity_type", { length: 80 }).notNull(),
    entityId: varchar("entity_id", { length: 100 }),
    requestId: varchar("request_id", { length: 120 }),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: varchar("user_agent", { length: 300 }),
    beforeState: jsonb("before_state"),
    afterState: jsonb("after_state"),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("ouvidoria_audit_created_idx").on(table.createdAt),
    index("ouvidoria_audit_entity_idx").on(table.entityType, table.entityId),
    index("ouvidoria_audit_actor_idx").on(table.actorId, table.createdAt),
  ],
);

// Citizen records keep operational data separate from protected identity and credentials.
export const ouvidoriaManifestations = pgTable("ouvidoria_manifestations", {
  id: uuid("id").defaultRandom().primaryKey(),
  protocol: varchar("protocol", { length: 40 }).notNull(),
  domain: varchar("domain", { length: 20 }).notNull(),
  manifestationTypeId: uuid("manifestation_type_id").notNull().references(() => ouvidoriaManifestationTypes.id),
  administrativeUnitId: uuid("administrative_unit_id").notNull().references(() => ouvidoriaAdministrativeUnits.id),
  subjectId: uuid("subject_id").notNull().references(() => ouvidoriaSubjects.id),
  categoryId: uuid("category_id").references(() => ouvidoriaCategories.id),
  status: varchar("status", { length: 60 }).notNull(),
  description: text("description").notNull(),
  identificationMode: varchar("identification_mode", { length: 20 }).notNull(),
  priorityRequested: boolean("priority_requested").notNull().default(false),
  openedAt: timestamp("opened_at").notNull(),
  legalDueAt: timestamp("legal_due_at").notNull(),
  currentDueAt: timestamp("current_due_at").notNull(),
  deadlineRuleSnapshot: jsonb("deadline_rule_snapshot").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  version: integer("version").notNull().default(1),
}, (table) => [
  uniqueIndex("ouvidoria_manifestations_protocol_uidx").on(table.protocol),
  index("ouvidoria_manifestations_unit_status_idx").on(table.administrativeUnitId, table.status),
  check("ouvidoria_manifestations_identification_check", sql`${table.identificationMode} in ('IDENTIFIED','ANONYMOUS')`),
  check("ouvidoria_manifestations_esic_identity_check", sql`${table.domain} <> 'ESIC' or ${table.identificationMode} = 'IDENTIFIED'`),
  check("ouvidoria_manifestations_version_check", sql`${table.version} > 0`),
  check("ouvidoria_manifestations_domain_check", sql`${table.domain} in ('OUVIDORIA','ESIC')`),
  check("ouvidoria_manifestations_description_check", sql`char_length(${table.description}) between 20 and 10000`),
  foreignKey({ name: "ouvidoria_manifestations_domain_status_fkey", columns: [table.domain, table.status], foreignColumns: [ouvidoriaWorkflowStates.domain, ouvidoriaWorkflowStates.code] }),
]);

export const ouvidoriaManifestants = pgTable("ouvidoria_manifestants", {
  id: uuid("id").defaultRandom().primaryKey(),
  manifestationId: uuid("manifestation_id").notNull().references(() => ouvidoriaManifestations.id),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 254 }).notNull(),
  phone: varchar("phone", { length: 30 }),
  emailVerifiedAt: timestamp("email_verified_at"),
  privacyAcknowledgedAt: timestamp("privacy_acknowledged_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [uniqueIndex("ouvidoria_manifestants_manifestation_uidx").on(table.manifestationId)]);

export const ouvidoriaManifestationAttachments = pgTable("ouvidoria_manifestation_attachments", {
  id: uuid("id").primaryKey(),
  manifestationId: uuid("manifestation_id").references(() => ouvidoriaManifestations.id),
  privateObjectKey: text("private_object_key").notNull(),
  originalName: varchar("original_name", { length: 180 }).notNull(),
  verifiedMimeType: varchar("verified_mime_type", { length: 80 }).notNull(),
  byteLength: integer("byte_length").notNull(),
  sha256: varchar("sha256", { length: 64 }).notNull(),
  uploadTokenHash: varchar("upload_token_hash", { length: 64 }),
  temporaryOwnerHash: varchar("temporary_owner_hash", { length: 64 }).notNull(),
  state: varchar("state", { length: 12 }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("ouvidoria_attachments_case_idx").on(table.manifestationId, table.createdAt),
  index("ouvidoria_attachments_staged_expiry_idx").on(table.expiresAt),
]);

export const ouvidoriaAccessKeys = pgTable("ouvidoria_access_keys", {
  manifestationId: uuid("manifestation_id").primaryKey().references(() => ouvidoriaManifestations.id),
  keyHash: varchar("key_hash", { length: 64 }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [check("ouvidoria_access_keys_key_hash_check", sql`${table.keyHash} ~ '^[a-f0-9]{64}$'`)]);

export const ouvidoriaPriorityRequests = pgTable("ouvidoria_priority_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  manifestationId: uuid("manifestation_id").notNull().references(() => ouvidoriaManifestations.id),
  reason: text("reason").notNull(),
  status: varchar("status", { length: 30 }).notNull().default("PRIORITY_REQUESTED"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("ouvidoria_priority_manifestation_uidx").on(table.manifestationId),
  check("ouvidoria_priority_requests_reason_check", sql`char_length(${table.reason}) between 8 and 2000`),
  check("ouvidoria_priority_requests_status_check", sql`${table.status} = 'PRIORITY_REQUESTED'`),
]);

export const ouvidoriaTimelineEvents = pgTable("ouvidoria_timeline_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  manifestationId: uuid("manifestation_id").notNull().references(() => ouvidoriaManifestations.id),
  eventType: varchar("event_type", { length: 80 }).notNull(),
  publicDescription: text("public_description"),
  isPublic: boolean("is_public").notNull().default(false),
  requestId: varchar("request_id", { length: 120 }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [index("ouvidoria_timeline_public_idx").on(table.manifestationId, table.isPublic, table.createdAt)]);

export const ouvidoriaPublicRateLimits = pgTable("ouvidoria_public_rate_limits", {
  bucketHash: varchar("bucket_hash", { length: 64 }).primaryKey(),
  attempts: integer("attempts").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
}, (table) => [index("ouvidoria_public_limits_expiry_idx").on(table.expiresAt)]);

// Session storage table (mandatory for Replit Auth)
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table
export const users = pgTable("users", {
  id: varchar("id").primaryKey(),
  email: varchar("email").unique(),
  name: varchar("name").notNull(),
  slug: varchar("slug").unique(), // URL-friendly version of name for public pages
  profileImageUrl: varchar("profile_image_url"),
  cpf: varchar("cpf").unique(),
  birthDate: timestamp("birth_date"),
  zipCode: varchar("zip_code"),
  address: varchar("address"),
  neighborhood: varchar("neighborhood"),
  number: varchar("number"),
  city: varchar("city"),
  state: varchar("state"),
  role: varchar("role").default("councilor").notNull(), // "admin", "councilor", or "executive"
  legislatureId: integer("legislature_id"),
  maritalStatus: varchar("marital_status"),
  occupation: varchar("occupation"),
  education: varchar("education"),
  partido: varchar("partido"),
  password: varchar("password"),
  emailVerified: boolean("email_verified").default(false),
  verificationToken: varchar("verification_token"),
  emailVerificationSentAt: timestamp("email_verification_sent_at"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const profileModuleAccess = pgTable("profile_module_access", {
  id: integer("id").primaryKey().default(1),
  permissions: jsonb("permissions").$type<import("./moduleAccess").ModuleAccessConfig>().notNull(),
  revision: integer("revision").notNull().default(1),
  updatedBy: varchar("updated_by").notNull().references(() => users.id),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  check("profile_module_access_singleton", sql`${table.id} = 1`),
  check("profile_module_access_revision", sql`${table.revision} > 0`),
  check("profile_module_access_object", sql`jsonb_typeof(${table.permissions}) = 'object'`),
]);

export const usersRelations = relations(users, ({ one, many }) => ({
  legislature: one(legislatures, {
    fields: [users.legislatureId],
    references: [legislatures.id],
  }),
  authoredActivities: many(legislativeActivitiesAuthors),
}));

// Legislature table
export const legislatures = pgTable("legislatures", {
  id: serial("id").primaryKey(),
  number: integer("number").notNull().unique(),
  startDate: timestamp("start_date").notNull(),
  endDate: timestamp("end_date").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const legislaturesRelations = relations(legislatures, ({ many }) => ({
  users: many(users),
  events: many(events),
}));

// Events table
export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  eventNumber: integer("event_number").notNull(),
  eventDate: timestamp("event_date").notNull(),
  eventTime: varchar("event_time").notNull(),
  location: varchar("location").notNull(),
  mapUrl: varchar("map_url"),
  videoUrl: varchar("video_url"), // YouTube video link
  category: varchar("category").notNull(), // "Sessão Ordinária", "Sessão Extraordinária", or "Reunião Comissão"
  exerciseYear: integer("exercise_year").notNull().default(sql`EXTRACT(YEAR FROM CURRENT_DATE)::integer`),
  legislatureId: integer("legislature_id").notNull(),
  description: text("description").notNull(),
  status: varchar("status").notNull(), // "Aberto", "Andamento", "Concluido", "Cancelado"
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const eventsRelations = relations(events, ({ one, many }) => ({
  legislature: one(legislatures, {
    fields: [events.legislatureId],
    references: [legislatures.id],
  }),
  activities: many(legislativeActivities),
  documents: many(documents, { relationName: "event_documents" }),
  committees: many(eventCommittees),
  activityDocuments: many(eventActivityDocuments),
  comments: many(eventComments),
  images: many(eventImages),
}));

// Legislative Activities table
export const legislativeActivities = pgTable("legislative_activities", {
  id: serial("id").primaryKey(),
  activityNumber: integer("activity_number").notNull(),
  activityDate: timestamp("activity_date").notNull(),
  description: text("description").notNull(),
  eventId: integer("event_id"),
  activityType: varchar("activity_type").notNull(), // "Pauta", "Indicação", "Requerimento", "Resolução", "Mensagem", "Moção", "Projeto de Lei", "Projeto de Lei Complementar", "Projeto de Decreto Legislativo", "Projeto de Decreto"
  situacao: varchar("situacao").notNull().default("Aguardando Análise"), // "Arquivado", "Aguardando Análise", "Análise de Parecer", "Aguardando Deliberação", "Aguardando Despacho do Presidente", "Aguardando Envio ao Executivo", "Devolvida ao Autor", "Pronta para Pauta", "Tramitando em Conjunto", "Tramitação Finalizada", "Vetado"
  regimeTramitacao: varchar("regime_tramitacao").notNull().default("Ordinária"), // "Ordinária", "Urgente"
  exercicio: varchar("exercicio").notNull().default("2025"), // "2025", "2024", etc.
  filePath: varchar("file_path"),
  fileName: varchar("file_name"),
  fileType: varchar("file_type"),
  approvalType: varchar("approval_type"), // "councilors", "committees", null (no approval needed)
  approved: boolean("approved"),
  approvedBy: varchar("approved_by"),
  approvedAt: timestamp("approved_at"),
  approvalComment: text("approval_comment"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const legislativeActivitiesRelations = relations(legislativeActivities, ({ one, many }) => ({
  event: one(events, {
    fields: [legislativeActivities.eventId],
    references: [events.id],
  }),
  authors: many(legislativeActivitiesAuthors),
  documents: many(documents, {
    relationName: "activity_documents",
  }),
  votes: many(activityVotes),
  committeeApprovals: many(committeeActivityApprovals),
  eventDocuments: many(eventActivityDocuments),
}));

// Legislative Activities Authors (many-to-many)
export const legislativeActivitiesAuthors = pgTable(
  "legislative_activities_authors",
  {
    activityId: integer("activity_id").notNull(),
    userId: varchar("user_id").notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.activityId, table.userId] }),
  }),
);

// News Articles table
export const newsArticles = pgTable("news_articles", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 500 }).notNull(),
  slug: varchar("slug", { length: 500 }).unique().notNull(),
  excerpt: text("excerpt").notNull(),
  content: text("content").notNull(),
  authorId: varchar("author_id").notNull(),
  categoryId: integer("category_id"),
  publishedAt: timestamp("published_at"),
  status: varchar("status", { length: 20 }).notNull().default("draft"), // draft, published, archived
  featured: boolean("featured").default(false),
  views: integer("views").default(0),
  likes: integer("likes").default(0),
  imageUrl: varchar("image_url"),
  metaTitle: varchar("meta_title", { length: 255 }),
  metaDescription: text("meta_description"),
  tags: text("tags").array(), // Array of tag strings
  gallery: text("gallery").array(), // Array of image URLs
  councilorIds: varchar("councilor_ids").array().notNull().default(sql`'{}'::varchar[]`),
  eventId: integer("event_id").references(() => events.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// News Categories table
export const newsCategories = pgTable("news_categories", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  description: text("description"),
  color: varchar("color", { length: 7 }).default("#6B7280"), // Hex color code
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// News Comments table
export const newsComments = pgTable("news_comments", {
  id: serial("id").primaryKey(),
  articleId: integer("article_id").notNull(),
  authorName: varchar("author_name", { length: 255 }).notNull(),
  authorEmail: varchar("author_email", { length: 255 }).notNull(),
  content: text("content").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("pending"), // pending, approved, rejected
  parentId: integer("parent_id"), // For nested comments
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const legislativeActivitiesAuthorsRelations = relations(
  legislativeActivitiesAuthors,
  ({ one }) => ({
    activity: one(legislativeActivities, {
      fields: [legislativeActivitiesAuthors.activityId],
      references: [legislativeActivities.id],
    }),
    user: one(users, {
      fields: [legislativeActivitiesAuthors.userId],
      references: [users.id],
    }),
  }),
);

// Documents table
export const documents = pgTable("documents", {
  id: serial("id").primaryKey(),
  documentNumber: integer("document_number").notNull(),
  documentType: varchar("document_type").notNull(), // "Pauta", "Decreto", "Decreto Legislativo", "Lei Complementar", "Oficio", "Controle Interno", "Estatuto", "Lei Orgânica", "Estrutura Organizacional", "Audiência Pública", "Ato da Mesa", "Pareceres", "Regimento Interno"
  category: varchar("category"),
  documentDate: timestamp("document_date").notNull(),
  authorType: varchar("author_type").notNull(), // "Legislativo", "Executivo"
  description: text("description").notNull(),
  filePath: varchar("file_path"),
  fileName: varchar("file_name"),
  fileType: varchar("file_type"),
  status: varchar("status").notNull(), // "Vigente", "Revogada", "Alterada", "Suspenso"
  activityId: integer("activity_id"), // Related legislative activity (optional)
  eventId: integer("event_id"), // Related event (optional)
  parentDocumentId: integer("parent_document_id"), // For document versioning
  exercicio: varchar("exercicio").notNull().default("2026"), // "2026", "2025", "2024", etc.
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const documentsRelations = relations(documents, ({ one, many }) => ({
  activity: one(legislativeActivities, {
    fields: [documents.activityId],
    references: [legislativeActivities.id],
    relationName: "activity_documents",
  }),
  event: one(events, {
    fields: [documents.eventId],
    references: [events.id],
    relationName: "event_documents",
  }),
  parentDocument: one(documents, {
    fields: [documents.parentDocumentId],
    references: [documents.id],
  }),
  childDocuments: many(documents, {
    relationName: "document_versions",
  }),
  votes: many(documentVotes),
  eventActivityLinks: many(eventActivityDocuments),
}));

export const sessionAgendas = pgTable("session_agendas", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  status: varchar("status").$type<SessionAgendaStatus>().notNull().default("rascunho"),
  revision: integer("revision").notNull().default(0),
  sections: jsonb("sections").$type<SessionAgendaSection[]>().notNull().default([]),
  publishedDocumentId: integer("published_document_id").references(() => documents.id, { onDelete: "restrict" }),
  createdBy: varchar("created_by").notNull(),
  updatedBy: varchar("updated_by").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("session_agendas_event_id_unique").on(table.eventId),
  index("session_agendas_status_idx").on(table.status),
  check("session_agendas_status_check", sql`${table.status} in ('rascunho', 'revisao', 'publicada', 'execucao', 'concluida', 'arquivada', 'cancelada')`),
  check("session_agendas_sections_array_check", sql`jsonb_typeof(${table.sections}) = 'array'`),
]);

export const sessionAgendaHistory = pgTable("session_agenda_history", {
  id: serial("id").primaryKey(),
  agendaId: integer("agenda_id").notNull().references(() => sessionAgendas.id, { onDelete: "cascade" }),
  action: varchar("action").notNull(),
  fromStatus: varchar("from_status"),
  toStatus: varchar("to_status").notNull(),
  justification: text("justification"),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
  actorId: varchar("actor_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  index("session_agenda_history_agenda_idx").on(table.agendaId, table.createdAt),
]);

export const sessionAgendasRelations = relations(sessionAgendas, ({ one, many }) => ({
  event: one(events, { fields: [sessionAgendas.eventId], references: [events.id] }),
  publishedDocument: one(documents, { fields: [sessionAgendas.publishedDocumentId], references: [documents.id] }),
  history: many(sessionAgendaHistory),
}));

export const sessionAgendaHistoryRelations = relations(sessionAgendaHistory, ({ one }) => ({
  agenda: one(sessionAgendas, { fields: [sessionAgendaHistory.agendaId], references: [sessionAgendas.id] }),
}));

export const sessionAgendaNotifications = pgTable("session_agenda_notifications", {
  id: serial("id").primaryKey(),
  agendaId: integer("agenda_id").notNull().references(() => sessionAgendas.id, { onDelete: "cascade" }),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  publishedDocumentId: integer("published_document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
  recipientUserId: varchar("recipient_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: varchar("type").notNull().default("session_agenda_published"),
  message: text("message").notNull(),
  linkPath: varchar("link_path").notNull().default("/gestao-sessoes/painel-vereador"),
  recipientEmail: varchar("recipient_email"),
  readAt: timestamp("read_at"),
  emailStatus: varchar("email_status").notNull().default("pending"),
  emailAttempts: integer("email_attempts").notNull().default(0),
  emailNextAttemptAt: timestamp("email_next_attempt_at").notNull().defaultNow(),
  emailStartedAt: timestamp("email_started_at"),
  emailSentAt: timestamp("email_sent_at"),
  emailLastError: varchar("email_last_error", { length: 240 }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  unique("session_agenda_notifications_document_user_unique").on(table.publishedDocumentId, table.recipientUserId),
  index("session_agenda_notifications_recipient_created_idx")
    .on(table.recipientUserId, table.createdAt.desc(), table.id.desc()),
  index("session_agenda_notifications_email_queue_idx")
    .on(table.emailStatus, table.emailNextAttemptAt, table.createdAt)
    .where(sql`${table.emailStatus} in ('pending', 'failed', 'sending')`),
  check("session_agenda_notifications_type_check", sql`${table.type} = 'session_agenda_published'`),
  check("session_agenda_notifications_email_status_check", sql`${table.emailStatus} in ('pending', 'sending', 'sent', 'failed', 'blocked', 'uncertain', 'skipped', 'simulated')`),
  check("session_agenda_notifications_email_attempts_check", sql`${table.emailAttempts} >= 0`),
  check("session_agenda_notifications_email_sent_check", sql`${table.emailStatus} <> 'sent' OR ${table.emailSentAt} IS NOT NULL`),
]);

export const sessionMinutesVersions = pgTable("session_minutes_versions", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  version: integer("version").notNull(),
  revision: integer("revision").notNull().default(1),
  requestId: uuid("request_id").notNull().unique(),
  requestPayload: jsonb("request_payload").notNull(),
  status: varchar("status", { length: 16 }).notNull().default("draft"),
  body: text("body").notNull(), snapshot: jsonb("snapshot").notNull(),
  contentHash: varchar("content_hash", { length: 64 }).notNull(), reason: text("reason").notNull().default(""),
  createdBy: varchar("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdName: text("created_name").notNull(), createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  approvedBy: varchar("approved_by").references(() => users.id, { onDelete: "restrict" }),
  approvedName: text("approved_name"), approvedAt: timestamp("approved_at", { withTimezone: true }),
  signedBy: varchar("signed_by").references(() => users.id, { onDelete: "restrict" }),
  signedName: text("signed_name"), signedAt: timestamp("signed_at", { withTimezone: true }),
  signedHash: varchar("signed_hash", { length: 64 }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  documentId: integer("document_id").references(() => documents.id, { onDelete: "restrict" }),
  reportDocumentId: integer("report_document_id").references(() => documents.id, { onDelete: "restrict" }),
  history: jsonb("history").notNull().default([]),
}, table => [
  unique("session_minutes_event_version_key").on(table.eventId, table.version),
  check("session_minutes_version_check", sql`${table.version} > 0 AND ${table.revision} > 0`),
  check("session_minutes_status_check", sql`${table.status} IN ('draft','review','approved','signed','published')`),
  check("session_minutes_approval_check", sql`${table.status} NOT IN ('approved','signed','published') OR (${table.approvedBy} IS NOT NULL AND ${table.approvedAt} IS NOT NULL)`),
  check("session_minutes_signature_check", sql`${table.status} NOT IN ('signed','published') OR (${table.signedBy} IS NOT NULL AND ${table.signedAt} IS NOT NULL AND ${table.signedHash} IS NOT NULL AND ${table.signedHash}=${table.contentHash})`),
  check("session_minutes_publication_check", sql`${table.status} <> 'published' OR (${table.documentId} IS NOT NULL AND ${table.reportDocumentId} IS NOT NULL AND ${table.publishedAt} IS NOT NULL)`),
]);
export const sessionMinutesHeads = pgTable("session_minutes_heads", {
  eventId: integer("event_id").primaryKey().references(() => events.id, { onDelete: "restrict" }),
  version: integer("version").notNull(), revision: integer("revision").notNull().default(1),
}, table => [check("session_minutes_heads_version_check",sql`${table.version}>0 AND ${table.revision}>0`)]);

export const sessionAudioAssets = pgTable("session_audio_assets", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  filePath: text("file_path").notNull(), fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(), bytes: integer("bytes").notNull(),
  createdBy: varchar("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdName: text("created_name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  generationToken: uuid("generation_token"),
  generationStartedAt: timestamp("generation_started_at", { withTimezone: true }),
}, table => [
  unique("session_audio_id_event_key").on(table.id, table.eventId),
  index("session_audio_event_idx").on(table.eventId),
  check("session_audio_bytes_check", sql`${table.bytes}>0 AND ${table.bytes}<=12582912`),
]);
export const sessionAiDrafts = pgTable("session_ai_drafts", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  audioId: integer("audio_id").notNull(), revision: integer("revision").notNull().default(1),
  transcript: text("transcript").notNull(), summary: text("summary").notNull(),
  originalTranscript: text("original_transcript").notNull(), originalSummary: text("original_summary").notNull(),
  provider: text("provider").notNull(), model: text("model").notNull(),
  createdBy: varchar("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdName: text("created_name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedBy: varchar("reviewed_by").references(() => users.id, { onDelete: "restrict" }),
  reviewedName: text("reviewed_name"), reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  history: jsonb("history").notNull().default([]),
}, table => [
  foreignKey({ columns: [table.audioId,table.eventId], foreignColumns: [sessionAudioAssets.id,sessionAudioAssets.eventId] }).onDelete("restrict"),
  index("session_ai_event_idx").on(table.eventId),
  check("session_ai_revision_check",sql`${table.revision}>0`),
]);

export const sessionReportVersions = pgTable("session_report_versions", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  version: integer("version").notNull(),
  snapshot: jsonb("snapshot").notNull(),
  filePath: text("file_path").notNull(),
  fileName: varchar("file_name", { length: 180 }).notNull(),
  generatedBy: varchar("generated_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("session_report_versions_event_version_uidx").on(table.eventId, table.version),
  index("session_report_versions_event_generated_idx").on(table.eventId, table.generatedAt),
  check("session_report_versions_version_check", sql`${table.version} > 0`),
]);

export const sessionAgendaPermissions = pgTable("session_agenda_permissions", {
  id: integer("id").primaryKey(),
  prepareRoles: jsonb("prepare_roles").$type<string[]>().notNull().default(["admin"]),
  reviewRoles: jsonb("review_roles").$type<string[]>().notNull().default(["admin"]),
  publishRoles: jsonb("publish_roles").$type<string[]>().notNull().default(["admin"]),
  updatedBy: varchar("updated_by"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => [
  check("session_agenda_permissions_singleton_check", sql`${table.id} = 1`),
  check("session_agenda_permissions_prepare_array_check", sql`jsonb_typeof(${table.prepareRoles}) = 'array'`),
  check("session_agenda_permissions_review_array_check", sql`jsonb_typeof(${table.reviewRoles}) = 'array'`),
  check("session_agenda_permissions_publish_array_check", sql`jsonb_typeof(${table.publishRoles}) = 'array'`),
]);

export const sessionPanelVotingRounds = pgTable("session_panel_voting_rounds", {
  id: uuid("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  itemId: varchar("item_id", { length: 80 }).notNull(),
  sequence: integer("sequence").notNull(),
  status: varchar("status", { length: 12 }).notNull().default("open"),
  workflow: jsonb("workflow").notNull().default({}),
  context: jsonb("context").notNull().default({}),
  invalidated: boolean("invalidated").notNull().default(false),
  openedBy: varchar("opened_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
  closedBy: varchar("closed_by").references(() => users.id, { onDelete: "restrict" }),
  closedAt: timestamp("closed_at", { withTimezone: true }),
}, (table) => [
  uniqueIndex("session_panel_one_plenary_round_uidx").on(sql`(true)`).where(sql`${table.status} = 'open'`),
  uniqueIndex("session_panel_round_sequence_uidx").on(table.eventId, table.itemId, table.sequence),
  uniqueIndex("session_panel_one_open_round_event_uidx").on(table.eventId).where(sql`${table.status} = 'open'`),
  index("session_panel_round_event_idx").on(table.eventId, table.openedAt),
  check("session_panel_round_status_check", sql`${table.status} in ('open', 'closed')`),
  check("session_panel_round_sequence_check", sql`${table.sequence} > 0`),
]);

export const sessionPanelRuntime = pgTable("session_panel_runtime", {
  eventId: integer("event_id").primaryKey().references(() => events.id, { onDelete: "restrict" }),
  currentItemId: varchar("current_item_id", { length: 80 }),
  votingStates: jsonb("voting_states").notNull().default({}),
  attendanceCallOpen: boolean("attendance_call_open").notNull().default(false),
  speechRequestsOpen: boolean("speech_requests_open").notNull().default(false),
  activeSpeakerRequestId: uuid("active_speaker_request_id"),
  activeVotingRoundId: uuid("active_voting_round_id").references(() => sessionPanelVotingRounds.id, { onDelete: "restrict" }),
  timerStartedAt: timestamp("timer_started_at", { withTimezone: true }),
  timerElapsedSeconds: integer("timer_elapsed_seconds").notNull().default(0),
  revision: integer("revision").notNull().default(0),
  updatedBy: varchar("updated_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("session_panel_runtime_elapsed_check", sql`${table.timerElapsedSeconds} >= 0`),
  check("session_panel_runtime_revision_check", sql`${table.revision} >= 0`),
]);

export const sessionPanelAttendanceConfirmations = pgTable("session_panel_attendance_confirmations", {
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.eventId, table.userId], name: "session_panel_attendance_confirmations_pkey" }),
]);

export const sessionAttendanceOperators = pgTable("session_attendance_operators", {
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  grantedBy: varchar("granted_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (table) => [
  primaryKey({ columns: [table.eventId, table.userId], name: "session_attendance_operators_pkey" }),
  index("session_attendance_operators_user_idx").on(table.userId, table.eventId).where(sql`${table.revokedAt} IS NULL`),
]);

export const sessionAttendanceQuorums = pgTable("session_attendance_quorums", {
  eventId: integer("event_id").primaryKey().references(() => events.id, { onDelete: "restrict" }),
  minimum: integer("minimum").notNull(),
  rule: text("rule").notNull(),
  basis: text("basis").notNull(),
  updatedBy: varchar("updated_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("session_attendance_quorums_minimum_check", sql`${table.minimum} > 0`),
]);

export const sessionAttendanceCalls = pgTable("session_attendance_calls", {
  id: uuid("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  callType: varchar("call_type", { length: 30 }).notNull(),
  status: varchar("status", { length: 12 }).notNull().default("open"),
  openedBy: varchar("opened_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
  closedBy: varchar("closed_by").references(() => users.id, { onDelete: "restrict" }),
  closedAt: timestamp("closed_at", { withTimezone: true }),
}, (table) => [
  uniqueIndex("session_attendance_one_open_call_uidx")
    .on(table.eventId)
    .where(sql`${table.status} = 'open'`),
  index("session_attendance_calls_event_idx").on(table.eventId, table.openedAt),
  check("session_attendance_call_type_check", sql`${table.callType} in ('initial', 'intermediate', 'for_voting', 'after_suspension', 'extraordinary', 'final')`),
  check("session_attendance_call_status_check", sql`${table.status} in ('open', 'closed')`),
]);

export const sessionAttendanceMovements = pgTable("session_attendance_movements", {
  id: uuid("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  callId: uuid("call_id").references(() => sessionAttendanceCalls.id, { onDelete: "restrict" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  movementType: varchar("movement_type", { length: 24 }).notNull(),
  source: varchar("source", { length: 16 }).notNull(),
  actorId: varchar("actor_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  reason: text("reason"),
  correctsMovementId: uuid("corrects_movement_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("session_attendance_movements_event_idx").on(table.eventId, table.occurredAt),
  index("session_attendance_movements_user_idx").on(table.userId, table.eventId, table.occurredAt),
  uniqueIndex("session_attendance_one_correction_uidx")
    .on(table.correctsMovementId)
    .where(sql`${table.correctsMovementId} IS NOT NULL`),
  uniqueIndex("session_attendance_one_self_confirmation_per_call_uidx")
    .on(table.eventId, table.callId, table.userId)
    .where(sql`${table.source} = 'self' AND ${table.movementType} = 'present' AND ${table.callId} IS NOT NULL`),
  check("session_attendance_movement_type_check", sql`${table.movementType} in ('present', 'late', 'temporary_exit', 'permanent_exit', 'return', 'absent', 'justified')`),
  check("session_attendance_movement_source_check", sql`${table.source} in ('self', 'operator', 'system')`),
  foreignKey({
    columns: [table.correctsMovementId],
    foreignColumns: [table.id],
    name: "session_attendance_movement_correction_fk",
  }).onDelete("restrict"),
]);

export const sessionAttendanceJustifications = pgTable("session_attendance_justifications", {
  id: uuid("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  submittedBy: varchar("submitted_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  reason: text("reason").notNull(),
  deadlineAt: timestamp("deadline_at", { withTimezone: true }),
  filePath: text("file_path"),
  fileName: varchar("file_name", { length: 180 }),
  fileType: varchar("file_type", { length: 120 }),
  status: varchar("status", { length: 12 }).notNull().default("pending"),
  decidedBy: varchar("decided_by").references(() => users.id, { onDelete: "restrict" }),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  decisionReason: text("decision_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("session_attendance_justifications_event_idx").on(table.eventId, table.status, table.createdAt),
  index("session_attendance_justifications_user_idx").on(table.userId, table.createdAt),
  check("session_attendance_justification_status_check", sql`${table.status} in ('pending', 'approved', 'rejected')`),
]);

export const sessionPanelSpeakerRequests = pgTable("session_panel_speaker_requests", {
  id: uuid("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  itemId: varchar("item_id", { length: 80 }),
  status: varchar("status", { length: 12 }).notNull().default("requested"),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  speechState: jsonb("speech_state").notNull().default({}),
  handledBy: varchar("handled_by").references(() => users.id, { onDelete: "restrict" }),
  handledAt: timestamp("handled_at", { withTimezone: true }),
}, (table) => [
  uniqueIndex("session_panel_speaker_active_user_uidx").on(table.eventId, table.userId)
    .where(sql`${table.status} in ('requested', 'speaking')`),
  uniqueIndex("session_panel_one_active_speaker_uidx").on(table.eventId)
    .where(sql`${table.status} = 'speaking'`),
  index("session_panel_speaker_queue_idx").on(table.eventId, table.status, table.requestedAt),
  check("session_panel_speaker_status_check", sql`${table.status} in ('requested', 'speaking', 'finished', 'cancelled')`),
]);

export const sessionSpeakerRecordings = pgTable("session_speaker_recordings", {
  id: uuid("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  speakerRequestId: uuid("speaker_request_id").notNull().references(() => sessionPanelSpeakerRequests.id, { onDelete: "restrict" }),
  filePath: text("file_path").notNull(),
  fileName: text("file_name").notNull(),
  mimeType: varchar("mime_type", { length: 80 }).notNull(),
  bytes: integer("bytes").notNull(),
  createdBy: varchar("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdName: text("created_name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("session_speaker_recordings_request_key").on(table.speakerRequestId),
  index("session_speaker_recordings_event_idx").on(table.eventId, table.createdAt),
  check("session_speaker_recordings_bytes_check", sql`${table.bytes} > 0 AND ${table.bytes} <= 20971520`),
  check("session_speaker_recordings_mime_check", sql`${table.mimeType} IN ('audio/webm','audio/ogg','audio/mp4')`),
]);

export const sessionPanelVotes = pgTable("session_panel_votes", {
  id: uuid("id").primaryKey(),
  roundId: uuid("round_id").notNull().references(() => sessionPanelVotingRounds.id, { onDelete: "restrict" }),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  itemId: varchar("item_id", { length: 80 }).notNull(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  choice: varchar("choice", { length: 12 }).notNull(),
  requestId: uuid("request_id").notNull().unique(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  source: varchar("source", { length: 16 }).notNull().default("electronic"),
  recordedBy: varchar("recorded_by").references(() => users.id, { onDelete: "restrict" }),
  voteRevision: integer("vote_revision").notNull().default(0),
}, (table) => [
  uniqueIndex("session_panel_vote_round_user_uidx").on(table.roundId, table.userId),
  index("session_panel_vote_event_item_idx").on(table.eventId, table.itemId, table.receivedAt),
  check("session_panel_vote_choice_check", sql`${table.choice} in ('A_FAVOR', 'CONTRA', 'ABSTENCAO')`),
  check("session_panel_vote_source_check", sql`${table.source} in ('electronic', 'manual')`),
  check("session_panel_vote_revision_check", sql`${table.voteRevision} >= 0`),
]);

export const sessionPanelBallotRecords = pgTable("session_panel_ballot_records", {
  id: uuid("id").primaryKey(),
  requestId: uuid("request_id").notNull().unique(),
  voteId: uuid("vote_id").notNull().references(() => sessionPanelVotes.id, { onDelete: "restrict" }),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  roundId: uuid("round_id").notNull().references(() => sessionPanelVotingRounds.id, { onDelete: "restrict" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  actorId: varchar("actor_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  choice: varchar("choice", { length: 12 }).notNull(),
  previousChoice: varchar("previous_choice", { length: 12 }),
  source: varchar("source", { length: 16 }).notNull(),
  reason: text("reason"),
  authorization: jsonb("authorization_snapshot"),
  voteRevision: integer("vote_revision").notNull().default(0),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [
  index("session_panel_ballot_records_round_idx").on(table.roundId, table.userId, table.recordedAt),
  check("session_panel_ballot_records_choice_check", sql`${table.choice} in ('A_FAVOR', 'CONTRA', 'ABSTENCAO')`),
  check("session_panel_ballot_records_source_check", sql`${table.source} in ('electronic', 'manual', 'correction')`),
]);

export const sessionPanelControlEvents = pgTable("session_panel_control_events", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").notNull().references(() => events.id, { onDelete: "restrict" }),
  actorId: varchar("actor_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  action: varchar("action", { length: 40 }).notNull(),
  revision: integer("revision").notNull(),
  details: jsonb("details").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("session_panel_control_events_event_idx").on(table.eventId, table.id),
]);

// Document Votes table - For councilors to vote on documents
export const documentVotes = pgTable("document_votes", {
  id: serial("id").primaryKey(),
  documentId: integer("document_id").notNull(),
  userId: varchar("user_id").notNull(),
  vote: varchar("vote").notNull(), // "Aprovado" or "Reprovado"
  votedAt: timestamp("voted_at").defaultNow(),
  comment: text("comment"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const documentVotesRelations = relations(documentVotes, ({ one }) => ({
  document: one(documents, {
    fields: [documentVotes.documentId],
    references: [documents.id],
  }),
  user: one(users, {
    fields: [documentVotes.userId],
    references: [users.id],
  }),
}));

// Event Attendance table - To track councilor attendance at events
export const eventAttendance = pgTable("event_attendance", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").notNull(),
  userId: varchar("user_id").notNull(),
  status: varchar("status").notNull(), // "Presente" or "Ausente"
  registeredAt: timestamp("registered_at").defaultNow(),
  registeredBy: varchar("registered_by").notNull(), // Admin user who registered attendance
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const eventAttendanceRelations = relations(eventAttendance, ({ one }) => ({
  event: one(events, {
    fields: [eventAttendance.eventId],
    references: [events.id],
  }),
  user: one(users, {
    fields: [eventAttendance.userId],
    references: [users.id],
  }),
  registrar: one(users, {
    fields: [eventAttendance.registeredBy],
    references: [users.id],
  }),
}));

// Activity Timeline table - To track activity changes and status updates
export const activityTimeline = pgTable("activity_timeline", {
  id: serial("id").primaryKey(),
  activityId: integer("activity_id").notNull(),
  eventType: varchar("event_type").notNull(), // "Criação", "Atualização", "Votação", "Aprovação", "Reprovação"
  description: text("description").notNull(),
  createdBy: varchar("created_by").notNull(),
  eventDate: timestamp("event_date").defaultNow(),
  metadata: json("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const activityTimelineRelations = relations(activityTimeline, ({ one }) => ({
  activity: one(legislativeActivities, {
    fields: [activityTimeline.activityId],
    references: [legislativeActivities.id],
  }),
  user: one(users, {
    fields: [activityTimeline.createdBy],
    references: [users.id],
  }),
}));

// Activity Votes table - Para rastrear votos de vereadores em atividades legislativas por evento
export const activityVotes = pgTable("activity_votes", {
  id: serial("id").primaryKey(),
  activityId: integer("activity_id").notNull(),
  eventId: integer("event_id").notNull(), // Novo campo para associar voto ao evento
  userId: varchar("user_id").notNull(),
  vote: boolean("vote").notNull(), // true para aprovação, false para reprovação
  votedAt: timestamp("voted_at").defaultNow(),
  comment: text("comment"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const activityVotesRelations = relations(activityVotes, ({ one }) => ({
  activity: one(legislativeActivities, {
    fields: [activityVotes.activityId],
    references: [legislativeActivities.id],
  }),
  event: one(events, {
    fields: [activityVotes.eventId],
    references: [events.id],
  }),
  user: one(users, {
    fields: [activityVotes.userId],
    references: [users.id],
  }),
}));

// Committee Activity Approvals table - For committee members to approve activities in committee meetings
export const committeeActivityApprovals = pgTable("committee_activity_approvals", {
  id: serial("id").primaryKey(),
  activityId: integer("activity_id").notNull(),
  committeeId: integer("committee_id").notNull(),
  userId: varchar("user_id").notNull(), // Committee member who voted
  vote: varchar("vote").notNull(), // "Aprovado" or "Reprovado"
  votedAt: timestamp("voted_at").defaultNow(),
  comment: text("comment"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Event Activity Documents table - Junction table for many-to-many relationship between events and activity documents
export const eventActivityDocuments = pgTable("event_activity_documents", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").notNull(),
  activityId: integer("activity_id").notNull(),
  documentId: integer("document_id").notNull(),
  linkedAt: timestamp("linked_at").defaultNow(),
  linkedBy: varchar("linked_by").notNull(), // User who created the link
  notes: text("notes"), // Optional notes about the link
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const committeeActivityApprovalsRelations = relations(committeeActivityApprovals, ({ one }) => ({
  activity: one(legislativeActivities, {
    fields: [committeeActivityApprovals.activityId],
    references: [legislativeActivities.id],
  }),
  committee: one(committees, {
    fields: [committeeActivityApprovals.committeeId],
    references: [committees.id],
  }),
  user: one(users, {
    fields: [committeeActivityApprovals.userId],
    references: [users.id],
  }),
}));

export const eventActivityDocumentsRelations = relations(eventActivityDocuments, ({ one }) => ({
  event: one(events, {
    fields: [eventActivityDocuments.eventId],
    references: [events.id],
  }),
  activity: one(legislativeActivities, {
    fields: [eventActivityDocuments.activityId],
    references: [legislativeActivities.id],
  }),
  document: one(documents, {
    fields: [eventActivityDocuments.documentId],
    references: [documents.id],
  }),
  linkedByUser: one(users, {
    fields: [eventActivityDocuments.linkedBy],
    references: [users.id],
  }),
}));

// Dashboard Stats View (for quick dashboard data retrieval)
export type DashboardStats = {
  legislatureCount: number;
  activeEventCount: number;
  pendingActivityCount: number;
  documentCount: number;
};

// Insert schemas
export const insertUserSchema = createInsertSchema(users).pick({
  email: true,
  name: true,
  cpf: true,
  birthDate: true,
  zipCode: true,
  address: true,
  neighborhood: true,
  number: true,
  city: true,
  state: true,
  role: true,
  legislatureId: true,
  maritalStatus: true,
  occupation: true,
  education: true,
  password: true,
}).extend({
  role: z.enum(["admin", "restricted", "councilor", "executive"]).default("councilor"),
});

export const insertLegislatureSchema = createInsertSchema(legislatures).pick({
  number: true,
  startDate: true, 
  endDate: true,
});

export const insertEventSchema = createInsertSchema(events).pick({
  eventNumber: true,
  eventDate: true,
  eventTime: true,
  location: true,
  mapUrl: true,
  videoUrl: true,
  category: true,
  exerciseYear: true,
  legislatureId: true,
  description: true,
  status: true,
});

export const insertLegislativeActivitySchema = createInsertSchema(legislativeActivities).pick({
  activityNumber: true,
  activityDate: true,
  description: true,
  eventId: true,
  activityType: true,
  situacao: true,
  regimeTramitacao: true,
  exercicio: true,
  approvalType: true,
});

export const insertDocumentSchema = createInsertSchema(documents).pick({
  documentNumber: true,
  documentType: true,
  category: true,
  documentDate: true,
  authorType: true,
  description: true,
  status: true,
  activityId: true,
  parentDocumentId: true,
  exercicio: true,
});

export const insertActivityDocumentSettingSchema = createInsertSchema(activityDocumentSettings).pick({
  module: true,
  settingType: true,
  value: true,
  sortOrder: true,
}).extend({
  module: z.enum(["activity", "document"]),
  settingType: z.enum(["type", "status", "exercise", "category"]),
  value: z.string().min(1),
  sortOrder: z.number().int().default(0),
}).refine((setting) => setting.settingType !== "category" || setting.module === "document", {
  message: "Categoria só pode ser configurada para documentos",
  path: ["settingType"],
});

// Type definitions
export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

export type InsertLegislature = z.infer<typeof insertLegislatureSchema>;
export type Legislature = typeof legislatures.$inferSelect;

export type InsertEvent = z.infer<typeof insertEventSchema>;
export type Event = typeof events.$inferSelect;

export type InsertLegislativeActivity = z.infer<typeof insertLegislativeActivitySchema>;
export type LegislativeActivity = typeof legislativeActivities.$inferSelect & {
  authors?: User[];
};

export type InsertDocument = z.infer<typeof insertDocumentSchema>;
export type Document = typeof documents.$inferSelect;
export type SessionAgenda = typeof sessionAgendas.$inferSelect;
export type SessionAgendaHistory = typeof sessionAgendaHistory.$inferSelect;
export type SessionPanelRuntime = typeof sessionPanelRuntime.$inferSelect;
export type SessionPanelSpeakerRequest = typeof sessionPanelSpeakerRequests.$inferSelect;
export type SessionPanelVotingRound = typeof sessionPanelVotingRounds.$inferSelect;
export type SessionPanelVote = typeof sessionPanelVotes.$inferSelect;
export type ActivityDocumentSetting = typeof activityDocumentSettings.$inferSelect;
export type InsertActivityDocumentSetting = z.infer<typeof insertActivityDocumentSettingSchema>;

export const insertDocumentVoteSchema = createInsertSchema(documentVotes).pick({
  documentId: true,
  userId: true,
  vote: true,
  comment: true,
});

export const insertEventActivityDocumentSchema = createInsertSchema(eventActivityDocuments).pick({
  eventId: true,
  activityId: true,
  documentId: true,
  linkedBy: true,
  notes: true,
});

export type InsertEventActivityDocument = z.infer<typeof insertEventActivityDocumentSchema>;
export type EventActivityDocument = typeof eventActivityDocuments.$inferSelect;

// News Articles Relations
export const newsArticlesRelations = relations(newsArticles, ({ one, many }) => ({
  author: one(users, {
    fields: [newsArticles.authorId],
    references: [users.id],
  }),
  category: one(newsCategories, {
    fields: [newsArticles.categoryId],
    references: [newsCategories.id],
  }),
  comments: many(newsComments),
}));

// News Categories Relations
export const newsCategoriesRelations = relations(newsCategories, ({ many }) => ({
  articles: many(newsArticles),
}));

// News Comments Relations
export const newsCommentsRelations = relations(newsComments, ({ one, many }) => ({
  article: one(newsArticles, {
    fields: [newsComments.articleId],
    references: [newsArticles.id],
  }),
  parent: one(newsComments, {
    fields: [newsComments.parentId],
    references: [newsComments.id],
  }),
  replies: many(newsComments),
}));

// News schemas
export const insertNewsArticleSchema = createInsertSchema(newsArticles).pick({
  title: true,
  slug: true,
  excerpt: true,
  content: true,
  authorId: true,
  categoryId: true,
  status: true,
  featured: true,
  imageUrl: true,
  metaTitle: true,
  metaDescription: true,
  tags: true,
  gallery: true,
  councilorIds: true,
  eventId: true,
  publishedAt: true,
});

export const insertNewsCategorySchema = createInsertSchema(newsCategories).pick({
  name: true,
  slug: true,
  description: true,
  color: true,
});

export const insertNewsCommentSchema = createInsertSchema(newsComments).pick({
  articleId: true,
  authorName: true,
  authorEmail: true,
  content: true,
  parentId: true,
});

// News type definitions
export type InsertNewsArticle = z.infer<typeof insertNewsArticleSchema>;
export type NewsArticle = typeof newsArticles.$inferSelect & {
  author?: Pick<User, "id" | "name">;
  category?: NewsCategory;
  comments?: NewsComment[];
};

export type InsertNewsCategory = z.infer<typeof insertNewsCategorySchema>;
export type NewsCategory = typeof newsCategories.$inferSelect & {
  articles?: NewsArticle[];
};

export type InsertNewsComment = z.infer<typeof insertNewsCommentSchema>;
export type NewsComment = typeof newsComments.$inferSelect & {
  article?: NewsArticle;
  parent?: NewsComment;
  replies?: NewsComment[];
};
export type InsertDocumentVote = z.infer<typeof insertDocumentVoteSchema>;
export type DocumentVote = typeof documentVotes.$inferSelect;

export const insertEventAttendanceSchema = createInsertSchema(eventAttendance).pick({
  eventId: true,
  userId: true,
  status: true,
  registeredBy: true,
  notes: true,
});
export type InsertEventAttendance = z.infer<typeof insertEventAttendanceSchema>;
export type EventAttendance = typeof eventAttendance.$inferSelect;

export const insertActivityTimelineSchema = createInsertSchema(activityTimeline).pick({
  activityId: true,
  eventType: true,
  description: true,
  createdBy: true,
  metadata: true,
});
export type InsertActivityTimeline = z.infer<typeof insertActivityTimelineSchema>;
export type ActivityTimeline = typeof activityTimeline.$inferSelect;

export const insertActivityVoteSchema = createInsertSchema(activityVotes).pick({
  activityId: true,
  eventId: true,
  userId: true,
  vote: true,
  comment: true,
});
export type InsertActivityVote = z.infer<typeof insertActivityVoteSchema>;
export type ActivityVote = typeof activityVotes.$inferSelect;

// Committees (Comissões)
export const committees = pgTable("committees", {
  id: serial("id").primaryKey(),
  name: varchar("name").notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  description: text("description").notNull(),
  type: varchar("type").notNull(), // "Extraordinária", "Temporária", "Permanente"
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Committee Member Roles enum
export const committeeRoles = [
  "Presidente",
  "Vice-Presidente", 
  "Relator",
  "1º Suplente",
  "2º Suplente",
  "3º Suplente",
  "Membro"
] as const;

export type CommitteeRole = typeof committeeRoles[number];

// Committee Members (Membros das Comissões) - many-to-many
export const committeeMembers = pgTable(
  "committee_members",
  {
    committeeId: integer("committee_id").notNull(),
    userId: varchar("user_id").notNull(),
    role: varchar("role").default("Membro").notNull(), // "Presidente", "Vice-Presidente", "Relator", "1º Suplente", "2º Suplente", "3º Suplente", "Membro"
    addedAt: timestamp("added_at").defaultNow(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.committeeId, table.userId] }),
  }),
);

// Relations for committees  
export const committeesRelations = relations(committees, ({ many }) => ({
  members: many(committeeMembers),
  events: many(eventCommittees),
}));

// Relations for committee members
export const committeeMembersRelations = relations(committeeMembers, ({ one }) => ({
  committee: one(committees, {
    fields: [committeeMembers.committeeId],
    references: [committees.id],
  }),
  user: one(users, {
    fields: [committeeMembers.userId],
    references: [users.id],
  }),
}));

// Event Committees (Eventos e Comissões) - many-to-many
export const eventCommittees = pgTable(
  "event_committees",
  {
    eventId: integer("event_id").notNull(),
    committeeId: integer("committee_id").notNull(),
    addedAt: timestamp("added_at").defaultNow(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.eventId, table.committeeId] }),
  }),
);

// Relations for event committees
export const eventCommitteesRelations = relations(eventCommittees, ({ one }) => ({
  event: one(events, {
    fields: [eventCommittees.eventId],
    references: [events.id],
  }),
  committee: one(committees, {
    fields: [eventCommittees.committeeId],
    references: [committees.id],
  }),
}));

// Add relation to user for committees
export const usersCommitteesRelation = relations(users, ({ many }) => ({
  committees: many(committeeMembers),
}));

// Insert schema for committees
export const insertCommitteeSchema = createInsertSchema(committees).pick({
  name: true,
  startDate: true,
  endDate: true,
  description: true,
  type: true,
});

export type InsertCommittee = z.infer<typeof insertCommitteeSchema>;
export type Committee = typeof committees.$inferSelect;

// Insert schema for committee members with role validation
export const insertCommitteeMemberSchema = createInsertSchema(committeeMembers).pick({
  committeeId: true,
  userId: true,
  role: true,
}).extend({
  role: z.enum(committeeRoles).default("Membro"),
});

export type InsertCommitteeMember = z.infer<typeof insertCommitteeMemberSchema>;
export type CommitteeMember = typeof committeeMembers.$inferSelect;

// Insert schema for event committees
export const insertEventCommitteeSchema = createInsertSchema(eventCommittees).pick({
  eventId: true,
  committeeId: true,
});

export type InsertEventCommittee = z.infer<typeof insertEventCommitteeSchema>;
export type EventCommittee = typeof eventCommittees.$inferSelect;

// Mesa Diretora (Board) - Tabela principal
export const boards = pgTable("boards", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  legislatureId: integer("legislature_id").references(() => legislatures.id).notNull(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Definir os cargos disponíveis para Mesa Diretora
export const boardRoles = [
  "Presidente",
  "1º Vice-Presidente",
  "2º Vice-Presidente",
  "1º Secretário(a)",
  "2º Secretário(a)"
] as const;

// Membros da Mesa Diretora - Tabela de relacionamento
export const boardMembers = pgTable("board_members", {
  id: serial("id").primaryKey(),
  boardId: integer("board_id").references(() => boards.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  role: varchar("role", { length: 50 }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Relações da Mesa Diretora
export const boardsRelations = relations(boards, ({ one, many }) => ({
  legislature: one(legislatures, {
    fields: [boards.legislatureId],
    references: [legislatures.id],
  }),
  members: many(boardMembers),
}));

export const boardMembersRelations = relations(boardMembers, ({ one }) => ({
  board: one(boards, {
    fields: [boardMembers.boardId],
    references: [boards.id],
  }),
  user: one(users, {
    fields: [boardMembers.userId],
    references: [users.id],
  }),
}));

// Esquemas de inserção para Mesa Diretora
export const insertBoardSchema = createInsertSchema(boards).pick({
  name: true,
  startDate: true,
  endDate: true,
  legislatureId: true,
  description: true,
});

export const insertBoardMemberSchema = createInsertSchema(boardMembers).pick({
  boardId: true,
  userId: true,
  role: true,
}).extend({
  role: z.enum(boardRoles),
});

// Tipos para Mesa Diretora
export type InsertBoard = z.infer<typeof insertBoardSchema>;
export type Board = typeof boards.$inferSelect & {
  legislature?: Legislature;
  members?: (BoardMember & { user?: User })[];
};

export type InsertBoardMember = z.infer<typeof insertBoardMemberSchema>;
export type BoardMember = typeof boardMembers.$inferSelect & {
  board?: Board;
  user?: User;
};

// Event Comments (Comentários dos Eventos) - Sistema de Chat
export const eventComments = pgTable("event_comments", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").references(() => events.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  content: text("content").notNull(),
  mentions: jsonb("mentions").default('[]'), // Array of mentioned items: {type: 'event'|'activity'|'document', id: number|string, title: string}
  isEdited: boolean("is_edited").default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Relations for event comments
export const eventCommentsRelations = relations(eventComments, ({ one }) => ({
  event: one(events, {
    fields: [eventComments.eventId],
    references: [events.id],
  }),
  user: one(users, {
    fields: [eventComments.userId],
    references: [users.id],
  }),
}));

// Insert schema for event comments
export const insertEventCommentSchema = createInsertSchema(eventComments).pick({
  eventId: true,
  userId: true,
  content: true,
  mentions: true,
});

export type InsertEventComment = z.infer<typeof insertEventCommentSchema>;
export type EventComment = typeof eventComments.$inferSelect & {
  user?: User;
};

// Event Timeline table - To track all user actions in event tabs
export const eventTimeline = pgTable("event_timeline", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").references(() => events.id, { onDelete: "cascade" }).notNull(),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  actionType: varchar("action_type").notNull(), // "activity_add", "activity_remove", "document_add", "document_remove", "attendance_update", "vote_cast", "comment_add", "comment_delete", "comment_edit"
  targetType: varchar("target_type").notNull(), // "activity", "document", "attendance", "vote", "comment"
  targetId: integer("target_id"), // ID of the target object
  description: text("description").notNull(),
  metadata: jsonb("metadata").default('{}'),
  createdAt: timestamp("created_at").defaultNow(),
});

// Relations for event timeline
export const eventTimelineRelations = relations(eventTimeline, ({ one }) => ({
  event: one(events, {
    fields: [eventTimeline.eventId],
    references: [events.id],
  }),
  user: one(users, {
    fields: [eventTimeline.userId],
    references: [users.id],
  }),
}));

// Insert schema for event timeline
export const insertEventTimelineSchema = createInsertSchema(eventTimeline).pick({
  eventId: true,
  userId: true,
  actionType: true,
  targetType: true,
  targetId: true,
  description: true,
  metadata: true,
});

export type InsertEventTimeline = z.infer<typeof insertEventTimelineSchema>;
export type EventTimeline = typeof eventTimeline.$inferSelect & {
  user?: User;
};

// Event Images (Galeria de Imagens dos Eventos)
export const eventImages = pgTable("event_images", {
  id: serial("id").primaryKey(),
  eventId: integer("event_id").references(() => events.id, { onDelete: "cascade" }).notNull(),
  imageData: text("image_data").notNull(), // Base64 encoded image data
  fileName: varchar("file_name").notNull(),
  fileSize: integer("file_size").notNull(),
  mimeType: varchar("mime_type").notNull(),
  caption: text("caption"),
  orderIndex: integer("order_index").default(0),
  uploadedBy: varchar("uploaded_by").references(() => users.id, { onDelete: "cascade" }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const eventImagesRelations = relations(eventImages, ({ one }) => ({
  event: one(events, {
    fields: [eventImages.eventId],
    references: [events.id],
  }),
  uploadedByUser: one(users, {
    fields: [eventImages.uploadedBy],
    references: [users.id],
  }),
}));

export const insertEventImageSchema = createInsertSchema(eventImages).pick({
  eventId: true,
  imageData: true,
  fileName: true,
  fileSize: true,
  mimeType: true,
  caption: true,
  orderIndex: true,
  uploadedBy: true,
});
export type InsertEventImage = z.infer<typeof insertEventImageSchema>;
export type EventImage = typeof eventImages.$inferSelect & {
  uploadedByUser?: User;
};

// Pop-ups shown on the public homepage, independent of the event image gallery.
export const sitePopups = pgTable("site_popups", {
  id: uuid("id").primaryKey(),
  title: varchar("title", { length: 180 }),
  redirectUrl: varchar("redirect_url", { length: 2048 }),
  displaySize: varchar("display_size", { length: 10 }).notNull().default("medium"),
  imageData: text("image_data").notNull(),
  mimeType: varchar("mime_type", { length: 30 }).notNull(),
  fileName: varchar("file_name", { length: 180 }).notNull(),
  fileSize: integer("file_size").notNull(),
  isActive: boolean("is_active").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  oneActive: uniqueIndex("site_popups_one_active").on(table.isActive).where(sql`${table.isActive} = true`),
  displaySize: check("site_popups_display_size_check", sql`${table.displaySize} IN ('small','medium','large')`),
  supportedMime: check("site_popups_mime_type_check", sql`${table.mimeType} IN ('image/jpeg','image/png','image/gif','image/webp')`),
  imageSize: check("site_popups_file_size_check", sql`${table.fileSize} > 0 AND ${table.fileSize} <= 5242880`),
}));

// Surveys table for SurveyJS integration
export const surveys = pgTable("surveys", {
  id: serial("id").primaryKey(),
  title: varchar("title").notNull(),
  description: text("description"),
  surveyJson: jsonb("survey_json").notNull(), // SurveyJS JSON structure
  isActive: boolean("is_active").default(true),
  createdBy: varchar("created_by").references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const surveysRelations = relations(surveys, ({ one, many }) => ({
  createdByUser: one(users, {
    fields: [surveys.createdBy],
    references: [users.id],
  }),
  responses: many(surveyResponses),
}));

// Survey responses table
export const surveyResponses = pgTable("survey_responses", {
  id: serial("id").primaryKey(),
  surveyId: integer("survey_id").references(() => surveys.id, { onDelete: "cascade" }),
  respostas: jsonb("respostas").notNull(), // Survey answers in JSON format
  ipAddress: varchar("ip_address"),
  userAgent: text("user_agent"),
  dataSubmissao: timestamp("data_submissao").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const surveyResponsesRelations = relations(surveyResponses, ({ one }) => ({
  survey: one(surveys, {
    fields: [surveyResponses.surveyId],
    references: [surveys.id],
  }),
}));

// Service Ratings table - Avaliação de páginas públicas
export const serviceRatings = pgTable("service_ratings", {
  id: serial("id").primaryKey(),
  pageUrl: varchar("page_url").notNull(),
  pageName: varchar("page_name").notNull(),
  rating: integer("rating").notNull(), // 1-5
  comment: text("comment"),
  ipAddress: varchar("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertServiceRatingSchema = createInsertSchema(serviceRatings).omit({ id: true, createdAt: true });
export type InsertServiceRating = z.infer<typeof insertServiceRatingSchema>;
export type ServiceRating = typeof serviceRatings.$inferSelect;

export const insertSurveySchema = createInsertSchema(surveys).pick({
  title: true,
  description: true,
  surveyJson: true,
  isActive: true,
  createdBy: true,
});

export const insertSurveyResponseSchema = createInsertSchema(surveyResponses).pick({
  surveyId: true,
  respostas: true,
  ipAddress: true,
  userAgent: true,
  dataSubmissao: true,
});

export type InsertSurvey = z.infer<typeof insertSurveySchema>;
export type Survey = typeof surveys.$inferSelect;
export type InsertSurveyResponse = z.infer<typeof insertSurveyResponseSchema>;
export type SurveyResponse = typeof surveyResponses.$inferSelect;
