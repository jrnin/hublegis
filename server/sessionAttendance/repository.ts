import type { PanelSql, SessionPanelActor } from "../sessionCouncilorPanel/repository";
import type { SessionAttendanceCallType, SessionAttendanceMovementType } from "../../shared/sessionAttendance";
import { randomUUID } from "node:crypto";
import { executionAllowsEventSql, executionAllowsLiveSql } from "../sessionCouncilorPanel/executionGuards";

export class SessionAttendanceAccessError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "SessionAttendanceAccessError";
  }
}

export class SessionAttendanceConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SessionAttendanceConflictError";
  }
}

function readJson<T>(value: unknown, fallback: T): T {
  if (typeof value === "string") {
    try { return JSON.parse(value) as T; } catch { return fallback; }
  }
  return (value ?? fallback) as T;
}

function readRows<T>(value: unknown, fallback: T[] = []): T[] {
  const parsed = readJson<unknown>(value, fallback);
  return Array.isArray(parsed) ? parsed as T[] : fallback;
}

const sessionDateAuthority = `(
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
  OR EXISTS (
    SELECT 1 FROM session_attendance_operators sao
    WHERE sao.event_id = e.id AND sao.user_id = actor.id AND sao.revoked_at IS NULL
  )
)`;

export class SessionAttendanceRepository {
  constructor(private readonly sql: PanelSql) {}

  private async requireActor(actor: SessionPanelActor) {
    if (!actor.isActive || !actor.id) {
      throw new SessionAttendanceAccessError(401, "Conta local ativa necessária.");
    }
  }

  async canManage(eventId: number, actor: SessionPanelActor) {
    await this.requireActor(actor);
    const rows = await this.sql(`
      SELECT EXISTS(
        SELECT 1
        FROM events e
        JOIN users actor ON actor.id = $2 AND actor.is_active = true
        WHERE e.id = $1 AND e.category ILIKE 'Sessão%'
          AND ${sessionDateAuthority}
      ) AS allowed
    `, [eventId, actor.id]);
    return rows[0]?.allowed === true || rows[0]?.allowed === "true";
  }

  async requireManager(eventId: number, actor: SessionPanelActor, requireActionable = false) {
    await this.requireActor(actor);
    const rows = await this.sql(`
      SELECT EXISTS(
        SELECT 1
        FROM events e
        JOIN users actor ON actor.id = $2 AND actor.is_active = true
        WHERE e.id = $1 AND e.category ILIKE 'Sessão%'
          AND ${sessionDateAuthority}
          ${requireActionable ? `AND e.event_date::date >= CURRENT_DATE AND lower(e.status) NOT IN ('cancelado', 'concluido', 'concluído') AND ${executionAllowsEventSql()}` : ""}
      ) AS allowed
    `, [eventId, actor.id]);
    if (!(rows[0]?.allowed === true || rows[0]?.allowed === "true")) {
      throw new SessionAttendanceAccessError(403, requireActionable
        ? "Ação restrita a uma sessão vigente e a um operador autorizado."
        : "Sessão não encontrada ou acesso não autorizado.");
    }
  }

