import { randomUUID } from "node:crypto";
import { executionAllowsLiveSql } from "./executionGuards";
import { speakerCommandSchema, type SpeakerCommand, type SpeakerRecord, type SpeakerState } from "../../shared/sessionSpeakers";
import { SessionPanelConflictError } from "./domain";
import { SessionPanelAccessError, SessionPanelRepository, type PanelSql, type SessionPanelActor } from "./repository";

export function reduceSpeech(
  record: SpeakerRecord,
  command: SpeakerCommand,
  runtime: { activeSpeakerRequestId: string | null; timerStartedAt: string | null; timerElapsedSeconds: number },
  now: Date,
) {
  const state: SpeakerState = { durationSeconds: 300, context: "discussao", ...record.state };
  let status = record.status;
  let active = runtime.activeSpeakerRequestId;
  let started = runtime.timerStartedAt;
  let elapsed = runtime.timerElapsedSeconds;
  const activeSpeech = () => {
    if (status !== "speaking" || active !== record.id) throw new SessionPanelConflictError("Esta fala não está ativa.");
  };
  const pause = () => {
    elapsed += started ? Math.max(0, Math.floor((now.getTime() - Date.parse(started)) / 1000)) : 0;
    started = null;
  };
  switch (command.action) {
    case "grant_speaker":
      if (status !== "requested" || active) throw new SessionPanelConflictError("Já existe uma fala ativa ou a inscrição não está aguardando.");
      status = "speaking"; active = record.id; started = null; elapsed = 0;
      state.grantedAt = now.toISOString();
      break;
    case "start_speaker":
      activeSpeech();
      if (started) throw new SessionPanelConflictError("O cronômetro já está em andamento.");
      started = now.toISOString(); state.startedAt ??= started;
      break;
    case "pause_speaker":
      activeSpeech();
      if (!started) throw new SessionPanelConflictError("O cronômetro já está pausado.");
      pause();
      break;
    case "extend_speaker":
      activeSpeech();
      state.durationSeconds = Math.min(86400, state.durationSeconds! + command.seconds);
      break;
    case "finish_speaker":
      activeSpeech(); pause(); status = "finished"; active = null; state.finishedAt = now.toISOString();
      state.elapsedSeconds = elapsed;
      break;
    case "cancel_speaker":
      if (!["requested", "speaking"].includes(status)) throw new SessionPanelConflictError("A inscrição já foi encerrada.");
      if (status === "speaking") { activeSpeech(); pause(); active = null; state.elapsedSeconds = elapsed; }
      status = "cancelled"; state.finishedAt = now.toISOString();
      break;
    case "configure_speaker":
      if (status !== "requested") throw new SessionPanelConflictError("Configure a fala antes de conceder a palavra.");
      state.context = command.context; state.durationSeconds = command.durationSeconds;
      break;
    case "speaker_occurrence":
      break;
  }
  return { state, status, active, started, elapsed };
}

// Every write rechecks authority, session state and revision in the same atomic statement.
export const speakerAuthoritySql = `(
  actor.role = 'admin' OR (actor.role = 'councilor'
  AND actor.legislature_id = e.legislature_id AND EXISTS (
    SELECT 1 FROM board_members bm JOIN boards b ON b.id = bm.board_id
    WHERE bm.user_id = actor.id AND b.legislature_id = e.legislature_id
      AND e.event_date::date BETWEEN b.start_date AND b.end_date
  )))`;

export class SessionSpeakers {
  constructor(private sql: PanelSql, private repository: SessionPanelRepository) {}

