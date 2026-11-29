CREATE TABLE IF NOT EXISTS procurement_contract_amendments (
  id uuid PRIMARY KEY,
  contract_id uuid NOT NULL,
  tender_id uuid NOT NULL,
  data jsonb NOT NULL,
  before jsonb NOT NULL,
  after jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT procurement_amendment_contract_fk FOREIGN KEY (contract_id,tender_id)
    REFERENCES procurement_contracts(id,tender_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS procurement_amendment_number_unique
  ON procurement_contract_amendments(contract_id,lower(btrim(data->>'number')));
