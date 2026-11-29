-- REVIEW ONLY / NOT APPLIED. Independent snapshot, not the application's migration sequence.
-- Requires explicit authorization, legacy-journal reconciliation and disposable-target validation.
-- Read ../history-guards.review.sql and docs/emendas-impositivas/54-sprint-b2a-revisao-migrations.md.
CREATE TABLE "emendas_allocations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"amendment_organization_id" uuid NOT NULL,
	"amendment_id" uuid NOT NULL,
	"beneficiary_organization_id" uuid NOT NULL,
	"beneficiary_id" uuid NOT NULL,
	"description" text NOT NULL,
	"amount_minor_units" bigint NOT NULL,
	"currency" varchar(3) NOT NULL,
	"fraction_digits" integer NOT NULL,
	CONSTRAINT "em_allocation_scope_uq" UNIQUE("municipality_id","organization_id","amendment_organization_id","amendment_id","id","currency","fraction_digits"),
	CONSTRAINT "em_allocation_money_ck" CHECK ("emendas_allocations"."amount_minor_units" between -9007199254740991 and 9007199254740991 and "emendas_allocations"."fraction_digits" between 0 and 9 and "emendas_allocations"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "em_allocation_description_ck" CHECK (length(trim("emendas_allocations"."description")) between 1 and 500)
);
--> statement-breakpoint
CREATE TABLE "emendas_amendment_authors" (
	"municipality_id" uuid NOT NULL,
	"amendment_organization_id" uuid NOT NULL,
	"amendment_id" uuid NOT NULL,
	"author_organization_id" uuid NOT NULL,
	"author_id" varchar(256) NOT NULL,
	CONSTRAINT "em_authorship_pk" PRIMARY KEY("amendment_id","author_id")
);
--> statement-breakpoint
CREATE TABLE "emendas_amendment_revisions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"amendment_id" uuid NOT NULL,
	"version" bigint NOT NULL,
	"snapshot" jsonb NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"actor_id" varchar(256) NOT NULL,
	"correlation_id" uuid NOT NULL,
	CONSTRAINT "em_revision_version_uq" UNIQUE("amendment_id","version"),
	CONSTRAINT "em_revision_version_ck" CHECK ("emendas_amendment_revisions"."version" between 1 and 9007199254740991),
	CONSTRAINT "em_revision_snapshot_ck" CHECK (jsonb_typeof("emendas_amendment_revisions"."snapshot") = 'object')
);
--> statement-breakpoint
CREATE TABLE "emendas_amendments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"exercise_year" integer NOT NULL,
	"number" varchar(100) NOT NULL,
	"status" text NOT NULL,
	"version" bigint NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "em_amendment_scope_uq" UNIQUE("municipality_id","organization_id","id"),
	CONSTRAINT "em_amendment_number_uq" UNIQUE("municipality_id","organization_id","exercise_year","number"),
	CONSTRAINT "em_amendment_number_ck" CHECK (length(trim("emendas_amendments"."number")) > 0),
	CONSTRAINT "em_amendment_year_ck" CHECK ("emendas_amendments"."exercise_year" between 1 and 9999),
	CONSTRAINT "em_amendment_version_ck" CHECK ("emendas_amendments"."version" between 1 and 9007199254740991),
	CONSTRAINT "em_amendment_state_ck" CHECK ("emendas_amendments"."status" in ('elaboration','proposition','approval','forwarding','technical_analysis','technical_impediment','reallocation','execution','completion'))
);
--> statement-breakpoint
CREATE TABLE "emendas_audit_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"actor_id" varchar(256) NOT NULL,
	"action" text NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"correlation_id" uuid NOT NULL,
	"version" bigint NOT NULL,
	CONSTRAINT "em_audit_version_ck" CHECK ("emendas_audit_events"."version" between 1 and 9007199254740991),
	CONSTRAINT "em_audit_fields_ck" CHECK (length(trim("emendas_audit_events"."action")) between 1 and 500 and length(trim("emendas_audit_events"."resource_type")) between 1 and 500)
);
--> statement-breakpoint
CREATE TABLE "emendas_authors" (
	"id" varchar(256) PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"display_name" text NOT NULL,
	CONSTRAINT "em_author_scope_uq" UNIQUE("municipality_id","organization_id","id"),
	CONSTRAINT "em_author_name_ck" CHECK (length(trim("emendas_authors"."display_name")) between 1 and 500),
	CONSTRAINT "em_author_id_ck" CHECK (length(trim("emendas_authors"."id")) > 0)
);
--> statement-breakpoint
CREATE TABLE "emendas_beneficiaries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"display_name" text NOT NULL,
	"external_reference" varchar(128),
	CONSTRAINT "em_beneficiary_scope_uq" UNIQUE("municipality_id","organization_id","id"),
	CONSTRAINT "em_beneficiary_kind_ck" CHECK ("emendas_beneficiaries"."kind" in ('individual','legal_entity','other')),
	CONSTRAINT "em_beneficiary_name_ck" CHECK (length(trim("emendas_beneficiaries"."display_name")) between 1 and 500)
);
--> statement-breakpoint
CREATE TABLE "emendas_document_references" (
	"id" uuid PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"document_organization_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"amendment_organization_id" uuid NOT NULL,
	"amendment_id" uuid NOT NULL,
	CONSTRAINT "em_document_reference_uq" UNIQUE("document_id","amendment_id")
);
--> statement-breakpoint
CREATE TABLE "emendas_documents" (
	"id" uuid PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"file_name" text NOT NULL,
	"media_type" varchar(128) NOT NULL,
	"size_bytes" bigint NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"classification" text NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "em_document_scope_uq" UNIQUE("municipality_id","organization_id","id"),
	CONSTRAINT "em_document_size_ck" CHECK ("emendas_documents"."size_bytes" between 0 and 9007199254740991),
	CONSTRAINT "em_document_hash_ck" CHECK ("emendas_documents"."sha256" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "em_document_fields_ck" CHECK (length(trim("emendas_documents"."file_name")) between 1 and 500 and length(trim("emendas_documents"."media_type")) > 0 and length(trim("emendas_documents"."classification")) between 1 and 500)
);
--> statement-breakpoint
CREATE TABLE "emendas_domain_events" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"version" bigint NOT NULL,
	"municipality_id" uuid NOT NULL,
	"source_organization_id" uuid NOT NULL,
	"destination_organization_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"correlation_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	"classification" text NOT NULL,
	CONSTRAINT "em_event_version_ck" CHECK ("emendas_domain_events"."version" between 1 and 9007199254740991),
	CONSTRAINT "em_event_payload_ck" CHECK (jsonb_typeof("emendas_domain_events"."payload") = 'object'),
	CONSTRAINT "em_event_fields_ck" CHECK (length(trim("emendas_domain_events"."type")) between 1 and 500 and length(trim("emendas_domain_events"."classification")) between 1 and 500)
);
--> statement-breakpoint
CREATE TABLE "emendas_executions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"amendment_organization_id" uuid NOT NULL,
	"amendment_id" uuid NOT NULL,
	"allocation_organization_id" uuid NOT NULL,
	"allocation_id" uuid NOT NULL,
	"stage" text NOT NULL,
	"amount_minor_units" bigint NOT NULL,
	"currency" varchar(3) NOT NULL,
	"fraction_digits" integer NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"external_reference" varchar(128),
	CONSTRAINT "em_execution_money_ck" CHECK ("emendas_executions"."amount_minor_units" between -9007199254740991 and 9007199254740991 and "emendas_executions"."fraction_digits" between 0 and 9 and "emendas_executions"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "em_execution_stage_ck" CHECK (length(trim("emendas_executions"."stage")) between 1 and 500)
);
--> statement-breakpoint
CREATE TABLE "emendas_exercises" (
	"id" uuid PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"year" integer NOT NULL,
	"label" varchar(100),
	CONSTRAINT "em_exercise_year_uq" UNIQUE("municipality_id","year"),
	CONSTRAINT "em_exercise_year_ck" CHECK ("emendas_exercises"."year" between 1 and 9999)
);
--> statement-breakpoint
CREATE TABLE "emendas_impediments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"amendment_organization_id" uuid NOT NULL,
	"amendment_id" uuid NOT NULL,
	"reason_code" text NOT NULL,
	"description" text NOT NULL,
	"status" text NOT NULL,
	"reported_at" timestamp with time zone NOT NULL,
	CONSTRAINT "em_impediment_scope_uq" UNIQUE("municipality_id","organization_id","id"),
	CONSTRAINT "em_impediment_fields_ck" CHECK (length(trim("emendas_impediments"."reason_code")) between 1 and 500 and length(trim("emendas_impediments"."description")) between 1 and 500 and length(trim("emendas_impediments"."status")) between 1 and 500)
);
--> statement-breakpoint
CREATE TABLE "emendas_memberships" (
	"id" uuid PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" varchar(256) NOT NULL,
	"status" text NOT NULL,
	"valid_from" timestamp with time zone NOT NULL,
	"valid_until" timestamp with time zone,
	CONSTRAINT "em_membership_period_uq" UNIQUE("organization_id","user_id","valid_from"),
	CONSTRAINT "em_membership_state_ck" CHECK ("emendas_memberships"."status" in ('active','suspended','revoked')),
	CONSTRAINT "em_membership_dates_ck" CHECK ("emendas_memberships"."valid_until" is null or "emendas_memberships"."valid_until" >= "emendas_memberships"."valid_from")
);
--> statement-breakpoint
CREATE TABLE "emendas_municipalities" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"state_code" varchar(2) NOT NULL,
	"external_code" varchar(64),
	CONSTRAINT "em_mun_external_uq" UNIQUE("external_code"),
	CONSTRAINT "em_mun_name_ck" CHECK (length(trim("emendas_municipalities"."name")) between 1 and 500),
	CONSTRAINT "em_mun_state_ck" CHECK ("emendas_municipalities"."state_code" ~ '^[A-Z]{2}$')
);
--> statement-breakpoint
CREATE TABLE "emendas_organizations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"external_code" varchar(128),
	CONSTRAINT "em_org_scope_uq" UNIQUE("municipality_id","id"),
	CONSTRAINT "em_org_external_uq" UNIQUE("municipality_id","external_code"),
	CONSTRAINT "em_org_kind_ck" CHECK ("emendas_organizations"."kind" in ('chamber','executive','other')),
	CONSTRAINT "em_org_name_ck" CHECK (length(trim("emendas_organizations"."name")) between 1 and 500)
);
--> statement-breakpoint
CREATE TABLE "emendas_reassignments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"municipality_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"amendment_organization_id" uuid NOT NULL,
	"amendment_id" uuid NOT NULL,
	"source_allocation_organization_id" uuid NOT NULL,
	"source_allocation_id" uuid NOT NULL,
	"target_allocation_organization_id" uuid NOT NULL,
	"target_allocation_id" uuid NOT NULL,
	"amount_minor_units" bigint NOT NULL,
	"currency" varchar(3) NOT NULL,
	"fraction_digits" integer NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "em_reassignment_distinct_ck" CHECK ("emendas_reassignments"."source_allocation_id" <> "emendas_reassignments"."target_allocation_id"),
	CONSTRAINT "em_reassignment_money_ck" CHECK ("emendas_reassignments"."amount_minor_units" between -9007199254740991 and 9007199254740991 and "emendas_reassignments"."fraction_digits" between 0 and 9 and "emendas_reassignments"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "em_reassignment_status_ck" CHECK (length(trim("emendas_reassignments"."status")) between 1 and 500)
);
--> statement-breakpoint
ALTER TABLE "emendas_allocations" ADD CONSTRAINT "em_allocation_org_fk" FOREIGN KEY ("municipality_id","organization_id") REFERENCES "public"."emendas_organizations"("municipality_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_allocations" ADD CONSTRAINT "em_allocation_amendment_fk" FOREIGN KEY ("municipality_id","amendment_organization_id","amendment_id") REFERENCES "public"."emendas_amendments"("municipality_id","organization_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_allocations" ADD CONSTRAINT "em_allocation_beneficiary_fk" FOREIGN KEY ("municipality_id","beneficiary_organization_id","beneficiary_id") REFERENCES "public"."emendas_beneficiaries"("municipality_id","organization_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_amendment_authors" ADD CONSTRAINT "em_authorship_amendment_fk" FOREIGN KEY ("municipality_id","amendment_organization_id","amendment_id") REFERENCES "public"."emendas_amendments"("municipality_id","organization_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_amendment_authors" ADD CONSTRAINT "em_authorship_author_fk" FOREIGN KEY ("municipality_id","author_organization_id","author_id") REFERENCES "public"."emendas_authors"("municipality_id","organization_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_amendment_revisions" ADD CONSTRAINT "emendas_amendment_revisions_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_amendment_revisions" ADD CONSTRAINT "em_revision_amendment_fk" FOREIGN KEY ("municipality_id","organization_id","amendment_id") REFERENCES "public"."emendas_amendments"("municipality_id","organization_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_amendments" ADD CONSTRAINT "em_amendment_org_fk" FOREIGN KEY ("municipality_id","organization_id") REFERENCES "public"."emendas_organizations"("municipality_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_amendments" ADD CONSTRAINT "em_amendment_year_fk" FOREIGN KEY ("municipality_id","exercise_year") REFERENCES "public"."emendas_exercises"("municipality_id","year") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_audit_events" ADD CONSTRAINT "emendas_audit_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_audit_events" ADD CONSTRAINT "em_audit_org_fk" FOREIGN KEY ("municipality_id","organization_id") REFERENCES "public"."emendas_organizations"("municipality_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_authors" ADD CONSTRAINT "em_author_org_fk" FOREIGN KEY ("municipality_id","organization_id") REFERENCES "public"."emendas_organizations"("municipality_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_beneficiaries" ADD CONSTRAINT "em_beneficiary_org_fk" FOREIGN KEY ("municipality_id","organization_id") REFERENCES "public"."emendas_organizations"("municipality_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_document_references" ADD CONSTRAINT "em_docref_document_fk" FOREIGN KEY ("municipality_id","document_organization_id","document_id") REFERENCES "public"."emendas_documents"("municipality_id","organization_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_document_references" ADD CONSTRAINT "em_docref_amendment_fk" FOREIGN KEY ("municipality_id","amendment_organization_id","amendment_id") REFERENCES "public"."emendas_amendments"("municipality_id","organization_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_documents" ADD CONSTRAINT "em_document_org_fk" FOREIGN KEY ("municipality_id","organization_id") REFERENCES "public"."emendas_organizations"("municipality_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_domain_events" ADD CONSTRAINT "em_event_source_fk" FOREIGN KEY ("municipality_id","source_organization_id") REFERENCES "public"."emendas_organizations"("municipality_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_domain_events" ADD CONSTRAINT "em_event_destination_fk" FOREIGN KEY ("municipality_id","destination_organization_id") REFERENCES "public"."emendas_organizations"("municipality_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_executions" ADD CONSTRAINT "em_execution_org_fk" FOREIGN KEY ("municipality_id","organization_id") REFERENCES "public"."emendas_organizations"("municipality_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_executions" ADD CONSTRAINT "em_execution_allocation_fk" FOREIGN KEY ("municipality_id","allocation_organization_id","amendment_organization_id","amendment_id","allocation_id","currency","fraction_digits") REFERENCES "public"."emendas_allocations"("municipality_id","organization_id","amendment_organization_id","amendment_id","id","currency","fraction_digits") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_exercises" ADD CONSTRAINT "emendas_exercises_municipality_id_emendas_municipalities_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."emendas_municipalities"("id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_impediments" ADD CONSTRAINT "em_impediment_org_fk" FOREIGN KEY ("municipality_id","organization_id") REFERENCES "public"."emendas_organizations"("municipality_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_impediments" ADD CONSTRAINT "em_impediment_amendment_fk" FOREIGN KEY ("municipality_id","amendment_organization_id","amendment_id") REFERENCES "public"."emendas_amendments"("municipality_id","organization_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_memberships" ADD CONSTRAINT "emendas_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_memberships" ADD CONSTRAINT "em_membership_org_fk" FOREIGN KEY ("municipality_id","organization_id") REFERENCES "public"."emendas_organizations"("municipality_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_organizations" ADD CONSTRAINT "emendas_organizations_municipality_id_emendas_municipalities_id_fk" FOREIGN KEY ("municipality_id") REFERENCES "public"."emendas_municipalities"("id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_reassignments" ADD CONSTRAINT "em_reassignment_org_fk" FOREIGN KEY ("municipality_id","organization_id") REFERENCES "public"."emendas_organizations"("municipality_id","id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_reassignments" ADD CONSTRAINT "em_reassignment_source_fk" FOREIGN KEY ("municipality_id","source_allocation_organization_id","amendment_organization_id","amendment_id","source_allocation_id","currency","fraction_digits") REFERENCES "public"."emendas_allocations"("municipality_id","organization_id","amendment_organization_id","amendment_id","id","currency","fraction_digits") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "emendas_reassignments" ADD CONSTRAINT "em_reassignment_target_fk" FOREIGN KEY ("municipality_id","target_allocation_organization_id","amendment_organization_id","amendment_id","target_allocation_id","currency","fraction_digits") REFERENCES "public"."emendas_allocations"("municipality_id","organization_id","amendment_organization_id","amendment_id","id","currency","fraction_digits") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
CREATE INDEX "em_allocation_amendment_ix" ON "emendas_allocations" USING btree ("municipality_id","amendment_organization_id","amendment_id");--> statement-breakpoint
CREATE INDEX "em_allocation_beneficiary_ix" ON "emendas_allocations" USING btree ("municipality_id","beneficiary_organization_id","beneficiary_id");--> statement-breakpoint
CREATE INDEX "em_authorship_author_ix" ON "emendas_amendment_authors" USING btree ("municipality_id","author_organization_id","author_id");--> statement-breakpoint
CREATE INDEX "em_authorship_amendment_ix" ON "emendas_amendment_authors" USING btree ("municipality_id","amendment_organization_id","amendment_id");--> statement-breakpoint
CREATE INDEX "em_revision_amendment_ix" ON "emendas_amendment_revisions" USING btree ("municipality_id","organization_id","amendment_id","version");--> statement-breakpoint
CREATE INDEX "em_revision_actor_ix" ON "emendas_amendment_revisions" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "em_amendment_list_ix" ON "emendas_amendments" USING btree ("municipality_id","organization_id","exercise_year","status");--> statement-breakpoint
CREATE INDEX "em_amendment_exercise_ix" ON "emendas_amendments" USING btree ("municipality_id","exercise_year");--> statement-breakpoint
CREATE INDEX "em_audit_resource_ix" ON "emendas_audit_events" USING btree ("municipality_id","organization_id","resource_type","resource_id","occurred_at");--> statement-breakpoint
CREATE INDEX "em_audit_actor_ix" ON "emendas_audit_events" USING btree ("actor_id","occurred_at");--> statement-breakpoint
CREATE INDEX "em_audit_correlation_ix" ON "emendas_audit_events" USING btree ("correlation_id");--> statement-breakpoint
CREATE INDEX "em_docref_document_ix" ON "emendas_document_references" USING btree ("municipality_id","document_organization_id","document_id");--> statement-breakpoint
CREATE INDEX "em_docref_amendment_ix" ON "emendas_document_references" USING btree ("municipality_id","amendment_organization_id","amendment_id");--> statement-breakpoint
CREATE INDEX "em_event_source_ix" ON "emendas_domain_events" USING btree ("municipality_id","source_organization_id","occurred_at");--> statement-breakpoint
CREATE INDEX "em_event_destination_ix" ON "emendas_domain_events" USING btree ("municipality_id","destination_organization_id","occurred_at");--> statement-breakpoint
CREATE INDEX "em_event_correlation_ix" ON "emendas_domain_events" USING btree ("correlation_id");--> statement-breakpoint
CREATE INDEX "em_execution_allocation_ix" ON "emendas_executions" USING btree ("municipality_id","allocation_organization_id","amendment_organization_id","amendment_id","allocation_id");--> statement-breakpoint
CREATE INDEX "em_execution_owner_ix" ON "emendas_executions" USING btree ("municipality_id","organization_id");--> statement-breakpoint
CREATE INDEX "em_impediment_amendment_ix" ON "emendas_impediments" USING btree ("municipality_id","amendment_organization_id","amendment_id");--> statement-breakpoint
CREATE INDEX "em_membership_lookup_ix" ON "emendas_memberships" USING btree ("municipality_id","organization_id","user_id","status");--> statement-breakpoint
CREATE INDEX "em_membership_user_ix" ON "emendas_memberships" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "em_reassignment_source_ix" ON "emendas_reassignments" USING btree ("municipality_id","source_allocation_organization_id","amendment_organization_id","amendment_id","source_allocation_id");--> statement-breakpoint
CREATE INDEX "em_reassignment_owner_ix" ON "emendas_reassignments" USING btree ("municipality_id","organization_id");--> statement-breakpoint
CREATE INDEX "em_reassignment_target_ix" ON "emendas_reassignments" USING btree ("municipality_id","target_allocation_organization_id","amendment_organization_id","amendment_id","target_allocation_id");