  async snapshot(eventId: number, actor: SessionPanelActor) {
    const control = await this.repository.control(eventId, actor, true);
    const [rows, councilorRows] = await Promise.all([
      this.sql(`
      SELECT jsonb_build_object(
        'requests', COALESCE((SELECT jsonb_agg(jsonb_build_object(
          'id', sr.id, 'name', u.name, 'photo', u.profile_image_url,
          'itemId', sr.item_id, 'status', sr.status, 'requestedAt', sr.requested_at::text,
          'state', sr.speech_state
        ) ORDER BY COALESCE((sr.speech_state->>'queueOrder')::numeric, EXTRACT(EPOCH FROM sr.requested_at)), sr.requested_at, sr.id)
        FROM session_panel_speaker_requests sr JOIN users u ON u.id = sr.user_id
        WHERE sr.event_id = $1), '[]'::jsonb),
        'history', COALESCE((SELECT jsonb_agg(h ORDER BY h.created_at, h.id) FROM (
          SELECT ce.id, ce.action, ce.details, ce.created_at, u.name AS operator
          FROM session_panel_control_events ce JOIN users u ON u.id = ce.actor_id
          WHERE ce.event_id = $1 AND (ce.action LIKE '%speaker%' OR ce.action IN ('open_speech','close_speech'))
        ) h), '[]'::jsonb)
      ) AS record
    `, [eventId]),
      actor.role === "admin"
        ? this.sql(`
          SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'id', c.id, 'name', c.name, 'photo', c.profile_image_url
          ) ORDER BY c.name, c.id), '[]'::jsonb) AS records
          FROM events e
          JOIN users c ON c.legislature_id = e.legislature_id
          WHERE e.id = $1 AND c.role = 'councilor' AND c.is_active = true
        `, [eventId])
        : Promise.resolve([]),
    ]);
    const raw = rows[0]?.record;
    if (!raw) throw new Error("O banco não confirmou a consulta dos oradores.");
    const rawCouncilors = councilorRows[0]?.records;
    const eligibleCouncilors = typeof rawCouncilors === "string" ? JSON.parse(rawCouncilors) : rawCouncilors ?? [];
    let recordingsAvailable = true;
    let recordingRows: any[] = [];
    try {
      recordingRows = await this.sql(`
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'requestId', speaker_request_id, 'id', id, 'fileName', file_name,
          'mimeType', mime_type, 'bytes', bytes, 'createdAt', created_at::text
        ) ORDER BY created_at, id), '[]'::jsonb) AS records
        FROM session_speaker_recordings WHERE event_id = $1
      `, [eventId]);
    } catch (error: any) {
      if (error?.code !== "42P01") throw error;
      recordingsAvailable = false;
    }
    const recordingValue = recordingRows[0]?.records;
    const recordingRecords = recordingsAvailable
      ? typeof recordingValue === "string" ? JSON.parse(recordingValue) : Array.isArray(recordingValue) ? recordingValue : []
      : [];
    const recordingByRequest = new Map(recordingRecords.map((recording: any) => [recording.requestId, {
      id: recording.id, fileName: recording.fileName, mimeType: recording.mimeType,
      bytes: recording.bytes, createdAt: recording.createdAt,
    }]));
    const session = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
      ...control,
      ...session,
      requests: session.requests.map((request: any) => ({
        ...request,
        recording: recordingByRequest.get(request.id) ?? null,
      })),
      eligibleCouncilors,
      recordingsAvailable,
      serverTime: new Date().toISOString(),
    };
  }

  async command(eventId: number, actor: SessionPanelActor, input: unknown) {
    const command = speakerCommandSchema.parse(input);
    const current = await this.snapshot(eventId, actor);
    if (!current.event.isActionable || current.agenda.status !== "execucao") {
      throw new SessionPanelConflictError("A sessão não permite ações ao vivo.");
    }
    if (command.expectedRevision !== current.runtime.revision) throw new SessionPanelConflictError("A sessão mudou. Atualize o painel.");
    if (command.action === "assign_speaker") {
      if (actor.role !== "admin") throw new SessionPanelAccessError(403, "Somente o administrador pode atribuir a palavra diretamente.");
      if (current.runtime.activeSpeakerRequestId) throw new SessionPanelConflictError("Já há um vereador com a palavra.");
      const requestId = randomUUID();
      const rows = await this.sql(`
        WITH locked AS MATERIALIZED (
          SELECT r.event_id, r.revision, r.current_item_id
          FROM session_panel_runtime r
          JOIN events e ON e.id = r.event_id
          JOIN session_agendas a ON a.event_id = e.id
          JOIN users actor ON actor.id = $2 AND actor.is_active = true AND actor.role = 'admin'
          JOIN users councilor ON councilor.id = $4 AND councilor.role = 'councilor'
            AND councilor.is_active = true AND councilor.legislature_id = e.legislature_id
          WHERE r.event_id = $1 AND r.revision = $3 AND r.active_speaker_request_id IS NULL
            AND a.status = 'execucao' AND a.revision > 0
            AND ${executionAllowsLiveSql()}
            AND e.category ILIKE 'Sessão%' AND e.event_date::date >= CURRENT_DATE
            AND e.status IN ('Aberto', 'Andamento')
            AND COALESCE(r.voting_states->r.current_item_id->>'phase', 'waiting') <> 'open'
            AND NOT EXISTS (
              SELECT 1 FROM session_panel_speaker_requests active
              WHERE active.event_id = r.event_id AND active.status = 'speaking'
            )
          FOR UPDATE OF r
        ), promoted AS (
          UPDATE session_panel_speaker_requests sr
          SET status = 'speaking',
              item_id = locked.current_item_id,
              speech_state = COALESCE(sr.speech_state, '{}'::jsonb) || jsonb_build_object(
                'context', $6::text, 'durationSeconds', $7::integer, 'grantedAt', clock_timestamp()
              ),
              handled_by = $2, handled_at = clock_timestamp()
          FROM locked
          WHERE sr.event_id = locked.event_id AND sr.user_id = $4 AND sr.status = 'requested'
          RETURNING sr.id, sr.event_id
        ), inserted AS (
          INSERT INTO session_panel_speaker_requests(
            id, event_id, user_id, item_id, status, speech_state, handled_by, handled_at
          )
          SELECT $5::uuid, locked.event_id, $4, locked.current_item_id, 'speaking',
            jsonb_build_object(
              'context', $6::text, 'durationSeconds', $7::integer, 'grantedAt', clock_timestamp()
            ), $2, clock_timestamp()
          FROM locked
          WHERE NOT EXISTS (SELECT 1 FROM promoted)
          RETURNING id, event_id
        ), target AS (
          SELECT id, event_id FROM promoted
          UNION ALL
          SELECT id, event_id FROM inserted
        ), changed AS (
          UPDATE session_panel_runtime r
          SET revision = r.revision + 1, active_speaker_request_id = target.id,
              timer_started_at = NULL, timer_elapsed_seconds = 0,
              updated_by = $2, updated_at = clock_timestamp()
          FROM target
          WHERE r.event_id = target.event_id AND r.revision = $3
          RETURNING r.event_id, r.revision, r.active_speaker_request_id
        ), logged AS (
          INSERT INTO session_panel_control_events(event_id, actor_id, action, revision, details)
          SELECT event_id, $2, 'assign_speaker', revision,
            jsonb_build_object(
              'requestId', active_speaker_request_id, 'councilorId', $4,
              'context', $6, 'durationSeconds', $7, 'direct', true
            )
          FROM changed
          RETURNING id
        )
        SELECT active_speaker_request_id FROM changed
      `, [eventId, actor.id, command.expectedRevision, command.councilorId, requestId, command.context, command.durationSeconds]);
      if (!rows[0]?.active_speaker_request_id) {
        throw new SessionPanelConflictError("Não foi possível atribuir a palavra. Confira a sessão, o vereador e a votação em andamento.");
      }
      return this.snapshot(eventId, actor);
    }
    const requests = current.requests as SpeakerRecord[];
    let changes: Array<{ id: string; status: string; state: SpeakerState }>;
    let next = { active: current.runtime.activeSpeakerRequestId, started: current.runtime.timerStartedAt, elapsed: current.runtime.timerElapsedSeconds };
    if (command.action === "reorder_speakers") {
      const queued = requests.filter(r => r.status === "requested");
      if (new Set(command.requestIds).size !== queued.length || command.requestIds.length !== queued.length ||
        command.requestIds.some(id => !queued.some(r => r.id === id))) throw new SessionPanelConflictError("A fila mudou. Atualize antes de ordenar.");
      changes = command.requestIds.map((id, i) => {
        const r = queued.find(r => r.id === id)!;
        return { id, status: r.status, state: { ...r.state, queueOrder: i } };
      });
    } else {
      const request = requests.find(r => r.id === command.requestId);
      if (!request) throw new SessionPanelConflictError("Inscrição não encontrada nesta sessão.");
      if (command.action === "grant_speaker" && (!current.runtime.speechRequestsOpen || request.itemId !== current.runtime.currentItemId)) {
        throw new SessionPanelConflictError("Abra as inscrições e selecione a matéria da solicitação antes de conceder a palavra.");
      }
      const result = reduceSpeech(request, command, current.runtime, new Date());
      next = result;
      changes = [{ id: request.id, status: result.status, state: result.state }];
    }
    const result = await this.sql(`
      WITH locked AS MATERIALIZED (
        SELECT r.event_id, r.revision FROM session_panel_runtime r
        JOIN events e ON e.id = r.event_id JOIN session_agendas a ON a.event_id = e.id
        JOIN users actor ON actor.id = $2 AND actor.is_active = true
        WHERE r.event_id = $1 AND r.revision = $3 AND a.status = 'execucao' AND a.revision > 0
          AND ${executionAllowsLiveSql()}
          AND e.category ILIKE 'Sessão%' AND e.event_date::date >= CURRENT_DATE
          AND e.status IN ('Aberto', 'Andamento')
          AND ${speakerAuthoritySql}
          AND ($8 <> 'grant_speaker' OR COALESCE(r.voting_states->r.current_item_id->>'phase', 'waiting') <> 'open')
        FOR UPDATE OF r
      ), changed AS (
        UPDATE session_panel_runtime r SET revision = r.revision + 1,
          active_speaker_request_id = NULLIF($5::text, '')::uuid, timer_started_at = NULLIF($6::text, '')::timestamptz,
          timer_elapsed_seconds = $7, updated_by = $2, updated_at = clock_timestamp()
        FROM locked WHERE r.event_id = locked.event_id AND r.revision = locked.revision
        RETURNING r.event_id, r.revision
      ), updated AS (
        UPDATE session_panel_speaker_requests sr SET status = x.status, speech_state = x.state,
          handled_by = $2, handled_at = clock_timestamp()
        FROM changed, jsonb_to_recordset($4::jsonb) AS x(id uuid, status text, state jsonb)
        WHERE sr.event_id = changed.event_id AND sr.id = x.id RETURNING sr.id
      ), logged AS (
        INSERT INTO session_panel_control_events(event_id, actor_id, action, revision, details)
        SELECT event_id, $2, $8, revision, $9::jsonb FROM changed RETURNING id
      ) SELECT jsonb_build_object('revision', revision) AS record FROM changed
    `, [eventId, actor.id, command.expectedRevision, JSON.stringify(changes), next.active, next.started, next.elapsed, command.action, JSON.stringify({ ...command, changes })]);
    if (!result[0]?.record) throw new SessionPanelConflictError("A sessão mudou ou sua autorização não é mais válida.");
    return this.snapshot(eventId, actor);
  }

  async withdraw(eventId: number, actor: SessionPanelActor, id: string) {
    if (!actor.isActive || actor.role !== "councilor") throw new SessionPanelAccessError(403, "Somente o vereador pode retirar a própria inscrição.");
    const result = await this.sql(`
      WITH locked AS MATERIALIZED (
        SELECT r.event_id, r.revision FROM session_panel_runtime r JOIN events e ON e.id = r.event_id
        JOIN session_agendas a ON a.event_id = e.id
        JOIN users actor ON actor.id = $2 AND actor.is_active = true AND actor.role = 'councilor'
          AND actor.legislature_id = e.legislature_id
        WHERE r.event_id = $1 AND a.status = 'execucao' AND e.event_date::date >= CURRENT_DATE
          AND ${executionAllowsLiveSql()}
          AND e.status IN ('Aberto', 'Andamento')
        FOR UPDATE OF r
      ), withdrawn AS (
        UPDATE session_panel_speaker_requests sr SET status = 'cancelled', handled_by = $2, handled_at = clock_timestamp()
        FROM locked WHERE sr.event_id = locked.event_id AND sr.id = $3::uuid AND sr.user_id = $2 AND sr.status = 'requested'
        RETURNING sr.id, sr.event_id
      ), changed AS (
        UPDATE session_panel_runtime r SET revision = r.revision + 1, updated_by = $2, updated_at = clock_timestamp()
        FROM withdrawn WHERE r.event_id = withdrawn.event_id RETURNING r.event_id, r.revision
      ), logged AS (
        INSERT INTO session_panel_control_events(event_id, actor_id, action, revision, details)
        SELECT event_id, $2, 'withdraw_speaker', revision, jsonb_build_object('requestId', $3::text) FROM changed RETURNING id
      ) SELECT id FROM withdrawn
    `, [eventId, actor.id, id]);
    if (!result[0]?.id) throw new SessionPanelConflictError("A inscrição não pode mais ser retirada.");
    return { withdrawn: true };
  }
}
