CREATE TABLE "ouvidoria_manifestation_types" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "domain" varchar(20) NOT NULL,
  "code" varchar(60) NOT NULL,
  "label" varchar(120) NOT NULL,
  "allows_anonymous" boolean NOT NULL DEFAULT false,
  "requires_identity" boolean NOT NULL DEFAULT true,
  "active" boolean NOT NULL DEFAULT true,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_by" varchar,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "ouvidoria_types_domain_check" CHECK ("domain" IN ('OUVIDORIA', 'ESIC'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_types_domain_code_uidx" ON "ouvidoria_manifestation_types" ("domain", "code");
--> statement-breakpoint
CREATE INDEX "ouvidoria_types_active_order_idx" ON "ouvidoria_manifestation_types" ("active", "sort_order");

--> statement-breakpoint
CREATE TABLE "ouvidoria_administrative_units" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "code" varchar(60) NOT NULL,
  "name" varchar(160) NOT NULL,
  "description" text,
  "active" boolean NOT NULL DEFAULT true,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_by" varchar,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_units_code_uidx" ON "ouvidoria_administrative_units" ("code");
--> statement-breakpoint
CREATE INDEX "ouvidoria_units_active_order_idx" ON "ouvidoria_administrative_units" ("active", "sort_order");

--> statement-breakpoint
CREATE TABLE "ouvidoria_subjects" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "code" varchar(60) NOT NULL,
  "name" varchar(160) NOT NULL,
  "description" text,
  "active" boolean NOT NULL DEFAULT true,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_by" varchar,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_subjects_code_uidx" ON "ouvidoria_subjects" ("code");
--> statement-breakpoint
CREATE INDEX "ouvidoria_subjects_active_order_idx" ON "ouvidoria_subjects" ("active", "sort_order");

--> statement-breakpoint
CREATE TABLE "ouvidoria_categories" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "code" varchar(60) NOT NULL,
  "name" varchar(160) NOT NULL,
  "description" text,
  "active" boolean NOT NULL DEFAULT true,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_by" varchar,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_categories_code_uidx" ON "ouvidoria_categories" ("code");
--> statement-breakpoint
CREATE INDEX "ouvidoria_categories_active_order_idx" ON "ouvidoria_categories" ("active", "sort_order");

--> statement-breakpoint
CREATE TABLE "ouvidoria_subject_categories" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "subject_id" uuid NOT NULL REFERENCES "ouvidoria_subjects"("id") ON DELETE RESTRICT,
  "category_id" uuid NOT NULL REFERENCES "ouvidoria_categories"("id") ON DELETE RESTRICT,
  "active" boolean NOT NULL DEFAULT true,
  "created_by" varchar,
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_subject_categories_pair_uidx" ON "ouvidoria_subject_categories" ("subject_id", "category_id");
--> statement-breakpoint
CREATE INDEX "ouvidoria_subject_categories_category_idx" ON "ouvidoria_subject_categories" ("category_id");

--> statement-breakpoint
CREATE TABLE "ouvidoria_unit_subjects" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "unit_id" uuid NOT NULL REFERENCES "ouvidoria_administrative_units"("id") ON DELETE RESTRICT,
  "subject_id" uuid NOT NULL REFERENCES "ouvidoria_subjects"("id") ON DELETE RESTRICT,
  "active" boolean NOT NULL DEFAULT true,
  "created_by" varchar,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_unit_subjects_pair_uidx" ON "ouvidoria_unit_subjects" ("unit_id", "subject_id");
--> statement-breakpoint
CREATE INDEX "ouvidoria_unit_subjects_subject_idx" ON "ouvidoria_unit_subjects" ("subject_id");

--> statement-breakpoint
CREATE TABLE "ouvidoria_unit_users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "unit_id" uuid NOT NULL REFERENCES "ouvidoria_administrative_units"("id") ON DELETE RESTRICT,
  "user_id" varchar NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "active" boolean NOT NULL DEFAULT true,
  "assigned_by" varchar,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_unit_users_pair_uidx" ON "ouvidoria_unit_users" ("unit_id", "user_id");
--> statement-breakpoint
CREATE INDEX "ouvidoria_unit_users_user_active_idx" ON "ouvidoria_unit_users" ("user_id", "active");

