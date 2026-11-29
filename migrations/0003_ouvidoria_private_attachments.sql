-- Private files are staged before citizen submission and atomically associated
-- with an Ouvidoria record by the wrapper function below.
CREATE TABLE ouvidoria_manifestation_attachments (
  id uuid PRIMARY KEY,
  manifestation_id uuid REFERENCES ouvidoria_manifestations(id),
  private_object_key text NOT NULL UNIQUE,
  original_name varchar(180) NOT NULL,
  verified_mime_type varchar(80) NOT NULL CHECK (verified_mime_type IN ('application/pdf','image/jpeg','image/png')),
  byte_length integer NOT NULL CHECK (byte_length BETWEEN 1 AND 5242880),
  sha256 varchar(64) NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  upload_token_hash varchar(64),
  temporary_owner_hash varchar(64) NOT NULL CHECK (temporary_owner_hash ~ '^[a-f0-9]{64}$'),
  state varchar(12) NOT NULL CHECK (state IN ('STAGED','ATTACHED')),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (state='STAGED' AND manifestation_id IS NULL AND upload_token_hash ~ '^[a-f0-9]{64}$' AND expires_at IS NOT NULL)
    OR
    (state='ATTACHED' AND manifestation_id IS NOT NULL AND upload_token_hash IS NULL AND expires_at IS NULL)
  )
);
--> statement-breakpoint
CREATE INDEX ouvidoria_attachments_case_idx ON ouvidoria_manifestation_attachments(manifestation_id, created_at);
--> statement-breakpoint
CREATE INDEX ouvidoria_attachments_staged_expiry_idx ON ouvidoria_manifestation_attachments(expires_at) WHERE state='STAGED';
--> statement-breakpoint
-- Preserve the existing registration transaction and attach only one-use,
-- unexpired upload claims whose hashes match. Any invalid claim rolls back the
-- manifestation and all child records created by the existing function.
CREATE FUNCTION ouvidoria_register_manifestation_with_attachments(
  p_data jsonb, p_protocol varchar, p_hash varchar, p_rule uuid,
  p_opened timestamp, p_due timestamp, p_request uuid, p_claims jsonb
) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  receipt jsonb;
  claim jsonb;
  attached_id uuid;
  claim_count integer;
  total_bytes bigint;
BEGIN
  IF jsonb_typeof(p_claims) <> 'array' OR jsonb_array_length(p_claims) > 5 THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_ATTACHMENT';
  END IF;
  claim_count := jsonb_array_length(p_claims);
  IF claim_count > 0 AND p_data->>'domain' <> 'OUVIDORIA' THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_ATTACHMENT';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_claims) AS c(value)
    WHERE coalesce(c.value->>'id','') !~* '^[0-9a-f-]{36}$'
       OR coalesce(c.value->>'tokenHash','') !~ '^[a-f0-9]{64}$'
  ) OR (SELECT count(DISTINCT c.value->>'id') FROM jsonb_array_elements(p_claims) AS c(value)) <> claim_count THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_ATTACHMENT';
  END IF;
  SELECT coalesce(sum(a.byte_length),0) INTO total_bytes
    FROM ouvidoria_manifestation_attachments a
    JOIN jsonb_array_elements(p_claims) AS c(value) ON a.id=(c.value->>'id')::uuid
      AND a.upload_token_hash=c.value->>'tokenHash'
  WHERE a.state='STAGED' AND a.expires_at > (p_opened AT TIME ZONE 'UTC');
  IF total_bytes > 10485760 OR (
    SELECT count(*) FROM ouvidoria_manifestation_attachments a
    JOIN jsonb_array_elements(p_claims) AS c(value) ON a.id=(c.value->>'id')::uuid
      AND a.upload_token_hash=c.value->>'tokenHash'
    WHERE a.state='STAGED' AND a.expires_at > (p_opened AT TIME ZONE 'UTC')
  ) <> claim_count THEN
    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_ATTACHMENT';
  END IF;

  receipt := ouvidoria_register_manifestation(p_data,p_protocol,p_hash,p_rule,p_opened,p_due,p_request);
  SELECT id INTO attached_id FROM ouvidoria_manifestations WHERE protocol=p_protocol;
  FOR claim IN SELECT value FROM jsonb_array_elements(p_claims) LOOP
    UPDATE ouvidoria_manifestation_attachments
      SET manifestation_id=attached_id,state='ATTACHED',upload_token_hash=NULL,expires_at=NULL
      WHERE id=(claim->>'id')::uuid
        AND upload_token_hash=claim->>'tokenHash'
        AND state='STAGED' AND expires_at > (p_opened AT TIME ZONE 'UTC')
      RETURNING id INTO attached_id;
    IF attached_id IS NULL THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_ATTACHMENT';
    END IF;
    attached_id := NULL;
  END LOOP;
  RETURN receipt;
END;
$$;