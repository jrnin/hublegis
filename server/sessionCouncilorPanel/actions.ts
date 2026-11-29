import { randomUUID } from "node:crypto";
import { SessionSpeakers } from "./speakers";
import { SessionVoting } from "./voting";
import { SessionBallots } from "./ballots";
import { executionAllowsLiveSql } from "./executionGuards";
import {
  sessionPanelControlCommandSchema,
  sessionPanelSpeakerRequestSchema,
  sessionPanelVoteSchema,
  type SessionPanelControlCommand,
  type SessionPanelRuntime,
} from "../../shared/councilorPanel";
import {
  applySessionPanelCommand,
  SessionPanelConflictError,
  type PanelAgendaItem,
} from "./domain";
import {
  SessionPanelAccessError,
  SessionPanelRepository,
  type PanelSql,
  type SessionPanelActor,
} from "./repository";

const operatorAuthoritySql = `(
  actor.role = 'admin'
  OR (
    actor.role = 'councilor'
    AND actor.legislature_id = e.legislature_id
    AND EXISTS (
      SELECT 1 FROM board_members bm
      JOIN boards b ON b.id = bm.board_id
      WHERE bm.user_id = actor.id
        AND b.legislature_id = e.legislature_id
        AND e.event_date::date BETWEEN b.start_date AND b.end_date
    )
  )
)`;

function jsonRecord(row: any) {
  const record = row?.record;
  if (typeof record === "string") {
    try {
      return JSON.parse(record);
    } catch {
      return null;
    }
  }
  return record ?? null;
}

function actorFromUser(actor: SessionPanelActor) {
  if (!actor.isActive) throw new SessionPanelAccessError(401, "Conta local ativa necessária.");
}

function requireCouncilor(actor: SessionPanelActor) {
  actorFromUser(actor);
  if (actor.role !== "councilor" || !actor.legislatureId) {
    throw new SessionPanelAccessError(403, "Este recurso está disponível somente para vereadores vinculados a uma legislatura.");
  }
}

function commandRuntimeValues(runtime: SessionPanelRuntime) {
  return [
    runtime.currentItemId,
    runtime.attendanceCallOpen,
    runtime.speechRequestsOpen,
    runtime.activeSpeakerRequestId,
    runtime.activeVotingRound?.id ?? null,
    runtime.timerStartedAt,
    runtime.timerElapsedSeconds,
  ];
}

export class SessionPanelActions {
  constructor(
    private readonly sql: PanelSql,
    private readonly repository: SessionPanelRepository,
  ) {}

  private async ensureRuntime(eventId: number, actor: SessionPanelActor) {
    await this.sql(`
      INSERT INTO session_panel_runtime(event_id, updated_by)
      SELECT e.id, actor.id
      FROM events e
      JOIN session_agendas a ON a.event_id = e.id
      JOIN users actor ON actor.id = $2 AND actor.is_active = true
      WHERE e.id = $1
        AND e.category ILIKE 'Sessão%'
        AND e.event_date::date >= CURRENT_DATE
        AND a.revision > 0
        AND a.status = 'execucao'
        AND ${operatorAuthoritySql}
      ON CONFLICT(event_id) DO NOTHING
    `, [eventId, actor.id]);
  }