--> statement-breakpoint
CREATE TABLE "ouvidoria_module_roles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" varchar NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "role_name" varchar(40) NOT NULL,
  "unit_id" uuid REFERENCES "ouvidoria_administrative_units"("id") ON DELETE RESTRICT,
  "scope_key" varchar(80) NOT NULL DEFAULT '*',
  "active" boolean NOT NULL DEFAULT true,
  "granted_by" varchar,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "revoked_at" timestamp,
  CONSTRAINT "ouvidoria_module_roles_role_name_check" CHECK ("role_name" IN (
    'OUVIDORIA_ADMIN', 'OUVIDORIA_GESTOR', 'OUVIDORIA_ATENDENTE',
    'SIC_GESTOR', 'SIC_ATENDENTE', 'UNIT_RESPONSIBLE', 'AUDITOR'
  ))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_module_roles_scope_uidx"
  ON "ouvidoria_module_roles" ("user_id", "role_name", "scope_key") WHERE "active" = true;
--> statement-breakpoint
CREATE INDEX "ouvidoria_module_roles_user_active_idx" ON "ouvidoria_module_roles" ("user_id", "active");
--> statement-breakpoint
CREATE INDEX "ouvidoria_module_roles_unit_idx" ON "ouvidoria_module_roles" ("unit_id");

--> statement-breakpoint
CREATE TABLE "ouvidoria_protocol_configurations" (
  "domain" varchar(20) PRIMARY KEY,
  "prefix" varchar(8) NOT NULL,
  "random_code_length" integer NOT NULL DEFAULT 6,
  "alphabet" varchar(40) NOT NULL DEFAULT '23456789ABCDEFGHJKLMNPQRSTUVWXYZ',
  "updated_by" varchar,
  "updated_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "ouvidoria_protocol_domain_check" CHECK ("domain" IN ('OUVIDORIA', 'ESIC')),
  CONSTRAINT "ouvidoria_protocol_code_length_check" CHECK ("random_code_length" BETWEEN 6 AND 12)
);

