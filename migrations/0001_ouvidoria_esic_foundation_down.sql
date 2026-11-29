-- Reversão segura apenas antes de qualquer ajuste administrativo ou uso do módulo.
-- O bloco aborta quando encontra dados além das configurações iniciais da migration.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "ouvidoria_audit_events")
    OR EXISTS (SELECT 1 FROM "ouvidoria_administrative_units")
    OR EXISTS (SELECT 1 FROM "ouvidoria_subjects")
    OR EXISTS (SELECT 1 FROM "ouvidoria_categories")
    OR EXISTS (SELECT 1 FROM "ouvidoria_subject_categories")
    OR EXISTS (SELECT 1 FROM "ouvidoria_unit_subjects")
    OR EXISTS (SELECT 1 FROM "ouvidoria_unit_users")
    OR EXISTS (SELECT 1 FROM "ouvidoria_module_roles")
    OR EXISTS (SELECT 1 FROM "ouvidoria_deadline_rules")
    OR (SELECT count(*) FROM "ouvidoria_manifestation_types") <> 7
    OR (SELECT count(*) FROM "ouvidoria_protocol_configurations") <> 2
    OR (SELECT count(*) FROM "ouvidoria_workflow_states") <> 19
    OR (SELECT count(*) FROM "ouvidoria_workflow_transitions") <> 31
    OR EXISTS (
      SELECT "domain", "code", "label", "allows_anonymous", "requires_identity", "sort_order"
      FROM "ouvidoria_manifestation_types"
      EXCEPT
      SELECT * FROM (VALUES
        ('OUVIDORIA', 'DENUNCIA', 'Denúncia', true, false, 1),
        ('OUVIDORIA', 'RECLAMACAO', 'Reclamação', false, true, 2),
        ('OUVIDORIA', 'SOLICITACAO', 'Solicitação', false, true, 3),
        ('OUVIDORIA', 'SUGESTAO', 'Sugestão', false, true, 4),
        ('OUVIDORIA', 'ELOGIO', 'Elogio', false, true, 5),
        ('OUVIDORIA', 'SIMPLIFICACAO', 'Simplificação', false, true, 6),
        ('ESIC', 'ACESSO_INFORMACAO', 'Acesso à Informação', false, true, 1)
      ) AS expected("domain", "code", "label", "allows_anonymous", "requires_identity", "sort_order")
    )
    OR EXISTS (
      SELECT "domain", "prefix", "random_code_length", "alphabet"
      FROM "ouvidoria_protocol_configurations"
      EXCEPT
      SELECT * FROM (VALUES
        ('OUVIDORIA', 'OUV', 6, '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'),
        ('ESIC', 'SIC', 6, '23456789ABCDEFGHJKLMNPQRSTUVWXYZ')
      ) AS expected("domain", "prefix", "random_code_length", "alphabet")
    )
    OR EXISTS (
      SELECT "domain", "code", "label", "initial", "terminal", "sort_order"
      FROM "ouvidoria_workflow_states"
      EXCEPT
      SELECT * FROM (VALUES
        ('OUVIDORIA', 'RECEBIDA', 'Recebida', true, false, 1),
        ('OUVIDORIA', 'EM_TRIAGEM', 'Em triagem', false, false, 2),
        ('OUVIDORIA', 'EM_TRAMITACAO', 'Em tramitação', false, false, 3),
        ('OUVIDORIA', 'AGUARDANDO_UNIDADE', 'Aguardando unidade', false, false, 4),
        ('OUVIDORIA', 'AGUARDANDO_COMPLEMENTACAO', 'Aguardando complementação', false, false, 5),
        ('OUVIDORIA', 'RESPOSTA_EM_ELABORACAO', 'Resposta em elaboração', false, false, 6),
        ('OUVIDORIA', 'RESPONDIDA', 'Respondida', false, false, 7),
        ('OUVIDORIA', 'CONCLUIDA', 'Concluída', false, true, 8),
        ('OUVIDORIA', 'ARQUIVADA', 'Arquivada', false, true, 9),
        ('ESIC', 'RECEBIDO', 'Recebido', true, false, 1),
        ('ESIC', 'EM_ANALISE', 'Em análise', false, false, 2),
        ('ESIC', 'ENCAMINHADO', 'Encaminhado', false, false, 3),
        ('ESIC', 'AGUARDANDO_COMPLEMENTACAO', 'Aguardando complementação', false, false, 4),
        ('ESIC', 'RESPONDIDO', 'Respondido', false, false, 5),
        ('ESIC', 'ACESSO_CONCEDIDO', 'Acesso concedido', false, true, 6),
        ('ESIC', 'ACESSO_PARCIAL', 'Acesso parcial', false, true, 7),
        ('ESIC', 'ACESSO_NEGADO', 'Acesso negado', false, true, 8),
        ('ESIC', 'RECURSO', 'Recurso', false, false, 9),
        ('ESIC', 'FINALIZADO', 'Finalizado', false, true, 10)
      ) AS expected("domain", "code", "label", "initial", "terminal", "sort_order")
    )
    OR EXISTS (
      SELECT "domain", "from_state", "to_state", "action", "admin_only"
      FROM "ouvidoria_workflow_transitions"
      EXCEPT
      SELECT * FROM (VALUES
        ('OUVIDORIA', 'RECEBIDA', 'EM_TRIAGEM', 'Iniciar triagem', false),
        ('OUVIDORIA', 'EM_TRIAGEM', 'EM_TRAMITACAO', 'Encaminhar', false),
        ('OUVIDORIA', 'EM_TRIAGEM', 'AGUARDANDO_COMPLEMENTACAO', 'Solicitar complementação', false),
        ('OUVIDORIA', 'EM_TRIAGEM', 'RESPOSTA_EM_ELABORACAO', 'Preparar resposta', false),
        ('OUVIDORIA', 'EM_TRAMITACAO', 'AGUARDANDO_UNIDADE', 'Aguardar unidade', false),
        ('OUVIDORIA', 'EM_TRAMITACAO', 'AGUARDANDO_COMPLEMENTACAO', 'Solicitar complementação', false),
        ('OUVIDORIA', 'EM_TRAMITACAO', 'RESPOSTA_EM_ELABORACAO', 'Preparar resposta', false),
        ('OUVIDORIA', 'AGUARDANDO_UNIDADE', 'EM_TRAMITACAO', 'Retomar tramitação', false),
        ('OUVIDORIA', 'AGUARDANDO_UNIDADE', 'RESPOSTA_EM_ELABORACAO', 'Preparar resposta', false),
        ('OUVIDORIA', 'AGUARDANDO_COMPLEMENTACAO', 'EM_TRIAGEM', 'Retomar triagem', false),
        ('OUVIDORIA', 'RESPOSTA_EM_ELABORACAO', 'RESPONDIDA', 'Registrar resposta', false),
        ('OUVIDORIA', 'RESPONDIDA', 'CONCLUIDA', 'Concluir', false),
        ('OUVIDORIA', 'CONCLUIDA', 'EM_TRIAGEM', 'Reabrir', true),
        ('ESIC', 'RECEBIDO', 'EM_ANALISE', 'Iniciar análise', false),
        ('ESIC', 'EM_ANALISE', 'ENCAMINHADO', 'Encaminhar', false),
        ('ESIC', 'EM_ANALISE', 'AGUARDANDO_COMPLEMENTACAO', 'Solicitar complementação', false),
        ('ESIC', 'EM_ANALISE', 'RESPONDIDO', 'Registrar resposta', false),
        ('ESIC', 'ENCAMINHADO', 'EM_ANALISE', 'Retomar análise', false),
        ('ESIC', 'ENCAMINHADO', 'RESPONDIDO', 'Registrar resposta', false),
        ('ESIC', 'AGUARDANDO_COMPLEMENTACAO', 'EM_ANALISE', 'Retomar análise', false),
        ('ESIC', 'RESPONDIDO', 'ACESSO_CONCEDIDO', 'Conceder acesso', false),
        ('ESIC', 'RESPONDIDO', 'ACESSO_PARCIAL', 'Conceder acesso parcial', false),
        ('ESIC', 'RESPONDIDO', 'ACESSO_NEGADO', 'Negar acesso', false),
        ('ESIC', 'ACESSO_CONCEDIDO', 'RECURSO', 'Receber recurso', false),
        ('ESIC', 'ACESSO_PARCIAL', 'RECURSO', 'Receber recurso', false),
        ('ESIC', 'ACESSO_NEGADO', 'RECURSO', 'Receber recurso', false),
        ('ESIC', 'ACESSO_CONCEDIDO', 'FINALIZADO', 'Finalizar', false),
        ('ESIC', 'ACESSO_PARCIAL', 'FINALIZADO', 'Finalizar', false),
        ('ESIC', 'ACESSO_NEGADO', 'FINALIZADO', 'Finalizar', false),
        ('ESIC', 'RECURSO', 'EM_ANALISE', 'Analisar recurso', false),
        ('ESIC', 'RECURSO', 'FINALIZADO', 'Finalizar recurso', false)
      ) AS expected("domain", "from_state", "to_state", "action", "admin_only")
    )
  THEN
    RAISE EXCEPTION 'Rollback interrompido: há dados ou configurações do módulo a preservar.';
  END IF;
