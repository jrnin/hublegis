import { SessionPanelAccessError, type PanelSql, type SessionPanelActor } from "./repository";
import type {
  CouncilorDashboardAttendance,
  CouncilorDashboardMetrics,
  CouncilorDashboardVote,
} from "../../shared/councilorDashboard";

function readJson<T>(value: unknown, fallback: T): T {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return (value ?? fallback) as T;
}

function readRows<T>(row: any, field: string): T[] {
  const value = readJson<unknown>(row?.[field], []);
  return Array.isArray(value) ? value as T[] : [];
}

export class CouncilorDashboardService {
  constructor(private sql: PanelSql) {}

  private async assertCouncilor(actor: SessionPanelActor) {
    if (!actor.isActive || actor.role !== "councilor" || !actor.legislatureId) {
      throw new SessionPanelAccessError(
        403,
        "O painel está disponível somente para vereadores ativos vinculados a uma legislatura.",
      );
    }
    const linkedUsers = await this.sql(`
      SELECT u.id
      FROM users u
      JOIN legislatures l ON l.id = u.legislature_id
      WHERE u.id = $1
        AND u.is_active = true
        AND u.role = 'councilor'
        AND u.legislature_id = $2
      LIMIT 1
    `, [actor.id, actor.legislatureId]);
    if (linkedUsers.length === 0) {
      throw new SessionPanelAccessError(
        403,
        "O painel está disponível somente para vereadores ativos vinculados a uma legislatura.",
      );
    }
  }

  async exerciseYears(actor: SessionPanelActor): Promise<number[]> {
    await this.assertCouncilor(actor);
    const rows = await this.sql(`
      WITH actor AS (
        SELECT id, legislature_id FROM users
        WHERE id = $1 AND is_active = true AND role = 'councilor'
          AND legislature_id = $2
      ), exercise_values AS (
        SELECT e.exercise_year AS year
        FROM events e JOIN actor ON actor.legislature_id = e.legislature_id
        WHERE e.category ILIKE 'Sessão%'
        UNION
        SELECT CASE WHEN trim(a.exercicio) ~ '^[0-9]{4}$' THEN trim(a.exercicio)::integer END
        FROM legislative_activities a
        JOIN legislative_activities_authors aa ON aa.activity_id = a.id
        JOIN actor ON actor.id = aa.user_id
        UNION
        SELECT CASE WHEN trim(d.exercicio) ~ '^[0-9]{4}$' THEN trim(d.exercicio)::integer END
        FROM documents d
        JOIN legislative_activities a ON a.id = d.activity_id
        JOIN legislative_activities_authors aa ON aa.activity_id = a.id
        JOIN actor ON actor.id = aa.user_id
      )
      SELECT COALESCE(jsonb_agg(year ORDER BY year DESC), '[]'::jsonb) AS records
      FROM (SELECT DISTINCT year FROM exercise_values WHERE year BETWEEN 1800 AND 3000) years
    `, [actor.id, actor.legislatureId]);
    return readRows<number>(rows[0], "records").map(Number).filter(Number.isInteger);
  }

