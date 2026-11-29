-- REVIEW ONLY: supplement to 0000_emendas_foundation_review.sql.
-- Not registered in any application migration journal; NEVER run automatically.
-- Attach only to newly proposed module tables, never legacy tables.
CREATE FUNCTION public.emendas_reject_history_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Emendas history is append-only; operation % rejected', TG_OP
    USING ERRCODE = '55000';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER em_history_no_mutation
BEFORE UPDATE OR DELETE ON public.emendas_amendment_revisions
FOR EACH ROW EXECUTE FUNCTION public.emendas_reject_history_mutation();
--> statement-breakpoint
CREATE TRIGGER em_history_no_truncate
BEFORE TRUNCATE ON public.emendas_amendment_revisions
FOR EACH STATEMENT EXECUTE FUNCTION public.emendas_reject_history_mutation();
--> statement-breakpoint
CREATE TRIGGER em_history_no_mutation
BEFORE UPDATE OR DELETE ON public.emendas_domain_events
FOR EACH ROW EXECUTE FUNCTION public.emendas_reject_history_mutation();
--> statement-breakpoint
CREATE TRIGGER em_history_no_truncate
BEFORE TRUNCATE ON public.emendas_domain_events
FOR EACH STATEMENT EXECUTE FUNCTION public.emendas_reject_history_mutation();
--> statement-breakpoint
CREATE TRIGGER em_history_no_mutation
BEFORE UPDATE OR DELETE ON public.emendas_audit_events
FOR EACH ROW EXECUTE FUNCTION public.emendas_reject_history_mutation();
--> statement-breakpoint
CREATE TRIGGER em_history_no_truncate
BEFORE TRUNCATE ON public.emendas_audit_events
FOR EACH STATEMENT EXECUTE FUNCTION public.emendas_reject_history_mutation();
