-- Additive, manual migration. Do not run automatically on a deployed database.
ALTER TABLE "ouvidoria_protocol_configurations" ADD COLUMN "privacy_policy_url" varchar(2048);
--> statement-breakpoint
CREATE TABLE "ouvidoria_manifestations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "protocol" varchar(40) NOT NULL,
  "domain" varchar(20) NOT NULL CHECK ("domain" IN ('OUVIDORIA','ESIC')),
  "manifestation_type_id" uuid NOT NULL REFERENCES "ouvidoria_manifestation_types"("id"),
  "administrative_unit_id" uuid NOT NULL REFERENCES "ouvidoria_administrative_units"("id"),
  "subject_id" uuid NOT NULL REFERENCES "ouvidoria_subjects"("id"),
  "category_id" uuid REFERENCES "ouvidoria_categories"("id"),
  "status" varchar(60) NOT NULL,
  "description" text NOT NULL CHECK (char_length("description") BETWEEN 20 AND 10000),
  "identification_mode" varchar(20) NOT NULL,
  "priority_requested" boolean NOT NULL DEFAULT false,
  "opened_at" timestamp NOT NULL,
  "legal_due_at" timestamp NOT NULL,
  "current_due_at" timestamp NOT NULL,
  "deadline_rule_snapshot" jsonb NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "ouvidoria_manifestations_identification_check" CHECK ("identification_mode" IN ('IDENTIFIED','ANONYMOUS')),
  CONSTRAINT "ouvidoria_manifestations_esic_identity_check" CHECK ("domain" <> 'ESIC' OR "identification_mode" = 'IDENTIFIED'),
  CONSTRAINT "ouvidoria_manifestations_version_check" CHECK ("version" > 0),
  FOREIGN KEY ("domain","status") REFERENCES "ouvidoria_workflow_states"("domain","code")
  );
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_manifestations_protocol_uidx" ON "ouvidoria_manifestations"("protocol");
--> statement-breakpoint
CREATE INDEX "ouvidoria_manifestations_unit_status_idx" ON "ouvidoria_manifestations"("administrative_unit_id","status");
--> statement-breakpoint
CREATE TABLE "ouvidoria_manifestants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "manifestation_id" uuid NOT NULL REFERENCES "ouvidoria_manifestations"("id"),
  "name" varchar(160) NOT NULL,
  "email" varchar(254) NOT NULL,
  "phone" varchar(30),
  "email_verified_at" timestamp,
  "privacy_acknowledged_at" timestamp NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_manifestants_manifestation_uidx" ON "ouvidoria_manifestants"("manifestation_id");
