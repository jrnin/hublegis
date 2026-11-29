-- Preserve the registered manifestation ID for the whole attachment batch.
-- Replaces only the function; existing records and attachment checks are unchanged.
CREATE OR REPLACE FUNCTION ouvidoria_register_manifestation_with_attachments(
  p_data jsonb, p_protocol varchar, p_hash varchar, p_rule uuid,
  p_opened timestamp, p_due timestamp, p_request uuid, p_claims jsonb
) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  receipt jsonb;
  claim jsonb;
  registered_manifestation_id uuid;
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
  SELECT m.id INTO STRICT registered_manifestation_id
    FROM ouvidoria_manifestations m WHERE m.protocol=p_protocol;
  FOR claim IN SELECT value FROM jsonb_array_elements(p_claims) LOOP
    UPDATE ouvidoria_manifestation_attachments
      SET manifestation_id=registered_manifestation_id,state='ATTACHED',upload_token_hash=NULL,expires_at=NULL
      WHERE id=(claim->>'id')::uuid
        AND upload_token_hash=claim->>'tokenHash'
        AND state='STAGED' AND expires_at > (p_opened AT TIME ZONE 'UTC');
    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='INVALID_ATTACHMENT';
    END IF;
  END LOOP;
  RETURN receipt;
END;
$$;
