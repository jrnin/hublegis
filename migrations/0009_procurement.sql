CREATE TABLE IF NOT EXISTS procurement_suppliers (
  id uuid PRIMARY KEY, data jsonb NOT NULL, version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS procurement_tenders (
  id uuid PRIMARY KEY, data jsonb NOT NULL, status text NOT NULL DEFAULT 'Em andamento',
  winner_supplier_id uuid REFERENCES procurement_suppliers(id), version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT procurement_tender_winner_unique UNIQUE(id, winner_supplier_id),
  CONSTRAINT procurement_tender_status_check CHECK(status IN ('Em andamento','Suspensa','Adjudicada','Homologada','Concluída','Revogada','Anulada','Deserta','Fracassada'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS procurement_contracts (
  id uuid PRIMARY KEY, tender_id uuid NOT NULL REFERENCES procurement_tenders(id),
  supplier_id uuid NOT NULL REFERENCES procurement_suppliers(id), data jsonb NOT NULL,
  version integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT procurement_contract_tender_unique UNIQUE(id,tender_id),
  CONSTRAINT procurement_contract_winner_fk FOREIGN KEY(tender_id,supplier_id) REFERENCES procurement_tenders(id,winner_supplier_id),
  CONSTRAINT procurement_contract_dates_check CHECK((data->>'endDate') >= (data->>'startDate'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS procurement_attachments (
  id uuid PRIMARY KEY, tender_id uuid NOT NULL REFERENCES procurement_tenders(id), contract_id uuid,
  data jsonb NOT NULL, object_path text NOT NULL, version integer NOT NULL DEFAULT 1,
  withdrawn_at timestamptz, withdrawal_reason text, created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT procurement_attachment_contract_fk FOREIGN KEY(contract_id,tender_id) REFERENCES procurement_contracts(id,tender_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS procurement_events (
  id uuid PRIMARY KEY, tender_id uuid REFERENCES procurement_tenders(id), supplier_id uuid REFERENCES procurement_suppliers(id),
  contract_id uuid REFERENCES procurement_contracts(id), actor_id text NOT NULL, actor_name text NOT NULL,
  action text NOT NULL, summary text NOT NULL, reason text NOT NULL DEFAULT '', before jsonb, after jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS procurement_supplier_document_unique ON procurement_suppliers ((data->>'document'));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS procurement_tender_number_unique ON procurement_tenders ((data->>'modality'),(data->>'number'),(data->>'year'));
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS procurement_contract_number_unique ON procurement_contracts (tender_id,(data->>'number'));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS procurement_attachments_tender_idx ON procurement_attachments (tender_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS procurement_events_tender_idx ON procurement_events (tender_id,occurred_at);