  async sessions(actor: SessionPanelActor) {
    await this.requireActor(actor);
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', e.id, 'eventNumber', e.event_number, 'eventDate', e.event_date::text,
        'eventTime', e.event_time, 'category', e.category, 'status', e.status,
        'legislatureId', e.legislature_id, 'isActionable', e.event_date::date >= CURRENT_DATE
      ) ORDER BY e.event_date DESC, e.event_number DESC), '[]'::jsonb) AS records
      FROM events e
      JOIN users actor ON actor.id = $1 AND actor.is_active = true
      WHERE e.category ILIKE 'Sessão%'
        AND (
          actor.role = 'admin'
          OR EXISTS (
            SELECT 1 FROM board_members bm JOIN boards b ON b.id = bm.board_id
            WHERE bm.user_id = actor.id AND b.legislature_id = e.legislature_id
              AND e.event_date::date BETWEEN b.start_date AND b.end_date
          )
          OR EXISTS (
            SELECT 1 FROM session_attendance_operators sao
            WHERE sao.event_id = e.id AND sao.user_id = actor.id AND sao.revoked_at IS NULL
          )
        )
    `, [actor.id]);
    return readRows(rows[0]?.records);
  }

  async control(eventId: number, actor: SessionPanelActor) {
    await this.requireManager(eventId, actor);
    const eventRows = await this.sql(`
      SELECT e.id, e.event_number AS "eventNumber", e.event_date::text AS "eventDate",
             e.event_time AS "eventTime", e.category, e.status, e.legislature_id AS "legislatureId",
             (e.event_date::date >= CURRENT_DATE AND e.status <> 'Cancelado') AS "isActionable"
      FROM events e
      WHERE e.id = $1 AND e.category ILIKE 'Sessão%'
    `, [eventId]);
    const event = eventRows[0];
    if (!event) throw new SessionAttendanceAccessError(404, "Sessão não encontrada.");

    const [rosterRows, callsRows, justificationRows, operatorRows, historyRows, quorumRows] = await Promise.all([
      this.sql(`
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'userId', u.id, 'name', u.name, 'photoUrl', u.profile_image_url,
          'party', u.partido, 'legislatureId', u.legislature_id,
          'currentStatus', latest.movement_type, 'registeredAt', latest.occurred_at::text,
          'source', latest.source, 'lastActorName', actor.name,
          'isOperator', EXISTS(
            SELECT 1 FROM session_attendance_operators sao
            WHERE sao.event_id = $1 AND sao.user_id = u.id AND sao.revoked_at IS NULL
          )
        ) ORDER BY u.name), '[]'::jsonb) AS records
        FROM events e
        JOIN legislatures l ON l.id = e.legislature_id
        JOIN users u ON u.role = 'councilor' AND u.is_active = true
          AND u.legislature_id = e.legislature_id
          AND e.event_date::date BETWEEN l.start_date AND l.end_date
        LEFT JOIN LATERAL (
          SELECT m.* FROM session_attendance_movements m
          WHERE m.event_id = e.id AND m.user_id = u.id
            AND NOT EXISTS (
              SELECT 1 FROM session_attendance_movements correction
              WHERE correction.corrects_movement_id = m.id
            )
          ORDER BY m.occurred_at DESC, m.created_at DESC, m.id DESC
          LIMIT 1
        ) latest ON true
        LEFT JOIN users actor ON actor.id = latest.actor_id
        WHERE e.id = $1
      `, [eventId]),
      this.sql(`
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'id', c.id, 'callType', c.call_type, 'status', c.status,
          'openedAt', c.opened_at::text, 'closedAt', c.closed_at::text,
          'openedByName', opener.name, 'closedByName', closer.name
        ) ORDER BY c.opened_at DESC, c.id DESC), '[]'::jsonb) AS records
        FROM session_attendance_calls c
        JOIN users opener ON opener.id = c.opened_by
        LEFT JOIN users closer ON closer.id = c.closed_by
        WHERE c.event_id = $1
      `, [eventId]),
      this.sql(`
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'id', j.id, 'userId', j.user_id, 'name', u.name, 'reason', j.reason,
          'deadlineAt', j.deadline_at::text, 'status', j.status, 'createdAt', j.created_at::text,
          'decidedAt', j.decided_at::text, 'decisionReason', j.decision_reason,
          'hasAttachment', j.file_path IS NOT NULL, 'fileName', j.file_name
        ) ORDER BY CASE WHEN j.status = 'pending' THEN 0 ELSE 1 END, j.created_at DESC), '[]'::jsonb) AS records
        FROM session_attendance_justifications j
        JOIN users u ON u.id = j.user_id
        WHERE j.event_id = $1
      `, [eventId]),
      this.sql(`
        SELECT COALESCE(jsonb_agg(jsonb_build_object('userId', u.id, 'name', u.name)
          ORDER BY u.name), '[]'::jsonb) AS records
        FROM session_attendance_operators o
        JOIN users u ON u.id = o.user_id AND u.is_active = true
        WHERE o.event_id = $1 AND o.revoked_at IS NULL
      `, [eventId]),
      this.sql(`
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'id', m.id, 'userId', m.user_id, 'name', u.name,
          'movementType', m.movement_type, 'source', m.source,
          'occurredAt', m.occurred_at::text, 'actorName', actor.name,
          'reason', m.reason, 'correctsMovementId', m.corrects_movement_id
        ) ORDER BY m.occurred_at DESC, m.created_at DESC, m.id DESC), '[]'::jsonb) AS records
        FROM session_attendance_movements m
        JOIN users u ON u.id = m.user_id
        JOIN users actor ON actor.id = m.actor_id
        WHERE m.event_id = $1
      `, [eventId]),
      this.sql(`
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'minimum', minimum, 'rule', rule, 'basis', basis
        )), '[]'::jsonb) AS records
        FROM session_attendance_quorums
        WHERE event_id = $1
      `, [eventId]),
    ]);

    const roster = readRows<any>(rosterRows[0]?.records);
    const calls = readRows<any>(callsRows[0]?.records);
    const currentCall = calls.find((call) => call.status === "open") ?? null;
    const present = roster.filter((person) => ["present", "late", "return"].includes(person.currentStatus)).length;
    const justified = roster.filter((person) => person.currentStatus === "justified").length;
    const absent = Math.max(0, roster.length - present - justified);
    const quorumRecord = readRows<any>(quorumRows[0]?.records)[0];
    const quorumConfiguration = quorumRecord ? {
      minimum: Number(quorumRecord.minimum),
      rule: String(quorumRecord.rule),
      basis: String(quorumRecord.basis),
    } : null;
    const canManageOperators = actor.role === "admin" || await this.isCurrentBoardMember(eventId, actor.id);
    const canCloseCall = actor.role === "admin" || await this.isCurrentBoardPresident(eventId, actor.id);
    return {
      event,
      currentCall,
      calls,
      roster,
      history: readRows<any>(historyRows[0]?.records),
      justifications: readRows<any>(justificationRows[0]?.records),
      authorizedOperators: readRows<any>(operatorRows[0]?.records),
      canManageOperators,
      canCloseCall,
      quorumConfiguration,
      totals: {
        inExercise: roster.length,
        present,
        absent,
        justified,
        quorum: quorumConfiguration?.minimum ?? null,
        quorumReached: quorumConfiguration ? present >= quorumConfiguration.minimum : null,
        quorumRule: quorumConfiguration?.rule ?? null,
        percentage: roster.length ? Math.round((present / roster.length) * 1000) / 10 : 0,
      },
    };
  }

  async configureQuorum(
    eventId: number,
    actor: SessionPanelActor,
    input: { minimum: number | null; rule: string; basis: string },
  ) {
    await this.requireManager(eventId, actor, true);
    const rows = await this.sql(`
      WITH live_runtime AS MATERIALIZED (
        SELECT r.event_id FROM session_panel_runtime r
        WHERE r.event_id=$1 AND ${executionAllowsLiveSql()} FOR UPDATE OF r
      ), allowed AS MATERIALIZED (
        SELECT e.id FROM events e
        JOIN users actor ON actor.id=$5 AND actor.is_active=true
        WHERE e.id=$1 AND e.category ILIKE 'Sessão%'
          AND e.event_date::date >= CURRENT_DATE
          AND lower(e.status) NOT IN ('cancelado','concluido','concluído')
          AND ${sessionDateAuthority}
          AND ${executionAllowsEventSql()}
          AND (NOT EXISTS (SELECT 1 FROM session_panel_runtime WHERE event_id=e.id)
            OR EXISTS (SELECT 1 FROM live_runtime))
        FOR UPDATE OF e
      ), cleared AS (
        DELETE FROM session_attendance_quorums q USING allowed
        WHERE q.event_id=allowed.id AND $6::boolean
        RETURNING q.event_id
      ), saved AS (
        INSERT INTO session_attendance_quorums(event_id, minimum, rule, basis, updated_by)
        SELECT id, $2, $3, $4, $5 FROM allowed WHERE NOT $6::boolean
        ON CONFLICT (event_id) DO UPDATE
        SET minimum=EXCLUDED.minimum, rule=EXCLUDED.rule, basis=EXCLUDED.basis,
            updated_by=EXCLUDED.updated_by, updated_at=clock_timestamp()
        RETURNING event_id AS "eventId", minimum, rule, basis, updated_at::text AS "updatedAt"
      )
      SELECT jsonb_build_object(
        'authorized', EXISTS(SELECT 1 FROM allowed),
        'value', (SELECT to_jsonb(saved) FROM saved)
      ) AS record
    `, [eventId, input.minimum ?? 0, input.rule, input.basis, actor.id, input.minimum === null]);
    const result = readJson<{ authorized: boolean; value: any } | null>(rows[0]?.record, null);
    if (!result?.authorized || (input.minimum !== null && !result.value)) {
      throw new SessionAttendanceConflictError("Não foi possível configurar o quórum desta sessão. Atualize e verifique se ela continua disponível para alterações.");
    }
    return result.value;
  }

  async openCall(eventId: number, actor: SessionPanelActor, callType: SessionAttendanceCallType) {
    const rows = await this.sql(`
      WITH live_runtime AS MATERIALIZED (
        SELECT r.event_id FROM session_panel_runtime r
        WHERE r.event_id=$1 AND ${executionAllowsLiveSql()} FOR UPDATE OF r
      ), allowed AS MATERIALIZED (
        SELECT e.id FROM events e
        JOIN users actor ON actor.id = $3 AND actor.is_active = true
        WHERE e.id = $1 AND e.category ILIKE 'Sessão%'
          AND e.event_date::date >= CURRENT_DATE AND lower(e.status) NOT IN ('cancelado', 'concluido', 'concluído')
          AND ${executionAllowsEventSql()}
          AND (NOT EXISTS (SELECT 1 FROM session_panel_runtime WHERE event_id=e.id) OR EXISTS (SELECT 1 FROM live_runtime))
          AND ${sessionDateAuthority}
      ),
      inserted AS (
        INSERT INTO session_attendance_calls(id, event_id, call_type, opened_by)
        SELECT $2::uuid, id, $4, $3 FROM allowed
        ON CONFLICT DO NOTHING
        RETURNING id, event_id, call_type, status, opened_at
      ),
      runtime AS (
        INSERT INTO session_panel_runtime(event_id, attendance_call_open, updated_by)
        SELECT event_id, true, $3 FROM inserted
        ON CONFLICT(event_id) DO UPDATE
        SET attendance_call_open = true,
            revision = session_panel_runtime.revision + 1,
            updated_by = EXCLUDED.updated_by,
            updated_at = clock_timestamp()
        RETURNING event_id
      )
      SELECT jsonb_build_object('id', i.id, 'eventId', i.event_id, 'callType', i.call_type,
        'status', i.status, 'openedAt', i.opened_at::text) AS record
      FROM inserted i
    `, [eventId, cryptoId(), actor.id, callType]);
    if (!rows[0]?.record) throw new SessionAttendanceConflictError("Não foi possível abrir a chamada. Verifique autorização, data da sessão ou outra chamada aberta.");
    return readJson(rows[0].record, {});
  }

  async closeCall(eventId: number, actor: SessionPanelActor) {
    const rows = await this.sql(`
      WITH live_runtime AS MATERIALIZED (
        SELECT r.event_id FROM session_panel_runtime r
        WHERE r.event_id=$1 AND ${executionAllowsLiveSql()} FOR UPDATE OF r
      ), allowed AS MATERIALIZED (
        SELECT e.id FROM events e
        JOIN users actor ON actor.id = $2 AND actor.is_active = true
        WHERE e.id = $1 AND e.category ILIKE 'Sessão%'
          AND e.event_date::date >= CURRENT_DATE AND lower(e.status) NOT IN ('cancelado', 'concluido', 'concluído')
          AND ${executionAllowsEventSql()}
          AND (NOT EXISTS (SELECT 1 FROM session_panel_runtime WHERE event_id=e.id) OR EXISTS (SELECT 1 FROM live_runtime))
          AND (
            actor.role = 'admin'
            OR (
              actor.role = 'councilor'
              AND actor.legislature_id = e.legislature_id
              AND EXISTS (
                SELECT 1 FROM board_members bm
                JOIN boards b ON b.id = bm.board_id
                WHERE bm.user_id = actor.id AND bm.role = 'Presidente'
                  AND b.legislature_id = e.legislature_id
                  AND e.event_date::date BETWEEN b.start_date AND b.end_date
              )
            )
          )
      ),
      changed AS (
        UPDATE session_attendance_calls c
        SET status = 'closed', closed_by = $2, closed_at = clock_timestamp()
        FROM allowed WHERE c.event_id = allowed.id AND c.status = 'open'
        RETURNING c.id, c.event_id
      ),
      runtime AS (
        INSERT INTO session_panel_runtime(event_id, attendance_call_open, updated_by)
        SELECT event_id, false, $2 FROM changed
        ON CONFLICT(event_id) DO UPDATE
        SET attendance_call_open = false,
            revision = session_panel_runtime.revision + 1,
            updated_by = EXCLUDED.updated_by,
            updated_at = clock_timestamp()
        RETURNING event_id
      )
      SELECT jsonb_build_object('id', id, 'eventId', event_id) AS record FROM changed
    `, [eventId, actor.id]);
    if (!rows[0]?.record) throw new SessionAttendanceConflictError("Não há chamada aberta para encerrar ou a sessão não permite alterações.");
    return readJson(rows[0].record, {});
  }

  async appendMovement(
    eventId: number,
    actor: SessionPanelActor,
    input: { userId: string; movementType: SessionAttendanceMovementType; occurredAt?: string; reason?: string; source?: "self" | "operator"; correctionOf?: string },
  ) {
    const source = input.source ?? "operator";
    if (actor.role === "councilor" && (
      source !== "self" ||
      input.userId !== actor.id ||
      input.movementType !== "present" ||
      Boolean(input.correctionOf)
    )) {
      throw new SessionAttendanceAccessError(403, "O vereador só pode confirmar a própria presença.");
    }
    const rows = await this.sql(`
      WITH live_runtime AS MATERIALIZED (
        SELECT r.event_id FROM session_panel_runtime r
        WHERE r.event_id=$1 AND ${executionAllowsLiveSql()} FOR UPDATE OF r
      ), eligible AS MATERIALIZED (
        SELECT e.id AS event_id, u.id AS user_id,
          (SELECT c.id FROM session_attendance_calls c
           WHERE c.event_id = e.id AND c.status = 'open'
           ORDER BY c.opened_at DESC LIMIT 1) AS call_id
        FROM events e
        JOIN legislatures l ON l.id = e.legislature_id
        JOIN users u ON u.id = $3 AND u.role = 'councilor' AND u.is_active = true
          AND u.legislature_id = e.legislature_id
          AND e.event_date::date BETWEEN l.start_date AND l.end_date
        JOIN users actor ON actor.id = $4 AND actor.is_active = true
        WHERE e.id = $1 AND e.category ILIKE 'Sessão%'
          AND ($9::uuid IS NOT NULL OR (e.event_date::date >= CURRENT_DATE AND lower(e.status) NOT IN ('cancelado', 'concluido', 'concluído')))
          AND ($9::uuid IS NOT NULL OR ${executionAllowsEventSql()})
          AND ($9::uuid IS NOT NULL OR NOT EXISTS (SELECT 1 FROM session_panel_runtime WHERE event_id=e.id) OR EXISTS (SELECT 1 FROM live_runtime))
          AND ($5 = 'self' OR ${sessionDateAuthority})
          AND ($5 <> 'self' OR actor.id = u.id)
          AND ($7::timestamptz IS NULL OR $9::uuid IS NOT NULL OR $7::timestamptz::date = e.event_date::date)
          AND ($9::uuid IS NOT NULL OR $6 NOT IN ('present', 'late', 'absent') OR EXISTS (
            SELECT 1 FROM session_attendance_calls c WHERE c.event_id = e.id AND c.status = 'open'
          ))
          AND ($9::uuid IS NULL OR EXISTS (
            SELECT 1 FROM session_attendance_movements old
            WHERE old.id = $9 AND old.event_id = e.id AND old.user_id = u.id
          ))
      ),
      inserted AS (
        INSERT INTO session_attendance_movements(
          id, event_id, call_id, user_id, movement_type, source, actor_id, occurred_at, reason, corrects_movement_id
        )
        SELECT $2::uuid, event_id, call_id, user_id, $6, $5, $4,
          CASE WHEN $5 = 'self' THEN clock_timestamp() ELSE COALESCE($7::timestamptz, clock_timestamp()) END,
          NULLIF($8, ''), $9::uuid
        FROM eligible
        ON CONFLICT DO NOTHING
        RETURNING id, event_id, user_id, movement_type, source, occurred_at, actor_id, reason
      ),
      legacy AS (
        INSERT INTO event_attendance(event_id, user_id, status, registered_at, registered_by, notes)
        SELECT event_id, user_id,
          CASE WHEN movement_type IN ('present', 'late', 'return') THEN 'Presente'
               WHEN movement_type = 'justified' THEN 'Justificada'
               ELSE 'Ausente' END,
          occurred_at, actor_id, reason
        FROM inserted
        RETURNING id
      )
      SELECT jsonb_build_object('id', i.id, 'eventId', i.event_id, 'userId', i.user_id,
        'movementType', i.movement_type, 'source', i.source, 'occurredAt', i.occurred_at::text,
        'actorId', i.actor_id, 'reason', i.reason) AS record
      FROM inserted i
      UNION ALL
      SELECT jsonb_build_object('id', prior.id, 'eventId', prior.event_id, 'userId', prior.user_id,
        'movementType', prior.movement_type, 'source', prior.source, 'occurredAt', prior.occurred_at::text,
        'actorId', prior.actor_id, 'reason', prior.reason) AS record
      FROM session_attendance_movements prior
      WHERE $5 = 'self' AND prior.event_id = $1 AND prior.user_id = $3
        AND prior.source = 'self' AND prior.movement_type = 'present'
        AND prior.call_id = (
          SELECT call.id FROM session_attendance_calls call
          WHERE call.event_id = $1 AND call.status = 'open'
          ORDER BY call.opened_at DESC LIMIT 1
        )
        AND NOT EXISTS (SELECT 1 FROM inserted)
      ORDER BY 1
    `, [
      eventId, cryptoId(), input.userId, actor.id, source, input.movementType,
      input.occurredAt ?? null, input.reason ?? "", input.correctionOf ?? null,
    ]);
    if (!rows[0]?.record) throw new SessionAttendanceConflictError(
      source === "self"
        ? "A chamada não está aberta ou seu mandato não está habilitado para esta sessão."
        : "Não foi possível registrar. Confira se a pessoa está em exercício e se a sessão permite alterações.",
    );
    return readJson(rows[0].record, {});
  }

  async decideJustification(eventId: number, justificationId: string, actor: SessionPanelActor, decision: "approved" | "rejected", reason: string) {
    const rows = await this.sql(`
      WITH allowed AS MATERIALIZED (
        SELECT e.id FROM events e
        JOIN users actor ON actor.id = $3 AND actor.is_active = true
        WHERE e.id = $1 AND e.category ILIKE 'Sessão%'
          AND ${sessionDateAuthority}
      ),
      changed AS (
        UPDATE session_attendance_justifications j
        SET status = $4, decided_by = $3, decided_at = clock_timestamp(), decision_reason = $5
        FROM allowed
        WHERE j.id = $2::uuid AND j.event_id = allowed.id AND j.status = 'pending'
        RETURNING j.id, j.event_id, j.user_id, j.reason
      ),
      movement AS (
        INSERT INTO session_attendance_movements(
          id, event_id, call_id, user_id, movement_type, source, actor_id, reason, occurred_at
        )
        SELECT $6::uuid, c.event_id,
          (SELECT call.id FROM session_attendance_calls call
           WHERE call.event_id = c.event_id ORDER BY call.opened_at DESC LIMIT 1),
          c.user_id, 'justified', 'operator', $3,
          concat('Justificativa deferida: ', $5), clock_timestamp()
        FROM changed c WHERE $4 = 'approved'
        RETURNING id, event_id, user_id, occurred_at, actor_id, reason
      ),
      legacy AS (
        INSERT INTO event_attendance(event_id, user_id, status, registered_at, registered_by, notes)
        SELECT event_id, user_id, 'Justificada', occurred_at, actor_id, reason FROM movement
        RETURNING id
      )
      SELECT jsonb_build_object('id', c.id, 'status', $4, 'eventId', c.event_id,
        'userId', c.user_id) AS record FROM changed c
    `, [eventId, justificationId, actor.id, decision, reason, cryptoId()]);
    if (!rows[0]?.record) throw new SessionAttendanceConflictError("A justificativa não está pendente ou não pertence a esta sessão.");
    return readJson(rows[0].record, {});
  }

  async grantOperator(eventId: number, userId: string, actor: SessionPanelActor, grant: boolean) {
    await this.requireManager(eventId, actor, true);
    if (actor.role !== "admin" && !(await this.isCurrentBoardMember(eventId, actor.id))) {
      throw new SessionAttendanceAccessError(403, "Somente o administrador ou a Mesa Diretora vigente pode autorizar operadores.");
    }
    const rows = await this.sql(grant ? `
      WITH eligible AS (
        SELECT e.id AS event_id, u.id AS user_id FROM events e
        JOIN users u ON u.id = $2 AND u.is_active = true
          AND (u.legislature_id = e.legislature_id OR u.role = 'executive')
        WHERE e.id = $1 AND e.event_date::date >= CURRENT_DATE AND e.category ILIKE 'Sessão%'
      )
      INSERT INTO session_attendance_operators(event_id, user_id, granted_by, revoked_at)
      SELECT event_id, user_id, $3, NULL FROM eligible
      ON CONFLICT(event_id, user_id) DO UPDATE
        SET granted_by = EXCLUDED.granted_by, granted_at = clock_timestamp(), revoked_at = NULL
      RETURNING user_id
    ` : `
      UPDATE session_attendance_operators
      SET revoked_at = clock_timestamp()
      WHERE event_id = $1 AND user_id = $2 AND revoked_at IS NULL
      RETURNING user_id
    `, grant ? [eventId, userId, actor.id] : [eventId, userId]);
    if (!rows[0]) throw new SessionAttendanceConflictError("Não foi possível alterar a autorização do operador.");
  }

  private async isCurrentBoardMember(eventId: number, actorId: string) {
    const rows = await this.sql(`
      SELECT EXISTS(
        SELECT 1 FROM events e JOIN users u ON u.id = $2 AND u.is_active = true
        JOIN board_members bm ON bm.user_id = u.id
        JOIN boards b ON b.id = bm.board_id AND b.legislature_id = e.legislature_id
        WHERE e.id = $1 AND e.event_date::date BETWEEN b.start_date AND b.end_date
      ) AS allowed
    `, [eventId, actorId]);
    return rows[0]?.allowed === true || rows[0]?.allowed === "true";
  }

  private async isCurrentBoardPresident(eventId: number, actorId: string) {
    const rows = await this.sql(`
      SELECT EXISTS(
        SELECT 1 FROM events e
        JOIN users u ON u.id = $2 AND u.is_active = true
          AND u.role = 'councilor' AND u.legislature_id = e.legislature_id
        JOIN board_members bm ON bm.user_id = u.id AND bm.role = 'Presidente'
        JOIN boards b ON b.id = bm.board_id AND b.legislature_id = e.legislature_id
        WHERE e.id = $1 AND e.event_date::date BETWEEN b.start_date AND b.end_date
      ) AS allowed
    `, [eventId, actorId]);
    return rows[0]?.allowed === true || rows[0]?.allowed === "true";
  }

  async operatorCandidates(eventId: number, actor: SessionPanelActor) {
    await this.requireManager(eventId, actor);
    if (actor.role !== "admin" && !(await this.isCurrentBoardMember(eventId, actor.id))) {
      throw new SessionAttendanceAccessError(403, "Somente o administrador ou a Mesa Diretora vigente pode consultar operadores disponíveis.");
    }
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object('userId', u.id, 'name', u.name, 'role', u.role)
        ORDER BY u.name), '[]'::jsonb) AS records
      FROM events e JOIN users u ON u.is_active = true
      WHERE e.id = $1 AND (u.role = 'executive' OR (u.role = 'councilor' AND u.legislature_id = e.legislature_id))
        AND u.id <> $2
    `, [eventId, actor.id]);
    return readRows(rows[0]?.records);
  }

  async submitJustification(input: {
    id: string; eventId: number; userId: string; reason: string; deadlineAt?: string;
    filePath?: string; fileName?: string; fileType?: string;
  }) {
    const rows = await this.sql(`
      WITH eligible AS (
        SELECT e.id AS event_id, u.id AS user_id
        FROM events e JOIN users u ON u.id = $2 AND u.role = 'councilor' AND u.is_active = true
        WHERE e.id = $3 AND e.category ILIKE 'Sessão%' AND u.legislature_id = e.legislature_id
          AND e.event_date::date <= CURRENT_DATE
      ),
      inserted AS (
        INSERT INTO session_attendance_justifications(
          id, event_id, user_id, submitted_by, reason, deadline_at, file_path, file_name, file_type
        )
        SELECT $1::uuid, event_id, user_id, $2, $4, $5::timestamptz, $6, $7, $8 FROM eligible
        RETURNING id, event_id, user_id, status, created_at
      )
      SELECT jsonb_build_object('id', id, 'eventId', event_id, 'userId', user_id,
        'status', status, 'createdAt', created_at::text) AS record FROM inserted
    `, [
      input.id, input.userId, input.eventId, input.reason, input.deadlineAt ?? null,
      input.filePath ?? null, input.fileName ?? null, input.fileType ?? null,
    ]);
    if (!rows[0]?.record) throw new SessionAttendanceConflictError("A justificativa só pode ser enviada pelo vereador vinculado à sessão.");
    return readJson(rows[0].record, {});
  }

  async attachment(eventId: number, justificationId: string, actor: SessionPanelActor) {
    const rows = await this.sql(`
      SELECT j.file_path AS "filePath", j.file_name AS "fileName", j.file_type AS "fileType",
        (j.user_id = $3 OR ${sessionDateAuthority}) AS allowed
      FROM session_attendance_justifications j
      JOIN events e ON e.id = j.event_id
      JOIN users actor ON actor.id = $3 AND actor.is_active = true
      WHERE j.event_id = $1 AND j.id = $2::uuid AND j.file_path IS NOT NULL
    `, [eventId, justificationId, actor.id]);
    const row = rows[0];
    if (!row) throw new SessionAttendanceAccessError(404, "Anexo não encontrado.");
    if (!(row.allowed === true || row.allowed === "true")) {
      throw new SessionAttendanceAccessError(403, "Você não pode acessar este anexo privado.");
    }
    return row;
  }

  async report(actor: SessionPanelActor, filters: { eventId?: number; userId?: string; party?: string; startDate?: string; endDate?: string; legislatureId?: number }) {
    await this.requireActor(actor);
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', m.id,
        'eventId', e.id, 'eventNumber', e.event_number, 'eventDate', e.event_date::text,
        'category', e.category, 'legislatureId', e.legislature_id,
        'userId', u.id, 'name', u.name, 'party', u.partido,
        'movementType', COALESCE(m.movement_type, 'absent'), 'source', m.source,
        'occurredAt', m.occurred_at::text, 'reason', m.reason
      ) ORDER BY e.event_date DESC, u.name, m.occurred_at), '[]'::jsonb) AS records
      FROM events e
      JOIN legislatures l ON l.id = e.legislature_id
      JOIN users u ON u.role = 'councilor' AND u.is_active = true
        AND u.legislature_id = e.legislature_id
        AND e.event_date::date BETWEEN l.start_date AND l.end_date
      LEFT JOIN LATERAL (
        SELECT movement.id, movement.movement_type, movement.source, movement.occurred_at, movement.reason
        FROM session_attendance_movements movement
        WHERE movement.event_id = e.id AND movement.user_id = u.id
          AND NOT EXISTS (
            SELECT 1 FROM session_attendance_movements correction
            WHERE correction.corrects_movement_id = movement.id
          )
        ORDER BY movement.occurred_at DESC, movement.created_at DESC, movement.id DESC
        LIMIT 1
      ) m ON true
      JOIN users actor ON actor.id = $1 AND actor.is_active = true
      WHERE e.category ILIKE 'Sessão%'
        AND (NULLIF($2::text, '') IS NULL OR e.id = NULLIF($2::text, '')::integer)
        AND (NULLIF($3::text, '') IS NULL OR u.id = NULLIF($3::text, ''))
        AND (NULLIF($4::text, '') IS NULL OR u.partido = NULLIF($4::text, ''))
        AND (NULLIF($5::text, '') IS NULL OR e.event_date::date >= NULLIF($5::text, '')::date)
        AND (NULLIF($6::text, '') IS NULL OR e.event_date::date <= NULLIF($6::text, '')::date)
        AND (NULLIF($7::text, '') IS NULL OR e.legislature_id = NULLIF($7::text, '')::integer)
        AND (
          actor.role = 'admin'
          OR EXISTS (
            SELECT 1 FROM session_attendance_operators sao
            WHERE sao.event_id = e.id AND sao.user_id = actor.id AND sao.revoked_at IS NULL
          )
          OR EXISTS (
            SELECT 1 FROM board_members bm JOIN boards b ON b.id = bm.board_id
            WHERE bm.user_id = actor.id AND b.legislature_id = e.legislature_id
              AND e.event_date::date BETWEEN b.start_date AND b.end_date
          )
        )
    `, [
      actor.id, filters.eventId ?? null, filters.userId ?? null, filters.party ?? null,
      filters.startDate ?? null, filters.endDate ?? null, filters.legislatureId ?? null,
    ]);
    return readRows(rows[0]?.records);
  }

  async reportOptions(actor: SessionPanelActor) {
    await this.requireActor(actor);
    const rows = await this.sql(`
      SELECT jsonb_build_object(
        'people', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('userId', u.id, 'name', u.name, 'party', u.partido)
            ORDER BY u.name)
          FROM users u
          WHERE u.role = 'councilor' AND u.is_active = true
            AND EXISTS (
            SELECT 1 FROM events e JOIN legislatures l ON l.id = e.legislature_id
            WHERE e.category ILIKE 'Sessão%' AND u.legislature_id = e.legislature_id
              AND e.event_date::date BETWEEN l.start_date AND l.end_date
              AND (
              actor.role = 'admin'
              OR EXISTS (
                SELECT 1 FROM session_attendance_operators sao
                WHERE sao.event_id = e.id AND sao.user_id = actor.id AND sao.revoked_at IS NULL
              )
              OR EXISTS (
                SELECT 1 FROM board_members bm JOIN boards b ON b.id = bm.board_id
                WHERE bm.user_id = actor.id AND b.legislature_id = e.legislature_id
                  AND e.event_date::date BETWEEN b.start_date AND b.end_date
              )
            )
          )
        ), '[]'::jsonb),
        'legislatures', COALESCE((
          SELECT jsonb_agg(jsonb_build_object('id', l.id, 'number', l.number) ORDER BY l.number DESC)
          FROM legislatures l
          WHERE EXISTS (
            SELECT 1 FROM events e
            WHERE e.legislature_id = l.id AND e.category ILIKE 'Sessão%'
              AND (
                actor.role = 'admin'
                OR EXISTS (
                  SELECT 1 FROM session_attendance_operators sao
                  WHERE sao.event_id = e.id AND sao.user_id = actor.id AND sao.revoked_at IS NULL
                )
                OR EXISTS (
                  SELECT 1 FROM board_members bm JOIN boards b ON b.id = bm.board_id
                  WHERE bm.user_id = actor.id AND b.legislature_id = e.legislature_id
                    AND e.event_date::date BETWEEN b.start_date AND b.end_date
                )
              )
          )
        ), '[]'::jsonb)
      ) AS record
      FROM users actor WHERE actor.id = $1 AND actor.is_active = true
    `, [actor.id]);
    return readJson(rows[0]?.record, { people: [], legislatures: [] });
  }
}

function cryptoId() { return randomUUID(); }