  async metrics(actor: SessionPanelActor, exerciseYear: number): Promise<CouncilorDashboardMetrics> {
    await this.assertCouncilor(actor);
    const rows = await this.sql(`
      WITH actor AS (
        SELECT id, legislature_id FROM users
        WHERE id = $1 AND is_active = true AND role = 'councilor'
          AND legislature_id = $2
      ), authored_activities AS (
        SELECT DISTINCT a.id, a.exercicio
        FROM legislative_activities a
        JOIN legislative_activities_authors aa ON aa.activity_id = a.id
        JOIN actor ON actor.id = aa.user_id
        WHERE a.exercicio = $3::text
      ), recorded_attendance AS (
        SELECT e.id AS event_id,
          COALESCE(
            CASE m.movement_type
              WHEN 'present' THEN 'Presente'
              WHEN 'late' THEN 'Presente'
              WHEN 'return' THEN 'Presente'
              WHEN 'temporary_exit' THEN 'Presente'
              WHEN 'permanent_exit' THEN 'Presente'
              WHEN 'absent' THEN 'Ausente'
              WHEN 'justified' THEN 'Justificada'
            END,
            legacy.status
          ) AS status
        FROM events e
        JOIN actor ON actor.legislature_id = e.legislature_id
        LEFT JOIN LATERAL (
          SELECT movement.movement_type
          FROM session_attendance_movements movement
          WHERE movement.event_id = e.id AND movement.user_id = actor.id
            AND NOT EXISTS (
              SELECT 1 FROM session_attendance_movements correction
              WHERE correction.corrects_movement_id = movement.id
            )
          ORDER BY movement.occurred_at DESC, movement.created_at DESC, movement.id DESC
          LIMIT 1
        ) m ON true
        LEFT JOIN LATERAL (
          SELECT attendance.status
          FROM event_attendance attendance
          WHERE attendance.event_id = e.id AND attendance.user_id = actor.id
          ORDER BY attendance.registered_at DESC NULLS LAST, attendance.id DESC
          LIMIT 1
        ) legacy ON m.movement_type IS NULL
        WHERE e.category ILIKE 'Sessão%'
          AND e.exercise_year = $3::integer
          AND e.event_date::date <= CURRENT_DATE
      ), own_vote_targets AS (
        SELECT v.event_id,
          CASE
            WHEN NULLIF(vr.context->'item'->>'activityId', '') IS NOT NULL
              THEN 'activity:' || (vr.context->'item'->>'activityId')
            WHEN NULLIF(vr.context->'item'->>'documentId', '') IS NOT NULL
              THEN 'document:' || (vr.context->'item'->>'documentId')
            ELSE 'item:' || v.item_id
          END AS target_key
        FROM session_panel_votes v
        JOIN session_panel_voting_rounds vr ON vr.id = v.round_id
        JOIN events e ON e.id = v.event_id
        JOIN actor ON actor.id = v.user_id AND actor.legislature_id = e.legislature_id
        WHERE e.exercise_year = $3::integer
        UNION
        SELECT av.event_id, 'activity:' || av.activity_id::text AS target_key
        FROM activity_votes av
        JOIN events e ON e.id = av.event_id
        JOIN actor ON actor.id = av.user_id AND actor.legislature_id = e.legislature_id
        WHERE e.exercise_year = $3::integer AND e.category ILIKE 'Sessão%'
        UNION
        SELECT e.id AS event_id,
          CASE WHEN d.activity_id IS NOT NULL THEN 'activity:' || d.activity_id::text
               ELSE 'document:' || d.id::text END AS target_key
        FROM document_votes dv
        JOIN documents d ON d.id = dv.document_id
        JOIN events e ON e.id = d.event_id
        JOIN actor ON actor.id = dv.user_id AND actor.legislature_id = e.legislature_id
        WHERE e.exercise_year = $3::integer AND e.category ILIKE 'Sessão%'
      ), attendance_stats AS (
        SELECT
          count(*) FILTER (WHERE status IS NOT NULL)::integer AS sessions_with_attendance,
          count(*) FILTER (WHERE status = 'Presente')::integer AS present_sessions,
          count(*) FILTER (WHERE status = 'Ausente')::integer AS absent_sessions,
          count(*) FILTER (WHERE status = 'Justificada')::integer AS justified_sessions
        FROM recorded_attendance
      )
      SELECT jsonb_build_object(
        'exerciseYear', $3,
        'activitiesAuthored', (SELECT count(*)::integer FROM authored_activities),
        'associatedDocuments', (
          SELECT count(DISTINCT d.id)::integer
          FROM documents d JOIN authored_activities a ON a.id = d.activity_id
          WHERE d.exercicio = $3::text
        ),
        'sessionsWithAttendance', attendance_stats.sessions_with_attendance,
        'presentSessions', attendance_stats.present_sessions,
        'absentSessions', attendance_stats.absent_sessions,
        'justifiedSessions', attendance_stats.justified_sessions,
        'attendanceRate', CASE WHEN attendance_stats.sessions_with_attendance = 0 THEN NULL
          ELSE round(attendance_stats.present_sessions::numeric * 100 / attendance_stats.sessions_with_attendance, 1) END,
        'votedMatters', (SELECT count(*)::integer FROM (SELECT DISTINCT event_id, target_key FROM own_vote_targets) unique_votes)
      ) AS record
      FROM attendance_stats
      JOIN actor ON true
    `, [actor.id, actor.legislatureId, exerciseYear]);
    return readJson<CouncilorDashboardMetrics>(rows[0]?.record, {
      exerciseYear,
      activitiesAuthored: 0,
      associatedDocuments: 0,
      sessionsWithAttendance: 0,
      presentSessions: 0,
      absentSessions: 0,
      justifiedSessions: 0,
      attendanceRate: null,
      votedMatters: 0,
    });
  }