END;
$$;
--> statement-breakpoint
DROP TRIGGER "ouvidoria_audit_events_immutable" ON "ouvidoria_audit_events";
--> statement-breakpoint
DROP TABLE "ouvidoria_audit_events";
--> statement-breakpoint
DROP TABLE "ouvidoria_workflow_transitions";
--> statement-breakpoint
DROP TABLE "ouvidoria_workflow_states";
--> statement-breakpoint
DROP TABLE "ouvidoria_deadline_rules";
--> statement-breakpoint
DROP TABLE "ouvidoria_protocol_configurations";
--> statement-breakpoint
DROP TABLE "ouvidoria_module_roles";
--> statement-breakpoint
DROP TABLE "ouvidoria_unit_users";
--> statement-breakpoint
DROP TABLE "ouvidoria_unit_subjects";
--> statement-breakpoint
DROP TABLE "ouvidoria_subject_categories";
--> statement-breakpoint
DROP TABLE "ouvidoria_categories";
--> statement-breakpoint
DROP TABLE "ouvidoria_subjects";
--> statement-breakpoint
DROP TABLE "ouvidoria_administrative_units";
--> statement-breakpoint
DROP TABLE "ouvidoria_manifestation_types";
--> statement-breakpoint
DROP FUNCTION "ouvidoria_reject_audit_mutation"();