-- Manual, atomic data migration. Do not run automatically at app startup.
-- Keep the original audit/timeline records; migrate only the current situation.
DO $migration$
BEGIN
  LOCK TABLE ouvidoria_manifestations, ouvidoria_workflow_states,
    ouvidoria_workflow_transitions IN SHARE ROW EXCLUSIVE MODE;

  IF EXISTS (
    SELECT 1 FROM ouvidoria_manifestations
    WHERE status NOT IN ('EM_ANALISE','CONCLUIDO','CANCELADO')
      AND NOT (domain='OUVIDORIA' AND status IN (
        'RECEBIDA','EM_TRIAGEM','EM_TRAMITACAO','AGUARDANDO_UNIDADE',
        'AGUARDANDO_COMPLEMENTACAO','RESPOSTA_EM_ELABORACAO','RESPONDIDA','CONCLUIDA','ARQUIVADA'))
      AND NOT (domain='ESIC' AND status IN (
        'RECEBIDO','ENCAMINHADO','AGUARDANDO_COMPLEMENTACAO','RESPONDIDO',
        'ACESSO_CONCEDIDO','ACESSO_PARCIAL','ACESSO_NEGADO','RECURSO','FINALIZADO'))
  ) THEN
    RAISE EXCEPTION 'UNKNOWN_MANIFESTATION_STATUS';
  END IF;

  -- Insert destinations first, preserving the manifestation's composite FK.
  INSERT INTO ouvidoria_workflow_states(domain,code,label,initial,terminal,sort_order)
  VALUES
    ('OUVIDORIA','EM_ANALISE','Em análise',true,false,1),
    ('OUVIDORIA','CONCLUIDO','Concluído',false,true,2),
    ('OUVIDORIA','CANCELADO','Cancelado',false,true,3),
    ('ESIC','EM_ANALISE','Em análise',true,false,1),
    ('ESIC','CONCLUIDO','Concluído',false,true,2),
    ('ESIC','CANCELADO','Cancelado',false,true,3)
  ON CONFLICT (domain,code) DO UPDATE SET
    label=EXCLUDED.label,initial=EXCLUDED.initial,terminal=EXCLUDED.terminal,sort_order=EXCLUDED.sort_order;

  WITH candidates AS (
    SELECT id,status AS previous_status,
      CASE
        WHEN domain='OUVIDORIA' AND status='ARQUIVADA' THEN 'CANCELADO'
        WHEN (domain='OUVIDORIA' AND status='CONCLUIDA') OR
          (domain='ESIC' AND status IN ('ACESSO_CONCEDIDO','ACESSO_PARCIAL','ACESSO_NEGADO','FINALIZADO'))
          THEN 'CONCLUIDO'
        ELSE 'EM_ANALISE'
      END AS next_status
    FROM ouvidoria_manifestations
    WHERE status NOT IN ('EM_ANALISE','CONCLUIDO','CANCELADO')
  ), changed AS (
    UPDATE ouvidoria_manifestations m
    SET status=c.next_status,updated_at=now(),version=m.version+1
    FROM candidates c WHERE m.id=c.id
    RETURNING m.id,c.previous_status,m.status
  )
  INSERT INTO ouvidoria_audit_events(action,entity_type,entity_id,before_state,after_state,metadata)
  SELECT 'MANIFESTATION_WORKFLOW_SIMPLIFIED','MANIFESTATION',id::text,
    jsonb_build_object('status',previous_status),jsonb_build_object('status',status),
    jsonb_build_object('reason','Unificação do fluxo em três situações')
  FROM changed;

  DELETE FROM ouvidoria_workflow_transitions WHERE domain IN ('OUVIDORIA','ESIC');
  DELETE FROM ouvidoria_workflow_states
    WHERE domain IN ('OUVIDORIA','ESIC') AND code NOT IN ('EM_ANALISE','CONCLUIDO','CANCELADO');

  INSERT INTO ouvidoria_workflow_transitions(domain,from_state,to_state,action,admin_only)
  SELECT domain,from_state,to_state,action,admin_only
  FROM (VALUES ('OUVIDORIA'),('ESIC')) AS domains(domain)
  CROSS JOIN (VALUES
    ('EM_ANALISE','CONCLUIDO','Concluído',false),
    ('EM_ANALISE','CANCELADO','Cancelado',false),
    ('CONCLUIDO','EM_ANALISE','Em análise',true),
    ('CONCLUIDO','CANCELADO','Cancelado',true),
    ('CANCELADO','EM_ANALISE','Em análise',true),
    ('CANCELADO','CONCLUIDO','Concluído',true)
  ) AS changes(from_state,to_state,action,admin_only);
END
$migration$;
