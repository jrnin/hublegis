-- Development-only additive fields for Emendas registration details.
DO $$
BEGIN
  IF current_database() <> 'heliumdb' THEN
    RAISE EXCEPTION 'Emendas details migration is restricted to Development heliumdb';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE public.emendas_amendments
  ADD COLUMN IF NOT EXISTS presentation_date date,
  ADD COLUMN IF NOT EXISTS total_amount_minor_units bigint,
  ADD COLUMN IF NOT EXISTS has_coauthorship boolean,
  ADD COLUMN IF NOT EXISTS execution_method varchar(32),
  ADD COLUMN IF NOT EXISTS recipient_name text,
  ADD COLUMN IF NOT EXISTS recipient_legal_nature varchar(32),
  ADD COLUMN IF NOT EXISTS recipient_legal_nature_other text,
  ADD COLUMN IF NOT EXISTS recipient_cnpj varchar(14),
  ADD COLUMN IF NOT EXISTS transfer_amount_minor_units bigint;
--> statement-breakpoint
ALTER TABLE public.emendas_amendment_authors
  ADD COLUMN IF NOT EXISTS indicated_amount_minor_units bigint,
  ADD COLUMN IF NOT EXISTS is_primary boolean;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='em_amendment_total_amount_ck') THEN
    ALTER TABLE public.emendas_amendments
      ADD CONSTRAINT em_amendment_total_amount_ck
      CHECK (total_amount_minor_units IS NULL OR total_amount_minor_units >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='em_amendment_transfer_amount_ck') THEN
    ALTER TABLE public.emendas_amendments
      ADD CONSTRAINT em_amendment_transfer_amount_ck
      CHECK (transfer_amount_minor_units IS NULL OR transfer_amount_minor_units >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='em_amendment_execution_method_ck') THEN
    ALTER TABLE public.emendas_amendments
      ADD CONSTRAINT em_amendment_execution_method_ck
      CHECK (execution_method IS NULL OR execution_method IN ('external_transfer', 'direct_execution'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='em_amendment_recipient_nature_ck') THEN
    ALTER TABLE public.emendas_amendments
      ADD CONSTRAINT em_amendment_recipient_nature_ck
      CHECK (recipient_legal_nature IS NULL OR recipient_legal_nature IN ('public_entity', 'private_nonprofit', 'other'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='em_amendment_recipient_other_ck') THEN
    ALTER TABLE public.emendas_amendments
      ADD CONSTRAINT em_amendment_recipient_other_ck
      CHECK (recipient_legal_nature IS NULL OR recipient_legal_nature <> 'other'
        OR length(trim(recipient_legal_nature_other)) > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='em_amendment_recipient_other_required_ck') THEN
    ALTER TABLE public.emendas_amendments
      ADD CONSTRAINT em_amendment_recipient_other_required_ck
      CHECK (recipient_legal_nature IS DISTINCT FROM 'other'
        OR COALESCE(length(trim(recipient_legal_nature_other)), 0) > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='em_amendment_recipient_cnpj_ck') THEN
    ALTER TABLE public.emendas_amendments
      ADD CONSTRAINT em_amendment_recipient_cnpj_ck
      CHECK (recipient_cnpj IS NULL OR recipient_cnpj ~ '^[0-9]{14}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='em_author_indicated_amount_ck') THEN
    ALTER TABLE public.emendas_amendment_authors
      ADD CONSTRAINT em_author_indicated_amount_ck
      CHECK (indicated_amount_minor_units IS NULL OR indicated_amount_minor_units >= 0);
  END IF;
END $$;