  async attendanceHistory(actor: SessionPanelActor): Promise<CouncilorDashboardAttendance[]> {
    await this.assertCouncilor(actor);
    const rows = await this.sql(`
      WITH actor AS (
        SELECT id, legislature_id FROM users
        WHERE id = $1 AND is_active = true AND role = 'councilor'
          AND legislature_id = $2
      ), latest AS (
        SELECT e.id AS "eventId", e.event_number AS "eventNumber", e.category,
          e.event_date::text AS "eventDate",
          COALESCE(
            CASE m.movement_type
              WHEN 'present' THEN 'Presente'
              WHEN 'late' THEN 'Presente'
              WHEN 'return' THEN 'Presente'
              WHEN 'temporary_exit' THEN 'Presente'
              WHEN 'permanent_exit' THEN 'Presente'
              WHEN 'absent' THEN 'Ausente'
              WHEN 'justified' THEN 'Justificada'
            END,
            legacy.status,
            'Sem registro'
          ) AS status,
          e.event_date AS sort_date
        FROM events e
        JOIN actor ON actor.legislature_id = e.legislature_id
        LEFT JOIN LATERAL (
          SELECT movement.movement_type
          FROM session_attendance_movements movement
          WHERE movement.event_id = e.id AND movement.user_id = actor.id
            AND NOT EXISTS (
              SELECT 1 FROM session_attendance_movements correction
              WHERE correction.corrects_movement_id = movement.id
            )
          ORDER BY movement.occurred_at DESC, movement.created_at DESC, movement.id DESC
          LIMIT 1
        ) m ON true
        LEFT JOIN LATERAL (
          SELECT attendance.status
          FROM event_attendance attendance
          WHERE attendance.event_id = e.id AND attendance.user_id = actor.id
          ORDER BY attendance.registered_at DESC NULLS LAST, attendance.id DESC
          LIMIT 1
        ) legacy ON m.movement_type IS NULL
        WHERE e.category ILIKE 'Sessão%'
          AND e.event_date::date <= CURRENT_DATE
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'eventId', "eventId", 'eventNumber', "eventNumber",
        'category', category, 'eventDate', "eventDate", 'status', status
      ) ORDER BY sort_date DESC, "eventId" DESC), '[]'::jsonb) AS records
      FROM (SELECT * FROM latest ORDER BY sort_date DESC, "eventId" DESC LIMIT 8) recent
    `, [actor.id, actor.legislatureId]);
    return readRows<CouncilorDashboardAttendance>(rows[0], "records");
  }