--> statement-breakpoint
CREATE TABLE "ouvidoria_deadline_rules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "domain" varchar(20) NOT NULL,
  "manifestation_type_id" uuid REFERENCES "ouvidoria_manifestation_types"("id") ON DELETE RESTRICT,
  "scope_key" varchar(80) NOT NULL DEFAULT '*',
  "version" integer NOT NULL,
  "initial_days" integer NOT NULL,
  "extension_days" integer NOT NULL DEFAULT 0,
  "extension_requires_reason" boolean NOT NULL DEFAULT true,
  "effective_from" timestamp NOT NULL,
  "justification" text NOT NULL,
  "created_by" varchar,
  "created_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "ouvidoria_deadline_rules_domain_check" CHECK ("domain" IN ('OUVIDORIA', 'ESIC')),
  CONSTRAINT "ouvidoria_deadline_rules_version_check" CHECK ("version" > 0),
  CONSTRAINT "ouvidoria_deadline_rules_initial_days_check" CHECK ("initial_days" > 0),
  CONSTRAINT "ouvidoria_deadline_rules_extension_days_check" CHECK ("extension_days" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_deadline_rules_version_uidx"
  ON "ouvidoria_deadline_rules" ("domain", "scope_key", "version");
--> statement-breakpoint
CREATE INDEX "ouvidoria_deadline_rules_effective_idx" ON "ouvidoria_deadline_rules" ("domain", "effective_from");

--> statement-breakpoint
CREATE TABLE "ouvidoria_workflow_states" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "domain" varchar(20) NOT NULL,
  "code" varchar(60) NOT NULL,
  "label" varchar(120) NOT NULL,
  "initial" boolean NOT NULL DEFAULT false,
  "terminal" boolean NOT NULL DEFAULT false,
  "sort_order" integer NOT NULL DEFAULT 0,
  CONSTRAINT "ouvidoria_workflow_states_domain_check" CHECK ("domain" IN ('OUVIDORIA', 'ESIC'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_workflow_states_domain_code_uidx" ON "ouvidoria_workflow_states" ("domain", "code");
--> statement-breakpoint
CREATE INDEX "ouvidoria_workflow_states_domain_order_idx" ON "ouvidoria_workflow_states" ("domain", "sort_order");

--> statement-breakpoint
CREATE TABLE "ouvidoria_workflow_transitions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "domain" varchar(20) NOT NULL,
  "from_state" varchar(60) NOT NULL,
  "to_state" varchar(60) NOT NULL,
  "action" varchar(100) NOT NULL,
  "admin_only" boolean NOT NULL DEFAULT false,
  CONSTRAINT "ouvidoria_workflow_transitions_domain_check" CHECK ("domain" IN ('OUVIDORIA', 'ESIC'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_workflow_transitions_unique_idx" ON "ouvidoria_workflow_transitions" ("domain", "from_state", "to_state");
--> statement-breakpoint
CREATE INDEX "ouvidoria_workflow_transitions_lookup_idx" ON "ouvidoria_workflow_transitions" ("domain", "from_state");

--> statement-breakpoint
CREATE TABLE "ouvidoria_audit_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "actor_id" varchar,
  "action" varchar(80) NOT NULL,
  "entity_type" varchar(80) NOT NULL,
  "entity_id" varchar(100),
  "request_id" varchar(120),
  "ip_address" varchar(64),
  "user_agent" varchar(300),
  "before_state" jsonb,
  "after_state" jsonb,
  "metadata" jsonb,
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "ouvidoria_audit_created_idx" ON "ouvidoria_audit_events" ("created_at");
--> statement-breakpoint
CREATE INDEX "ouvidoria_audit_entity_idx" ON "ouvidoria_audit_events" ("entity_type", "entity_id");
--> statement-breakpoint
CREATE INDEX "ouvidoria_audit_actor_idx" ON "ouvidoria_audit_events" ("actor_id", "created_at");

--> statement-breakpoint
CREATE FUNCTION ouvidoria_reject_audit_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ouvidoria_audit_events is append-only';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER ouvidoria_audit_events_immutable
  BEFORE UPDATE OR DELETE ON "ouvidoria_audit_events"
  FOR EACH ROW EXECUTE FUNCTION ouvidoria_reject_audit_mutation();

--> statement-breakpoint
INSERT INTO "ouvidoria_manifestation_types"
  ("domain", "code", "label", "allows_anonymous", "requires_identity", "sort_order")
VALUES
  ('OUVIDORIA', 'DENUNCIA', 'Denúncia', true, false, 1),
  ('OUVIDORIA', 'RECLAMACAO', 'Reclamação', false, true, 2),
  ('OUVIDORIA', 'SOLICITACAO', 'Solicitação', false, true, 3),
  ('OUVIDORIA', 'SUGESTAO', 'Sugestão', false, true, 4),
  ('OUVIDORIA', 'ELOGIO', 'Elogio', false, true, 5),
  ('OUVIDORIA', 'SIMPLIFICACAO', 'Simplificação', false, true, 6),
  ('ESIC', 'ACESSO_INFORMACAO', 'Acesso à Informação', false, true, 1);

--> statement-breakpoint
INSERT INTO "ouvidoria_protocol_configurations" ("domain", "prefix")
VALUES ('OUVIDORIA', 'OUV'), ('ESIC', 'SIC');

--> statement-breakpoint
INSERT INTO "ouvidoria_workflow_states" ("domain", "code", "label", "initial", "terminal", "sort_order") VALUES
  ('OUVIDORIA', 'RECEBIDA', 'Recebida', true, false, 1),
  ('OUVIDORIA', 'EM_TRIAGEM', 'Em triagem', false, false, 2),
  ('OUVIDORIA', 'EM_TRAMITACAO', 'Em tramitação', false, false, 3),
  ('OUVIDORIA', 'AGUARDANDO_UNIDADE', 'Aguardando unidade', false, false, 4),
  ('OUVIDORIA', 'AGUARDANDO_COMPLEMENTACAO', 'Aguardando complementação', false, false, 5),
  ('OUVIDORIA', 'RESPOSTA_EM_ELABORACAO', 'Resposta em elaboração', false, false, 6),
  ('OUVIDORIA', 'RESPONDIDA', 'Respondida', false, false, 7),
  ('OUVIDORIA', 'CONCLUIDA', 'Concluída', false, true, 8),
  ('OUVIDORIA', 'ARQUIVADA', 'Arquivada', false, true, 9),
  ('ESIC', 'RECEBIDO', 'Recebido', true, false, 1),
  ('ESIC', 'EM_ANALISE', 'Em análise', false, false, 2),
  ('ESIC', 'ENCAMINHADO', 'Encaminhado', false, false, 3),
  ('ESIC', 'AGUARDANDO_COMPLEMENTACAO', 'Aguardando complementação', false, false, 4),
  ('ESIC', 'RESPONDIDO', 'Respondido', false, false, 5),
  ('ESIC', 'ACESSO_CONCEDIDO', 'Acesso concedido', false, true, 6),
  ('ESIC', 'ACESSO_PARCIAL', 'Acesso parcial', false, true, 7),
  ('ESIC', 'ACESSO_NEGADO', 'Acesso negado', false, true, 8),
  ('ESIC', 'RECURSO', 'Recurso', false, false, 9),
  ('ESIC', 'FINALIZADO', 'Finalizado', false, true, 10);

--> statement-breakpoint
INSERT INTO "ouvidoria_workflow_transitions" ("domain", "from_state", "to_state", "action", "admin_only") VALUES
  ('OUVIDORIA', 'RECEBIDA', 'EM_TRIAGEM', 'Iniciar triagem', false),
  ('OUVIDORIA', 'EM_TRIAGEM', 'EM_TRAMITACAO', 'Encaminhar', false),
  ('OUVIDORIA', 'EM_TRIAGEM', 'AGUARDANDO_COMPLEMENTACAO', 'Solicitar complementação', false),
  ('OUVIDORIA', 'EM_TRIAGEM', 'RESPOSTA_EM_ELABORACAO', 'Preparar resposta', false),
  ('OUVIDORIA', 'EM_TRAMITACAO', 'AGUARDANDO_UNIDADE', 'Aguardar unidade', false),
  ('OUVIDORIA', 'EM_TRAMITACAO', 'AGUARDANDO_COMPLEMENTACAO', 'Solicitar complementação', false),
  ('OUVIDORIA', 'EM_TRAMITACAO', 'RESPOSTA_EM_ELABORACAO', 'Preparar resposta', false),
  ('OUVIDORIA', 'AGUARDANDO_UNIDADE', 'EM_TRAMITACAO', 'Retomar tramitação', false),
  ('OUVIDORIA', 'AGUARDANDO_UNIDADE', 'RESPOSTA_EM_ELABORACAO', 'Preparar resposta', false),
  ('OUVIDORIA', 'AGUARDANDO_COMPLEMENTACAO', 'EM_TRIAGEM', 'Retomar triagem', false),
  ('OUVIDORIA', 'RESPOSTA_EM_ELABORACAO', 'RESPONDIDA', 'Registrar resposta', false),
  ('OUVIDORIA', 'RESPONDIDA', 'CONCLUIDA', 'Concluir', false),
  ('OUVIDORIA', 'CONCLUIDA', 'EM_TRIAGEM', 'Reabrir', true),
  ('ESIC', 'RECEBIDO', 'EM_ANALISE', 'Iniciar análise', false),
  ('ESIC', 'EM_ANALISE', 'ENCAMINHADO', 'Encaminhar', false),
  ('ESIC', 'EM_ANALISE', 'AGUARDANDO_COMPLEMENTACAO', 'Solicitar complementação', false),
  ('ESIC', 'EM_ANALISE', 'RESPONDIDO', 'Registrar resposta', false),
  ('ESIC', 'ENCAMINHADO', 'EM_ANALISE', 'Retomar análise', false),
  ('ESIC', 'ENCAMINHADO', 'RESPONDIDO', 'Registrar resposta', false),
  ('ESIC', 'AGUARDANDO_COMPLEMENTACAO', 'EM_ANALISE', 'Retomar análise', false),
  ('ESIC', 'RESPONDIDO', 'ACESSO_CONCEDIDO', 'Conceder acesso', false),
  ('ESIC', 'RESPONDIDO', 'ACESSO_PARCIAL', 'Conceder acesso parcial', false),
  ('ESIC', 'RESPONDIDO', 'ACESSO_NEGADO', 'Negar acesso', false),
  ('ESIC', 'ACESSO_CONCEDIDO', 'RECURSO', 'Receber recurso', false),
  ('ESIC', 'ACESSO_PARCIAL', 'RECURSO', 'Receber recurso', false),
  ('ESIC', 'ACESSO_NEGADO', 'RECURSO', 'Receber recurso', false),
  ('ESIC', 'ACESSO_CONCEDIDO', 'FINALIZADO', 'Finalizar', false),
  ('ESIC', 'ACESSO_PARCIAL', 'FINALIZADO', 'Finalizar', false),
  ('ESIC', 'ACESSO_NEGADO', 'FINALIZADO', 'Finalizar', false),
  ('ESIC', 'RECURSO', 'EM_ANALISE', 'Analisar recurso', false),
  ('ESIC', 'RECURSO', 'FINALIZADO', 'Finalizar recurso', false);