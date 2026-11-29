-- Development-only first registration schema for the Emendas admin workflow.
-- Apply only through apply-development-migration.ts with the maintenance gate.
DO $$
BEGIN
  IF current_database() <> 'heliumdb' THEN
    RAISE EXCEPTION 'Emendas registration migration is restricted to Development heliumdb';
  END IF;
  IF EXISTS (SELECT 1 FROM public.emendas_amendments) THEN
    RAISE EXCEPTION 'Existing amendments require an explicit backfill plan before this migration';
  END IF;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.emendas_spheres (
  id uuid PRIMARY KEY,
  code varchar(100) NOT NULL UNIQUE,
  label text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT em_sphere_code_ck CHECK (length(trim(code)) BETWEEN 1 AND 100),
  CONSTRAINT em_sphere_label_ck CHECK (length(trim(label)) BETWEEN 1 AND 200)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.emendas_processing_organizations (
  id uuid PRIMARY KEY,
  code varchar(100) NOT NULL UNIQUE,
  label text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT em_processing_code_ck CHECK (length(trim(code)) BETWEEN 1 AND 100),
  CONSTRAINT em_processing_label_ck CHECK (length(trim(label)) BETWEEN 1 AND 200)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.emendas_situations (
  id uuid PRIMARY KEY,
  code varchar(100) NOT NULL UNIQUE,
  label text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT em_situation_code_ck CHECK (length(trim(code)) BETWEEN 1 AND 100),
  CONSTRAINT em_situation_label_ck CHECK (length(trim(label)) BETWEEN 1 AND 200)
);
--> statement-breakpoint
ALTER TABLE public.emendas_exercises
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
--> statement-breakpoint
ALTER TABLE public.emendas_authors
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
--> statement-breakpoint
ALTER TABLE public.emendas_amendments
  ADD COLUMN IF NOT EXISTS object text,
  ADD COLUMN IF NOT EXISTS sphere_id uuid,
  ADD COLUMN IF NOT EXISTS processing_organization_id uuid,
  ADD COLUMN IF NOT EXISTS situation_id uuid;
--> statement-breakpoint
INSERT INTO public.emendas_municipalities (id, name, state_code)
VALUES ('80000000-0000-4000-8000-000000000001', 'Urânia', 'SP')
ON CONFLICT (id) DO NOTHING;
--> statement-breakpoint
INSERT INTO public.emendas_organizations (id, municipality_id, kind, name)
VALUES (
  '80000000-0000-4000-8000-000000000002',
  '80000000-0000-4000-8000-000000000001',
  'chamber',
  'Câmara Municipal de Urânia'
)
ON CONFLICT (id) DO NOTHING;
--> statement-breakpoint
INSERT INTO public.emendas_exercises (id, municipality_id, year, label, is_active)
VALUES (
  '80000000-0000-4000-8000-000000000003',
  '80000000-0000-4000-8000-000000000001',
  2026,
  '2026',
  true
)
ON CONFLICT (municipality_id, year) DO NOTHING;
--> statement-breakpoint
INSERT INTO public.emendas_spheres (id, code, label, sort_order) VALUES
  ('81000000-0000-4000-8000-000000000001', 'estadual', 'Estadual', 10),
  ('81000000-0000-4000-8000-000000000002', 'federal', 'Federal', 20),
  ('81000000-0000-4000-8000-000000000003', 'municipal', 'Municipal', 30)
ON CONFLICT (code) DO NOTHING;
--> statement-breakpoint
INSERT INTO public.emendas_processing_organizations (id, code, label, sort_order) VALUES
  ('82000000-0000-4000-8000-000000000001', 'saude', 'Saúde', 10),
  ('82000000-0000-4000-8000-000000000002', 'educacao', 'Educação', 20)
ON CONFLICT (code) DO NOTHING;
--> statement-breakpoint
INSERT INTO public.emendas_situations (id, code, label, sort_order) VALUES
  ('83000000-0000-4000-8000-000000000001', 'aguardando_analise_tecnica', 'Aguardando Análise Técnica', 10),
  ('83000000-0000-4000-8000-000000000002', 'emissao_da_autorizacao', 'Emissão da Autorização', 20)
ON CONFLICT (code) DO NOTHING;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'em_amendment_sphere_fk') THEN
    ALTER TABLE public.emendas_amendments
      ADD CONSTRAINT em_amendment_sphere_fk
      FOREIGN KEY (sphere_id) REFERENCES public.emendas_spheres(id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'em_amendment_processing_org_fk') THEN
    ALTER TABLE public.emendas_amendments
      ADD CONSTRAINT em_amendment_processing_org_fk
      FOREIGN KEY (processing_organization_id) REFERENCES public.emendas_processing_organizations(id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'em_amendment_situation_fk') THEN
    ALTER TABLE public.emendas_amendments
      ADD CONSTRAINT em_amendment_situation_fk
      FOREIGN KEY (situation_id) REFERENCES public.emendas_situations(id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'em_amendment_object_ck') THEN
    ALTER TABLE public.emendas_amendments
      ADD CONSTRAINT em_amendment_object_ck
      CHECK (length(trim(object)) BETWEEN 1 AND 5000);
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE public.emendas_amendments
  ALTER COLUMN object SET NOT NULL,
  ALTER COLUMN sphere_id SET NOT NULL,
  ALTER COLUMN processing_organization_id SET NOT NULL,
  ALTER COLUMN situation_id SET NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS em_amendment_sphere_ix
  ON public.emendas_amendments (sphere_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS em_amendment_processing_org_ix
  ON public.emendas_amendments (processing_organization_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS em_amendment_situation_ix
  ON public.emendas_amendments (situation_id);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS em_author_name_uq
  ON public.emendas_authors (municipality_id, organization_id, lower(btrim(display_name)));