  async executeControl(eventId: number, actor: SessionPanelActor, rawCommand: unknown) {
    actorFromUser(actor);
    const command = sessionPanelControlCommandSchema.parse(rawCommand);
    await this.ensureRuntime(eventId, actor);
    if (command.action === "open_vote" || command.action === "close_vote") {
      await new SessionVoting(this.sql, this.repository).command(eventId, actor, command);
      return this.repository.control(eventId, actor);
    }
    if (["grant_speaker", "finish_speaker", "cancel_speaker"].includes(command.action)) {
      await new SessionSpeakers(this.sql, this.repository).command(eventId, actor, command);
      return this.repository.control(eventId, actor);
    }
    const current = await this.repository.control(eventId, actor);
    if (current.runtime.activeSpeakerRequestId && (command.action === "timer_start" || command.action === "timer_pause")) {
      await new SessionSpeakers(this.sql, this.repository).command(eventId, actor, {
        action: command.action === "timer_start" ? "start_speaker" : "pause_speaker",
        requestId: current.runtime.activeSpeakerRequestId,
        expectedRevision: command.expectedRevision,
      });
      return this.repository.control(eventId, actor);
    }
    if (current.agenda.status !== "execucao") {
      throw new SessionPanelConflictError("Inicie a execução da pauta antes de operar a sessão.");
    }

    const agendaItems: PanelAgendaItem[] = current.agenda.sections.flatMap((section: any) =>
      section.items.map((item: any) => ({ id: String(item.id), appreciationType: String(item.appreciationType) })),
    );
    if (command.action === "select_item" && current.runtime.execution) {
      const currentIndex = agendaItems.findIndex(item => item.id === current.runtime.currentItemId);
      const nextId = agendaItems[currentIndex + 1]?.id;
      if (command.itemId !== current.runtime.currentItemId && command.itemId !== nextId && !command.reason) {
        throw new SessionPanelConflictError("Informe a justificativa para inverter a ordem da pauta.");
      }
    }
    const nextRuntime = applySessionPanelCommand(
      current.runtime,
      command,
      agendaItems,
      current.speakers,
      new Date(),
    );

    switch (command.action) {
      case "grant_speaker":
      case "finish_speaker":
      case "cancel_speaker":
        await this.updateSpeaker(eventId, actor, command, nextRuntime);
        break;
      default:
        await this.updateRuntime(eventId, actor, command, nextRuntime);
    }
    return this.repository.control(eventId, actor);
  }

  private async updateRuntime(
    eventId: number,
    actor: SessionPanelActor,
    command: SessionPanelControlCommand,
    next: SessionPanelRuntime,
  ) {
    const [itemId, callOpen, speechOpen, speakerId, roundId, timerStartedAt, elapsed] = commandRuntimeValues(next);
    const rows = await this.sql(`
      WITH changed AS (
        UPDATE session_panel_runtime r
        SET current_item_id = $3,
            attendance_call_open = $4,
            speech_requests_open = $5,
            active_speaker_request_id = $6,
            active_voting_round_id = $7,
            timer_started_at = $8,
            timer_elapsed_seconds = $9,
            revision = r.revision + 1,
            updated_by = $10,
            updated_at = clock_timestamp()
        FROM events e
        JOIN session_agendas a ON a.event_id = e.id
        JOIN users actor ON actor.id = $10 AND actor.is_active = true
        WHERE r.event_id = $1
          AND e.id = r.event_id
          AND e.category ILIKE 'Sessão%'
          AND e.event_date::date >= CURRENT_DATE
          AND a.status = 'execucao'
          AND a.revision > 0
          AND r.revision = $2
          AND ${executionAllowsLiveSql()}
          AND ${operatorAuthoritySql}
          AND (
            $11::boolean = false OR $12::text IS NULL OR EXISTS (
              SELECT 1
              FROM jsonb_array_elements(a.sections) AS section(value),
                   jsonb_array_elements(section.value->'items') AS item(value)
              WHERE item.value->>'id' = $12
            )
          )
        RETURNING r.event_id, r.revision, r.current_item_id
      ),
      logged AS (
        INSERT INTO session_panel_control_events(event_id, actor_id, action, revision, details)
        SELECT event_id, $10, $13, revision, $14::jsonb
        FROM changed
        RETURNING id
      ),
      opened_attendance_call AS (
        INSERT INTO session_attendance_calls(id, event_id, call_type, status, opened_by)
        SELECT $15::uuid, event_id, 'initial', 'open', $10
        FROM changed
        WHERE $13 = 'open_call'
        RETURNING id
      ),
      closed_attendance_call AS (
        UPDATE session_attendance_calls c
        SET status = 'closed', closed_by = $10, closed_at = clock_timestamp()
        FROM changed
        WHERE c.event_id = changed.event_id AND c.status = 'open' AND $13 = 'close_call'
        RETURNING c.id
      )
      SELECT jsonb_build_object('eventId', changed.event_id, 'revision', changed.revision) AS record
      FROM changed
    `, [
      eventId,
      command.expectedRevision,
      itemId,
      callOpen,
      speechOpen,
      speakerId,
      roundId,
      timerStartedAt,
      elapsed,
      actor.id,
      command.action === "select_item",
      command.action === "select_item" ? command.itemId : null,
      command.action,
      JSON.stringify(command.action === "select_item" ? { itemId: command.itemId, reason: command.reason } : {}),
      randomUUID(),
    ]);
    if (!jsonRecord(rows[0])) throw new SessionPanelConflictError("A sessão foi alterada ou não está mais autorizada. Atualize e tente novamente.");
  }

