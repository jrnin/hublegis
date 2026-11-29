-- Development-only document table for Emendas; never apply to Production directly.
DO $$
BEGIN
  IF current_database() <> 'heliumdb' THEN
    RAISE EXCEPTION 'Emendas attachment migration is restricted to Development heliumdb';
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.emendas_amendment_documents (
  id uuid PRIMARY KEY,
  municipality_id uuid NOT NULL REFERENCES public.emendas_municipalities(id) ON DELETE RESTRICT,
  organization_id uuid NOT NULL REFERENCES public.emendas_organizations(id) ON DELETE RESTRICT,
  amendment_id uuid NOT NULL REFERENCES public.emendas_amendments(id) ON DELETE RESTRICT,
  object_path text NOT NULL UNIQUE,
  file_name varchar(180) NOT NULL,
  mime_type varchar(128) NOT NULL,
  size_bytes bigint NOT NULL,
  uploaded_by varchar(256) NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT em_amendment_document_name_ck CHECK (length(trim(file_name)) BETWEEN 1 AND 180),
  CONSTRAINT em_amendment_document_mime_ck CHECK (length(trim(mime_type)) BETWEEN 1 AND 128),
  CONSTRAINT em_amendment_document_size_ck CHECK (size_bytes BETWEEN 1 AND 209715200)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS em_amendment_documents_amendment_ix
  ON public.emendas_amendment_documents (municipality_id, organization_id, amendment_id, uploaded_at DESC);
