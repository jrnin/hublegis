CREATE TABLE IF NOT EXISTS procurement_notice_settings (
  id integer PRIMARY KEY CHECK(id=1),
  data jsonb NOT NULL DEFAULT '{"enabled":false,"sender":"","recipients":[]}',
  updated_by text NOT NULL DEFAULT '', updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS procurement_contract_notices (
  id uuid PRIMARY KEY, contract_id uuid NOT NULL REFERENCES procurement_contracts(id),
  end_date date NOT NULL, recipient text NOT NULL, payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending', attempts integer NOT NULL DEFAULT 0,
  provider_id text, last_error text, first_attempt_at timestamptz,
  next_attempt_at timestamptz NOT NULL DEFAULT now(), lease_until timestamptz,
  claim_token uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  attempt_log jsonb NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE(contract_id,end_date,recipient)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS procurement_notices_due_idx ON procurement_contract_notices(status,next_attempt_at);