  private async updateSpeaker(
    eventId: number,
    actor: SessionPanelActor,
    command: Extract<SessionPanelControlCommand, { action: "grant_speaker" | "finish_speaker" | "cancel_speaker" }>,
    next: SessionPanelRuntime,
  ) {
    const [itemId, callOpen, speechOpen, speakerId, roundId, timerStartedAt, elapsed] = commandRuntimeValues(next);
    const candidateStatus = command.action === "grant_speaker" || command.action === "cancel_speaker"
      ? "requested"
      : "speaking";
    const rows = await this.sql(`
      WITH locked AS MATERIALIZED (
        SELECT r.event_id, r.revision, r.speech_requests_open,
          r.active_speaker_request_id, r.current_item_id
        FROM session_panel_runtime r
        JOIN events e ON e.id = r.event_id
        JOIN session_agendas a ON a.event_id = e.id
        JOIN users actor ON actor.id = $10 AND actor.is_active = true
        WHERE r.event_id = $1
          AND r.revision = $2
          AND ${executionAllowsLiveSql()}
          AND a.status = 'execucao'
          AND a.revision > 0
          AND e.category ILIKE 'Sessão%'
          AND e.event_date::date >= CURRENT_DATE
          AND ${operatorAuthoritySql}
          AND (
            ($11 = 'grant_speaker' AND r.speech_requests_open = true AND r.active_speaker_request_id IS NULL)
            OR ($11 = 'finish_speaker' AND r.active_speaker_request_id = $3)
            OR ($11 = 'cancel_speaker')
          )
        FOR UPDATE OF r
      ),
      candidate AS MATERIALIZED (
        SELECT sr.id, sr.event_id
        FROM session_panel_speaker_requests sr
        JOIN locked ON locked.event_id = sr.event_id
        WHERE sr.id = $3 AND sr.status = $12
          AND ($11 <> 'finish_speaker' OR locked.active_speaker_request_id = sr.id)
          AND ($11 <> 'grant_speaker' OR sr.item_id IS NOT DISTINCT FROM locked.current_item_id)
        FOR UPDATE OF sr
      ),
      changed AS (
        UPDATE session_panel_runtime r
        SET current_item_id = $4,
            attendance_call_open = $5,
            speech_requests_open = $6,
            active_speaker_request_id = $7,
            active_voting_round_id = $8,
            timer_started_at = $9,
            timer_elapsed_seconds = $13,
            revision = r.revision + 1,
            updated_by = $10,
            updated_at = clock_timestamp()
        FROM locked JOIN candidate ON candidate.event_id = locked.event_id
        WHERE r.event_id = locked.event_id AND r.revision = locked.revision
        RETURNING r.event_id, r.revision
      ),
      speaker_changed AS (
        UPDATE session_panel_speaker_requests sr
        SET status = CASE
              WHEN $11 = 'grant_speaker' THEN 'speaking'
              WHEN $11 = 'finish_speaker' THEN 'finished'
              ELSE 'cancelled'
            END,
            handled_by = $10,
            handled_at = clock_timestamp()
        FROM candidate JOIN changed ON changed.event_id = candidate.event_id
        WHERE sr.id = candidate.id
        RETURNING sr.id, sr.event_id, sr.status
      ),
      logged AS (
        INSERT INTO session_panel_control_events(event_id, actor_id, action, revision, details)
        SELECT speaker_changed.event_id, $10, $11, changed.revision,
          jsonb_build_object('requestId', speaker_changed.id)
        FROM speaker_changed JOIN changed ON changed.event_id = speaker_changed.event_id
        RETURNING id
      )
      SELECT jsonb_build_object('id', id, 'eventId', event_id, 'status', status) AS record
      FROM speaker_changed
    `, [
      eventId,
      command.expectedRevision,
      command.requestId,
      itemId,
      callOpen,
      speechOpen,
      speakerId,
      roundId,
      timerStartedAt,
      actor.id,
      command.action,
      candidateStatus,
      elapsed,
    ]);
    if (!jsonRecord(rows[0])) throw new SessionPanelConflictError("A solicitação de fala mudou ou não está mais disponível.");
  }

