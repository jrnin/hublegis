-- Add stable links from Emendas author records to existing councilor accounts.
-- Apply only through the guarded Development runner.
DO $$
BEGIN
  IF current_database() <> 'heliumdb' THEN
    RAISE EXCEPTION 'Councilor link migration is restricted to Development heliumdb';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE public.emendas_authors
  ADD COLUMN IF NOT EXISTS councilor_user_id varchar;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.emendas_authors'::regclass
      AND conname = 'em_author_councilor_user_fk'
  ) THEN
    ALTER TABLE public.emendas_authors
      ADD CONSTRAINT em_author_councilor_user_fk
      FOREIGN KEY (councilor_user_id)
      REFERENCES public.users(id)
      ON DELETE SET NULL;
  END IF;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS em_author_councilor_user_uq
  ON public.emendas_authors (municipality_id, organization_id, councilor_user_id)
  WHERE councilor_user_id IS NOT NULL;