  async recentVotes(actor: SessionPanelActor, exerciseYear: number): Promise<CouncilorDashboardVote[]> {
    await this.assertCouncilor(actor);
    const rows = await this.sql(`
      WITH actor AS (
        SELECT id, legislature_id FROM users
        WHERE id = $1 AND is_active = true AND role = 'councilor'
          AND legislature_id = $2
      ), vote_rows AS (
        SELECT v.id::text AS id, e.id AS "eventId", e.event_number AS "eventNumber",
          e.category, e.event_date::text AS "eventDate", v.item_id AS "itemKey",
          COALESCE(NULLIF(vr.context->'item'->>'title', ''),
            NULLIF(vr.context->'item'->>'ementa', ''), 'Matéria da pauta') AS "itemTitle",
          CASE WHEN vr.context->'activity' IS NOT NULL AND vr.context->'activity' <> 'null'::jsonb
            THEN concat_ws(' ', vr.context->'activity'->>'activityType',
              CASE WHEN vr.context->'activity'->>'activityNumber' IS NOT NULL
                THEN 'nº ' || (vr.context->'activity'->>'activityNumber') END)
            ELSE NULL END AS "activityTitle",
          COALESCE((
            SELECT jsonb_agg(
              COALESCE(NULLIF(doc.value->>'documentType',''), 'Documento') ||
              CASE WHEN doc.value->>'documentNumber' IS NOT NULL
                THEN ' nº ' || (doc.value->>'documentNumber') ELSE '' END
              ORDER BY doc.ordinality
            )
            FROM jsonb_array_elements(
              CASE WHEN jsonb_typeof(vr.context->'documents') = 'array'
                THEN vr.context->'documents' ELSE '[]'::jsonb END
            )
              WITH ORDINALITY AS doc(value, ordinality)
          ), '[]'::jsonb) AS "documentTitles",
          v.choice AS choice, v.received_at::text AS "recordedAt",
          vr.sequence AS "roundSequence", e.event_date AS sort_date,
          CASE
            WHEN NULLIF(vr.context->'item'->>'activityId', '') IS NOT NULL
              THEN 'activity:' || (vr.context->'item'->>'activityId')
            WHEN NULLIF(vr.context->'item'->>'documentId', '') IS NOT NULL
              THEN 'document:' || (vr.context->'item'->>'documentId')
            ELSE 'item:' || v.item_id
          END AS target_key
        FROM session_panel_votes v
        JOIN session_panel_voting_rounds vr ON vr.id = v.round_id
        JOIN events e ON e.id = v.event_id
        JOIN actor ON actor.id = v.user_id AND actor.legislature_id = e.legislature_id
        WHERE e.category ILIKE 'Sessão%' AND e.exercise_year = $3::integer

        UNION ALL

        SELECT av.id::text, e.id, e.event_number, e.category, e.event_date::text,
          'activity:' || a.id::text,
          concat_ws(' ', a.activity_type, 'nº ' || a.activity_number::text),
          concat_ws(' ', a.activity_type, 'nº ' || a.activity_number::text),
          COALESCE((
            SELECT jsonb_agg(concat_ws(' ', d.document_type, 'nº ' || d.document_number::text) ORDER BY d.id)
            FROM documents d WHERE d.activity_id = a.id
          ), '[]'::jsonb),
          CASE WHEN av.vote THEN 'A_FAVOR' ELSE 'CONTRA' END,
          COALESCE(av.voted_at, av.created_at)::text, NULL::integer, e.event_date,
          'activity:' || a.id::text
        FROM activity_votes av
        JOIN legislative_activities a ON a.id = av.activity_id
        JOIN events e ON e.id = av.event_id
        JOIN actor ON actor.id = av.user_id AND actor.legislature_id = e.legislature_id
        WHERE e.category ILIKE 'Sessão%' AND e.exercise_year = $3::integer

        UNION ALL

        SELECT dv.id::text, e.id, e.event_number, e.category, e.event_date::text,
          CASE WHEN d.activity_id IS NOT NULL THEN 'activity:' || d.activity_id::text
            ELSE 'document:' || d.id::text END,
          concat_ws(' ', d.document_type, 'nº ' || d.document_number::text),
          NULL::text,
          jsonb_build_array(concat_ws(' ', d.document_type, 'nº ' || d.document_number::text)),
          CASE WHEN lower(dv.vote) IN ('aprovado', 'a favor', 'favorável') THEN 'A_FAVOR'
            WHEN lower(dv.vote) IN ('reprovado', 'contra', 'desfavorável') THEN 'CONTRA'
            ELSE dv.vote END,
          COALESCE(dv.voted_at, dv.created_at)::text, NULL::integer, e.event_date,
          CASE WHEN d.activity_id IS NOT NULL THEN 'activity:' || d.activity_id::text
            ELSE 'document:' || d.id::text END
        FROM document_votes dv
        JOIN documents d ON d.id = dv.document_id
        JOIN events e ON e.id = d.event_id
        JOIN actor ON actor.id = dv.user_id AND actor.legislature_id = e.legislature_id
        WHERE e.category ILIKE 'Sessão%' AND e.exercise_year = $3::integer
      ), deduplicated AS (
        SELECT DISTINCT ON ("eventId", target_key)
          id, "eventId", "eventNumber", category, "eventDate", "itemKey",
          "itemTitle", "activityTitle", "documentTitles", choice, "recordedAt",
          "roundSequence", sort_date
        FROM vote_rows
        ORDER BY "eventId", target_key, sort_date DESC, "recordedAt" DESC
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', id, 'eventId', "eventId", 'eventNumber', "eventNumber",
        'category', category, 'eventDate', "eventDate", 'itemKey', "itemKey",
        'itemTitle', "itemTitle", 'activityTitle', "activityTitle",
        'documentTitles', "documentTitles", 'choice', choice,
        'recordedAt', "recordedAt", 'roundSequence', "roundSequence"
      ) ORDER BY sort_date DESC, "recordedAt" DESC), '[]'::jsonb) AS records
      FROM (SELECT * FROM deduplicated ORDER BY sort_date DESC, "recordedAt" DESC LIMIT 12) recent
    `, [actor.id, actor.legislatureId, exerciseYear]);
    return readRows<CouncilorDashboardVote>(rows[0], "records");
  }
}