  async confirmPresence(eventId: number, actor: SessionPanelActor) {
    requireCouncilor(actor);
    const rows = await this.sql(`
      WITH eligible AS MATERIALIZED (
        SELECT r.event_id
        FROM session_panel_runtime r
        JOIN events e ON e.id = r.event_id
        JOIN session_agendas a ON a.event_id = e.id
        JOIN users actor ON actor.id = $2 AND actor.is_active = true
          AND actor.role = 'councilor' AND actor.legislature_id = e.legislature_id
        WHERE r.event_id = $1
          AND r.attendance_call_open = true
          AND ${executionAllowsLiveSql()}
          AND e.category ILIKE 'Sessão%'
          AND e.event_date::date >= CURRENT_DATE
          AND a.status = 'execucao'
          AND a.revision > 0
        FOR UPDATE OF r
      ),
      existing AS MATERIALIZED (
        SELECT ea.id, ea.status, ea.registered_at
        FROM session_panel_attendance_confirmations confirmation
        JOIN eligible ON eligible.event_id = confirmation.event_id
        JOIN LATERAL (
          SELECT attendance.id, attendance.status, attendance.registered_at
          FROM event_attendance attendance
          WHERE attendance.event_id = confirmation.event_id
            AND attendance.user_id = confirmation.user_id
            AND attendance.registered_by = confirmation.user_id
          ORDER BY attendance.registered_at DESC NULLS LAST, attendance.id DESC
          LIMIT 1
        ) ea ON true
        WHERE confirmation.user_id = $2
        LIMIT 1
      ),
      confirmation AS (
        INSERT INTO session_panel_attendance_confirmations(event_id, user_id)
        SELECT eligible.event_id, $2
        FROM eligible
        WHERE NOT EXISTS (SELECT 1 FROM existing)
        ON CONFLICT(event_id, user_id) DO NOTHING
        RETURNING event_id, user_id, confirmed_at
      ),
      inserted AS (
        INSERT INTO event_attendance(event_id, user_id, status, registered_by, registered_at)
        SELECT event_id, user_id, 'Presente', user_id, confirmed_at
        FROM confirmation
        RETURNING id, event_id, user_id, status, registered_at
      ),
      attendance_movement AS (
        INSERT INTO session_attendance_movements(
          id, event_id, call_id, user_id, movement_type, source, actor_id, occurred_at
        )
        SELECT $3::uuid, inserted.event_id,
          (SELECT call.id FROM session_attendance_calls call
           WHERE call.event_id = inserted.event_id AND call.status = 'open'
           ORDER BY call.opened_at DESC LIMIT 1),
          inserted.user_id, 'present', 'self', inserted.user_id, inserted.registered_at
        FROM inserted
        RETURNING id
      )
      SELECT jsonb_build_object('id', id, 'status', status, 'registeredAt', registered_at::text) AS record
      FROM inserted
      UNION ALL
      SELECT jsonb_build_object('id', id, 'status', status, 'registeredAt', registered_at::text) AS record
      FROM existing
    `, [eventId, actor.id, randomUUID()]);
    const record = jsonRecord(rows[0]);
    if (!record) {
      const prior = await this.ownAttendance(eventId, actor.id);
      if (prior?.status === "Presente") return prior;
      throw new SessionPanelConflictError("A chamada está fechada ou a sessão não está em execução.");
    }
    if (record.status !== "Presente") {
      throw new SessionPanelConflictError("A presença já foi lançada como ausente. Peça a correção à Secretaria.");
    }
    return record;
  }

