import { executionCommandSchema, executionSteps, initialExecution, type ExecutionSnapshot, type ExecutionState, type ExecutionCommand } from "../../shared/sessionExecution";
import { SessionPanelAccessError, SessionPanelRepository, type PanelSql, type SessionPanelActor } from "./repository";
import { SessionPanelConflictError } from "./domain";
import { speakerAuthoritySql } from "./speakers";
import { transitionExecution } from "./executionDomain";

function json(value: any) { return typeof value === "string" ? JSON.parse(value) : value; }

export class SessionExecution {
  constructor(private sql: PanelSql, private repository: SessionPanelRepository) {}

  async sessions(actor: SessionPanelActor) {
    if (!actor.isActive) throw new SessionPanelAccessError(401, "Conta local ativa necessária.");
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(record ORDER BY day DESC, id DESC),'[]'::jsonb) AS records
      FROM (
        SELECT e.id, e.event_date AS day, jsonb_build_object(
          'id', e.id, 'eventNumber',e.event_number,'category',e.category,
          'eventDate',e.event_date::text,'eventTime',e.event_time,'status',e.status,'location',e.location,
          'agendaStatus',a.status,'itemCount',(SELECT count(*) FROM jsonb_array_elements(COALESCE(a.sections,'[]'::jsonb)) s,
            jsonb_array_elements(s->'items') i),
          'ready',COALESCE(a.status IN ('publicada','execucao') AND a.revision > 0, false)
        ) AS record
        FROM events e LEFT JOIN session_agendas a ON a.event_id=e.id
        JOIN users actor ON actor.id=$1 AND actor.is_active=true
        WHERE e.category ILIKE 'Sessão%' AND ${speakerAuthoritySql}
      ) sessions
    `, [actor.id]);
    return json(rows[0]?.records) ?? [];
  }

  async snapshot(eventId: number, actor: SessionPanelActor, attempt = 0): Promise<ExecutionSnapshot> {
    const control = await this.repository.control(eventId, actor, true);
    const rows = await this.sql(`
      SELECT jsonb_build_object(
        'execution', r.voting_states->'__execution','revision',COALESCE(r.revision,0),
        'states',COALESCE(r.voting_states,'{}'::jsonb),'serverTime',clock_timestamp()::text,
        'quorum',(SELECT jsonb_build_object('minimum',q.minimum,'rule',q.rule,'basis',q.basis)
          FROM session_attendance_quorums q WHERE q.event_id=e.id),
        'history',(SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'id',h.sequence,'action',h.action,'actor',h.actor,'createdAt',h.at::text,'details',h.details
          ) ORDER BY h.at,h.sort_key),'[]'::jsonb)
          FROM (
            SELECT source.*,row_number() OVER(ORDER BY source.at,source.sort_key) AS sequence FROM (
              SELECT h.created_at AS at,'control-'||lpad(h.id::text,15,'0') AS sort_key,h.action,u.name AS actor,
                jsonb_strip_nulls(jsonb_build_object(
                  'reason',h.details->'reason','kind',h.details->'kind','itemId',h.details->'itemId',
                  'step',h.details->'step','status',h.details->'status')) AS details
              FROM session_panel_control_events h JOIN users u ON u.id=h.actor_id
              WHERE h.event_id=e.id AND h.action NOT IN ('open_call','close_call')
              UNION ALL
              SELECT c.opened_at,'call-open-'||c.id::text,'open_call',u.name,jsonb_build_object('kind',c.call_type)
              FROM session_attendance_calls c JOIN users u ON u.id=c.opened_by WHERE c.event_id=e.id
              UNION ALL
              SELECT c.closed_at,'call-close-'||c.id::text,'close_call',u.name,jsonb_build_object('kind',c.call_type)
              FROM session_attendance_calls c JOIN users u ON u.id=c.closed_by WHERE c.event_id=e.id AND c.closed_at IS NOT NULL
              UNION ALL
              SELECT m.occurred_at,'movement-'||m.id::text,'attendance_'||m.movement_type,u.name,
                jsonb_build_object('reason',m.reason,'name',member.name,'source',m.source)
              FROM session_attendance_movements m JOIN users u ON u.id=m.actor_id JOIN users member ON member.id=m.user_id
              WHERE m.event_id=e.id
            ) source
          ) h)
      ) AS record FROM events e LEFT JOIN session_panel_runtime r ON r.event_id=e.id WHERE e.id=$1
    `, [eventId]);
    const data = json(rows[0]?.record);
    if (data.revision !== control.runtime.revision) {
      if (attempt < 2) return this.snapshot(eventId, actor, attempt + 1);
      throw new SessionPanelConflictError("A sessão está recebendo atualizações. Consulte novamente o estado confirmado.");
    }
    const execution: ExecutionState = data.execution ?? initialExecution();
    const blockers: string[] = [];
    const items = control.agenda.sections.flatMap((s: any) => s.items);
    if (execution.status === "prepared") {
      if (!["publicada", "execucao"].includes(control.agenda.status)) blockers.push("Publique a pauta antes de iniciar a sessão.");
      if (!items.length) blockers.push("Inclua matérias ou documentos na pauta.");
      if (!control.attendanceSummary.totalCouncilors) blockers.push("Vincule vereadores ativos à legislatura da sessão.");
      if (!data.quorum) blockers.push("Configure o quórum de abertura na Gestão de Presença.");
    } else {
      if (control.runtime.attendanceCallOpen) blockers.push("Encerre a chamada aberta antes de avançar.");
      if (control.runtime.activeVotingRound) blockers.push("Encerre e conclua a votação em andamento.");
      if (control.runtime.activeSpeakerRequestId) blockers.push("Encerre a fala ativa antes de avançar.");
      if (execution.step === 1) {
        if (!data.quorum) blockers.push("Configure a regra de quórum da sessão.");
        else if (control.attendanceSummary.confirmedPresent < data.quorum.minimum) blockers.push("Quórum de abertura insuficiente.");
      }
      if (execution.step >= 4) {
        const pending = items.filter((i: any) => i.appreciationType === "votacao" &&
          !["proclaimed", "withdrawn", "postponed", "annulled"].includes(data.states[i.id]?.phase ?? "waiting"));
        if (pending.length) blockers.push(`Conclua a votação ou justifique a retirada/adiamento de ${pending.length} matéria(s).`);
      }
    }
    if (!control.event.isActionable || ["Cancelado", "Concluido", "Concluído"].includes(control.event.status)) {
      blockers.unshift("Esta sessão não permite ações ao vivo.");
    }
    return { control, execution, revision: data.revision, serverTime: data.serverTime, quorum: data.quorum, history: data.history, blockers };
  }

  async command(eventId: number, actor: SessionPanelActor, raw: unknown) {
    const command = executionCommandSchema.parse(raw);
    // Authority is rechecked inside the same SQL write that commits state and audit.
    const current = await this.snapshot(eventId, actor);
    if (await this.wasApplied(eventId, actor, command)) return this.snapshot(eventId, actor);
    if (!current.control.event.isActionable || ["Cancelado", "Concluido", "Concluído"].includes(current.control.event.status)) {
      throw new SessionPanelConflictError("A sessão não permite ações ao vivo.");
    }
    if (current.revision !== command.expectedRevision) throw new SessionPanelConflictError("A sessão mudou. Atualize antes de repetir.");
    const runtime = current.control.runtime;
    const blockers = command.action === "suspend"
      ? [
          ...(runtime.activeVotingRound ? ["Encerre a votação antes de suspender a sessão."] : []),
          ...(runtime.attendanceCallOpen ? ["Encerre a chamada antes de suspender a sessão."] : []),
          ...(runtime.timerStartedAt ? ["Pause o cronômetro antes de suspender a sessão."] : []),
        ]
      : current.blockers;
    const next = transitionExecution(current.execution, command, blockers, new Date(current.serverTime));
    await this.sql(`
      INSERT INTO session_panel_runtime(event_id,updated_by)
      SELECT e.id,actor.id FROM events e JOIN session_agendas a ON a.event_id=e.id
      JOIN users actor ON actor.id=$2 AND actor.is_active=true
      WHERE e.id=$1 AND a.status IN ('publicada','execucao') AND a.revision>0
        AND e.event_date::date >= CURRENT_DATE AND ${speakerAuthoritySql}
      ON CONFLICT(event_id) DO NOTHING
    `, [eventId, actor.id]);
    const rows = await this.sql(`
      WITH locked AS MATERIALIZED (
        SELECT r.event_id,r.revision FROM session_panel_runtime r
        JOIN events e ON e.id=r.event_id JOIN session_agendas a ON a.event_id=e.id
        JOIN users actor ON actor.id=$2 AND actor.is_active=true
        WHERE r.event_id=$1 AND r.revision=$3 AND ${speakerAuthoritySql}
          AND e.category ILIKE 'Sessão%' AND e.event_date::date>=CURRENT_DATE
          AND e.status IN ('Aberto','Andamento')
          AND a.status IN ('publicada','execucao') AND a.revision=$8 AND a.revision>0
          AND ($5 <> 'advance' OR $9::integer <> 1 OR (
            NOT r.attendance_call_open AND EXISTS (
              SELECT 1 FROM session_attendance_quorums q WHERE q.event_id=e.id AND q.minimum <= (
                SELECT count(DISTINCT ea.user_id) FROM event_attendance ea JOIN users u ON u.id=ea.user_id
                WHERE ea.event_id=e.id AND ea.status='Presente' AND u.is_active=true
                  AND u.role='councilor' AND u.legislature_id=e.legislature_id
                  AND ea.id=(SELECT latest.id FROM event_attendance latest WHERE latest.event_id=e.id AND latest.user_id=ea.user_id
                    ORDER BY latest.registered_at DESC NULLS LAST,latest.id DESC LIMIT 1)
              )
            )
          ))
          AND NOT EXISTS (SELECT 1 FROM session_panel_control_events h
            WHERE h.event_id=e.id AND h.details->>'commandId'=$6)
        FOR UPDATE OF r, a, e
      ), changed AS (
        UPDATE session_panel_runtime r SET
          voting_states=jsonb_set(r.voting_states,'{__execution}',$4::jsonb),
          speech_requests_open=CASE WHEN $5 IN ('suspend','finish') THEN false ELSE r.speech_requests_open END,
          attendance_call_open=CASE WHEN $5='finish' THEN false ELSE r.attendance_call_open END,
          revision=r.revision+1,updated_by=$2,updated_at=clock_timestamp()
        FROM locked WHERE r.event_id=locked.event_id AND r.revision=locked.revision
        RETURNING r.event_id,r.revision
      ), agenda_changed AS (
        UPDATE session_agendas a SET status=CASE WHEN $5='start' THEN 'execucao' ELSE 'concluida' END,
          revision=a.revision+1,updated_at=clock_timestamp(),updated_by=$2
        FROM changed WHERE a.event_id=changed.event_id AND $5 IN ('start','finish') RETURNING a.*
      ), agenda_logged AS (
        INSERT INTO session_agenda_history(agenda_id,action,from_status,to_status,justification,snapshot,actor_id)
        SELECT a.id,'central_'||$5,$10,a.status,$7::jsonb->>'reason',to_jsonb(a),$2 FROM agenda_changed a
        RETURNING id
      ), event_changed AS (
        UPDATE events e SET status=CASE WHEN $5='finish' THEN 'Concluido' ELSE 'Andamento' END,
          updated_at=clock_timestamp()
        FROM changed WHERE e.id=changed.event_id AND $5 IN ('start','finish') RETURNING e.id
      ), logged AS (
        INSERT INTO session_panel_control_events(event_id,actor_id,action,revision,details)
        SELECT event_id,$2,'execution_'||$5,revision,$7::jsonb FROM changed RETURNING id
      )
      SELECT jsonb_build_object('applied',EXISTS(SELECT 1 FROM changed)) AS record
    `, [eventId, actor.id, command.expectedRevision, JSON.stringify(next), command.action, command.commandId,
      JSON.stringify({ commandId: command.commandId, request: command, reason: "reason" in command ? command.reason : null,
        kind: "kind" in command ? command.kind : null, step: executionSteps[current.execution.step].id, status: next.status }),
      current.control.agenda.revision, current.execution.step, current.control.agenda.status]);
    if (!json(rows[0]?.record)?.applied && !await this.wasApplied(eventId, actor, command)) {
      throw new SessionPanelConflictError("A sessão mudou ou o comando foi bloqueado. Atualize antes de continuar.");
    }
    return this.snapshot(eventId, actor);
  }

  private async wasApplied(eventId: number, actor: SessionPanelActor, command: ExecutionCommand) {
    const rows = await this.sql(`SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'actor',actor_id,'request',details->'request')),'[]'::jsonb) AS records
      FROM session_panel_control_events WHERE event_id=$1 AND details->>'commandId'=$2`, [eventId, command.commandId]);
    const previous = (json(rows[0]?.records) ?? [])[0];
    if (!previous) return false;
    if (previous.actor !== actor.id || JSON.stringify(previous.request, Object.keys(command).sort()) !== JSON.stringify(command, Object.keys(command).sort())) {
      throw new SessionPanelConflictError("Identificador de comando já utilizado com outros dados.");
    }
    return true;
  }
}