--> statement-breakpoint
CREATE TABLE "ouvidoria_access_keys" (
  "manifestation_id" uuid PRIMARY KEY REFERENCES "ouvidoria_manifestations"("id"),
  "key_hash" varchar(64) NOT NULL CHECK ("key_hash" ~ '^[a-f0-9]{64}$'),
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "ouvidoria_priority_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "manifestation_id" uuid NOT NULL REFERENCES "ouvidoria_manifestations"("id"),
  "reason" text NOT NULL CHECK (char_length("reason") BETWEEN 8 AND 2000),
  "status" varchar(30) NOT NULL DEFAULT 'PRIORITY_REQUESTED' CHECK ("status" = 'PRIORITY_REQUESTED'),
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ouvidoria_priority_manifestation_uidx" ON "ouvidoria_priority_requests"("manifestation_id");
--> statement-breakpoint
CREATE TABLE "ouvidoria_timeline_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "manifestation_id" uuid NOT NULL REFERENCES "ouvidoria_manifestations"("id"),
  "event_type" varchar(80) NOT NULL,
  "public_description" text,
  "is_public" boolean NOT NULL DEFAULT false,
  "request_id" varchar(120),
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "ouvidoria_timeline_public_idx" ON "ouvidoria_timeline_events"("manifestation_id","is_public","created_at");
--> statement-breakpoint
CREATE TABLE "ouvidoria_public_rate_limits" (
  "bucket_hash" varchar(64) PRIMARY KEY,
  "attempts" integer NOT NULL,
  "expires_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE INDEX "ouvidoria_public_limits_expiry_idx" ON "ouvidoria_public_rate_limits"("expires_at");
--> statement-breakpoint
-- Shared across workers/instances; temporary HMAC bucket, never raw IP.
CREATE FUNCTION ouvidoria_take_public_limit(p_bucket varchar, p_max integer, p_seconds integer)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
  DELETE FROM ouvidoria_public_rate_limits WHERE expires_at < now();
  INSERT INTO ouvidoria_public_rate_limits(bucket_hash,attempts,expires_at)
    VALUES(p_bucket,1,now() + make_interval(secs => p_seconds))
  ON CONFLICT(bucket_hash) DO UPDATE SET attempts = ouvidoria_public_rate_limits.attempts + 1
  RETURNING attempts INTO n;
  RETURN n <= p_max;
END;
$$;
--> statement-breakpoint
-- A single SELECT invokes this function: validations and all writes are one PostgreSQL transaction.
-- Only hashes enter this function; the plaintext consultation key never reaches PostgreSQL.
CREATE FUNCTION ouvidoria_register_manifestation(
  p_data jsonb, p_protocol varchar, p_hash varchar, p_rule uuid,
  p_opened timestamp, p_due timestamp, p_request uuid
) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  t ouvidoria_manifestation_types%ROWTYPE;
  r ouvidoria_deadline_rules%ROWTYPE;
  pc ouvidoria_protocol_configurations%ROWTYPE;
  initial_state varchar;
  initial_count integer;
  m_id uuid := gen_random_uuid();
  anonymous boolean := p_data->>'identificationMode' = 'ANONYMOUS';
  snapshot jsonb;
  suffix text;
  unit_name text;
  state_label text;
BEGIN
  SELECT * INTO t FROM ouvidoria_manifestation_types
    WHERE id = (p_data->>'typeId')::uuid AND active FOR SHARE;
  IF t.id IS NULL OR t.domain <> p_data->>'domain' THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DESTINATION';
  END IF;
  IF anonymous AND (t.domain <> 'OUVIDORIA' OR NOT t.allows_anonymous OR t.requires_identity) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_IDENTIFICATION';
  END IF;
  IF p_data->>'identificationMode' NOT IN ('IDENTIFIED','ANONYMOUS')
    OR p_data->>'privacyAcknowledged' IS DISTINCT FROM 'true'
    OR char_length(p_data->>'description') NOT BETWEEN 20 AND 10000 THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_INPUT';
  END IF;
  IF anonymous AND p_data ? 'identity' THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_IDENTIFICATION';
  END IF;
  IF NOT anonymous AND (
    nullif(p_data->'identity'->>'name','') IS NULL
    OR nullif(p_data->'identity'->>'email','') IS NULL
    OR p_data->'identity'->>'email' IS DISTINCT FROM p_data->'identity'->>'emailConfirmation'
  ) THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_IDENTIFICATION'; END IF;
  PERFORM 1 FROM ouvidoria_administrative_units WHERE id=(p_data->>'unitId')::uuid AND active FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DESTINATION'; END IF;
  PERFORM 1 FROM ouvidoria_subjects WHERE id=(p_data->>'subjectId')::uuid AND active FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DESTINATION'; END IF;
  PERFORM 1 FROM ouvidoria_unit_subjects WHERE unit_id=(p_data->>'unitId')::uuid
    AND subject_id=(p_data->>'subjectId')::uuid AND active FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DESTINATION'; END IF;
  IF nullif(p_data->>'categoryId','') IS NOT NULL THEN
    PERFORM 1 FROM ouvidoria_categories WHERE id=(p_data->>'categoryId')::uuid AND active FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DESTINATION'; END IF;
    PERFORM 1 FROM ouvidoria_subject_categories WHERE subject_id=(p_data->>'subjectId')::uuid
      AND category_id=(p_data->>'categoryId')::uuid AND active FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_DESTINATION'; END IF;
  END IF;
  SELECT * INTO pc FROM ouvidoria_protocol_configurations WHERE domain=t.domain FOR SHARE;
  IF pc.domain IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='NOT_CONFIGURED'; END IF;
  suffix := substring(p_protocol from char_length(pc.prefix) + 7);
  IF p_protocol NOT LIKE pc.prefix || '-' || extract(year from p_opened)::text || '-%'
    OR char_length(suffix) <> pc.random_code_length
    OR translate(suffix,pc.alphabet,'') <> ''
    OR p_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CONFIG_CHANGED';
  END IF;
  SELECT * INTO r FROM ouvidoria_deadline_rules
    WHERE domain=t.domain AND (manifestation_type_id=t.id OR manifestation_type_id IS NULL)
      AND effective_from <= p_opened
    ORDER BY (manifestation_type_id IS NOT NULL) DESC, effective_from DESC, version DESC
    LIMIT 1 FOR SHARE;
  IF r.id IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='NOT_CONFIGURED'; END IF;
  IF r.id <> p_rule OR p_due <> p_opened + make_interval(days => r.initial_days) THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='CONFIG_CHANGED';
  END IF;
  SELECT count(*),min(code) INTO initial_count,initial_state FROM ouvidoria_workflow_states WHERE domain=t.domain AND initial;
  IF initial_count <> 1 THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='NOT_CONFIGURED'; END IF;
  SELECT name INTO unit_name FROM ouvidoria_administrative_units WHERE id=(p_data->>'unitId')::uuid;
  SELECT label INTO state_label FROM ouvidoria_workflow_states WHERE domain=t.domain AND code=initial_state;
  snapshot := jsonb_build_object('id',r.id,'version',r.version,'initialDays',r.initial_days,
    'domain',r.domain,'manifestationTypeId',r.manifestation_type_id,'scopeKey',r.scope_key,
    'extensionDays',r.extension_days,'extensionRequiresReason',r.extension_requires_reason,
    'effectiveFrom',r.effective_from,'justification',r.justification,'calendarPolicy','CALENDAR_DAYS_24H');
  INSERT INTO ouvidoria_manifestations(id,protocol,domain,manifestation_type_id,administrative_unit_id,
    subject_id,category_id,status,description,identification_mode,priority_requested,
    opened_at,legal_due_at,current_due_at,deadline_rule_snapshot)
  VALUES(m_id,p_protocol,t.domain,t.id,(p_data->>'unitId')::uuid,(p_data->>'subjectId')::uuid,
    nullif(p_data->>'categoryId','')::uuid,initial_state,p_data->>'description',
    p_data->>'identificationMode',(p_data->>'priorityRequested')::boolean,p_opened,p_due,p_due,snapshot);
  IF NOT anonymous THEN
    INSERT INTO ouvidoria_manifestants(manifestation_id,name,email,phone,privacy_acknowledged_at)
    VALUES(m_id,p_data->'identity'->>'name',p_data->'identity'->>'email',
      nullif(p_data->'identity'->>'phone',''),p_opened);
  END IF;
  INSERT INTO ouvidoria_access_keys(manifestation_id,key_hash) VALUES(m_id,p_hash);
  IF (p_data->>'priorityRequested')::boolean THEN
    INSERT INTO ouvidoria_priority_requests(manifestation_id,reason)
      VALUES(m_id,p_data->>'priorityReason');
  END IF;
  INSERT INTO ouvidoria_timeline_events(manifestation_id,event_type,public_description,is_public,request_id,created_at)
    VALUES(m_id,'MANIFESTATION_CREATED','Manifestação registrada.',true,p_request::text,p_opened);
  INSERT INTO ouvidoria_audit_events(action,entity_type,entity_id,request_id,metadata,created_at)
    VALUES('MANIFESTATION_CREATED','MANIFESTATION',m_id::text,p_request::text,
      jsonb_build_object('identificationMode',p_data->>'identificationMode','deadlineRuleId',r.id),p_opened);
  RETURN jsonb_build_object('protocol',p_protocol,'openedAt',p_opened AT TIME ZONE 'UTC',
    'typeLabel',t.label,'unitName',unit_name,'legalDueAt',p_due AT TIME ZONE 'UTC',
    'currentDueAt',p_due AT TIME ZONE 'UTC','statusLabel',state_label);
END;
$$;