  private async ownAttendance(eventId: number, userId: string) {
    const rows = await this.sql(`
      SELECT jsonb_build_object(
        'id', id, 'status', status, 'registeredAt', registered_at::text
      ) AS record
      FROM event_attendance
      WHERE event_id = $1 AND user_id = $2
      ORDER BY registered_at DESC NULLS LAST, id DESC
      LIMIT 1
    `, [eventId, userId]);
    return jsonRecord(rows[0]);
  }

  async requestSpeaker(eventId: number, actor: SessionPanelActor, rawRequest: unknown) {
    requireCouncilor(actor);
    const { requestId, context } = sessionPanelSpeakerRequestSchema.parse(rawRequest);
    const rows = await this.sql(`
      WITH eligible AS MATERIALIZED (
        SELECT r.event_id, r.current_item_id
        FROM session_panel_runtime r
        JOIN events e ON e.id = r.event_id
        JOIN session_agendas a ON a.event_id = e.id
        JOIN users actor ON actor.id = $3 AND actor.is_active = true
          AND actor.role = 'councilor' AND actor.legislature_id = e.legislature_id
        WHERE r.event_id = $1
          AND r.speech_requests_open = true
          AND ${executionAllowsLiveSql()}
          AND a.status = 'execucao'
          AND a.revision > 0
          AND e.category ILIKE 'Sessão%'
          AND e.event_date::date >= CURRENT_DATE
          AND e.status IN ('Aberto', 'Andamento')
        FOR UPDATE OF r
      ),
      inserted AS (
        INSERT INTO session_panel_speaker_requests(id, event_id, user_id, item_id, status, speech_state)
        SELECT $2, eligible.event_id, $3, eligible.current_item_id, 'requested',
          jsonb_build_object('context', $4::text, 'durationSeconds', 300)
        FROM eligible
        ON CONFLICT DO NOTHING
        RETURNING id, event_id, user_id, item_id, status, requested_at
      ),
      existing AS (
        SELECT sr.id, sr.event_id, sr.user_id, sr.item_id, sr.status, sr.requested_at
        FROM session_panel_speaker_requests sr
        WHERE sr.id = $2 AND sr.user_id = $3 AND sr.event_id = $1
      )
      SELECT jsonb_build_object(
        'id', id, 'eventId', event_id, 'itemId', item_id,
        'status', status, 'requestedAt', requested_at::text
      ) AS record FROM inserted
      UNION ALL
      SELECT jsonb_build_object(
        'id', id, 'eventId', event_id, 'itemId', item_id,
        'status', status, 'requestedAt', requested_at::text
      ) AS record FROM existing
    `, [eventId, requestId, actor.id, context]);
    const record = jsonRecord(rows[0]);
    if (record) return record;
    throw new SessionPanelConflictError("As solicitações de palavra estão fechadas ou já existe uma solicitação ativa.");
  }

  async speechRequestReceipt(eventId: number, requestId: string, actor: SessionPanelActor) {
    requireCouncilor(actor);
    const rows = await this.sql(`
      SELECT jsonb_build_object(
        'id', id, 'eventId', event_id, 'itemId', item_id,
        'status', status, 'requestedAt', requested_at::text
      ) AS record
      FROM session_panel_speaker_requests
      WHERE id = $1 AND event_id = $2 AND user_id = $3
    `, [requestId, eventId, actor.id]);
    return jsonRecord(rows[0]);
  }

  async castVote(eventId: number, actor: SessionPanelActor, rawVote: unknown) {
    return new SessionBallots(this.sql, this.repository).submit(eventId, actor, rawVote);
  }

  async voteReceipt(requestId: string, eventId: number, actor: SessionPanelActor) {
    return new SessionBallots(this.sql, this.repository).receipt(eventId, actor, requestId);
  }
}
