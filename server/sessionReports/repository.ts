import type { PanelSql } from "../sessionCouncilorPanel/repository";
import { buildSessionReportSnapshot, SessionReportConflictError } from "./domain";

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

export const sessionRecordSql = `
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'event', jsonb_build_object(
      'id', e.id, 'eventNumber', e.event_number, 'eventDate', e.event_date::text,
      'eventTime', e.event_time, 'category', e.category, 'status', e.status,
      'description', e.description, 'location', e.location
    ),
    'agenda', jsonb_build_object(
      'status', a.status, 'revision', a.revision,
      'sections', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', section.value->>'id',
          'title', section.value->>'title',
          'items', COALESCE((
            SELECT jsonb_agg(item.value || jsonb_build_object(
              'resolvedTitle', COALESCE(
                NULLIF(item.value->>'title', ''),
                NULLIF(item.value->>'ementa', ''),
                (
                  SELECT concat_ws(' ', act.activity_type, 'nº', act.activity_number, '—', act.description)
                  FROM legislative_activities act
                  WHERE act.id = NULLIF(item.value->>'activityId', '')::integer
                ),
                (
                  SELECT concat_ws(' ', doc.document_type, 'nº', doc.document_number, '—', doc.description)
                  FROM documents doc
                  WHERE doc.id = NULLIF(item.value->>'documentId', '')::integer
                ),
                'Item avulso'
              )
            ) ORDER BY item.ordinality)
            FROM jsonb_array_elements(section.value->'items') WITH ORDINALITY AS item(value, ordinality)
          ), '[]'::jsonb)
        ) ORDER BY section.ordinality)
        FROM jsonb_array_elements(a.sections) WITH ORDINALITY AS section(value, ordinality)
      ), '[]'::jsonb)
    ),
    'attendance', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'name', attendance.name, 'status', attendance.status,
        'registeredAt', attendance.registered_at::text
      ) ORDER BY attendance.name)
      FROM (
        SELECT DISTINCT ON (ea.user_id) u.name, ea.status, ea.registered_at, ea.id
        FROM event_attendance ea
        JOIN users u ON u.id = ea.user_id
        WHERE ea.event_id = e.id
        ORDER BY ea.user_id, ea.registered_at DESC NULLS LAST, ea.id DESC
      ) attendance
    ), '[]'::jsonb),
    'executedItemIds', COALESCE((
      SELECT jsonb_agg(selected.item_id ORDER BY selected.first_selected)
      FROM (
        SELECT details->>'itemId' AS item_id, min(id) AS first_selected
        FROM session_panel_control_events
        WHERE event_id = e.id
          AND action = 'select_item'
          AND NULLIF(details->>'itemId', '') IS NOT NULL
        GROUP BY details->>'itemId'
      ) selected
    ), '[]'::jsonb),
    'votingRounds', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'sequence', round.sequence, 'itemId', round.item_id,
        'itemTitle', COALESCE(
          NULLIF(item.value->>'title', ''),
          NULLIF(item.value->>'ementa', ''),
          (
            SELECT concat_ws(' ', act.activity_type, 'nº', act.activity_number, '—', act.description)
            FROM legislative_activities act
            WHERE act.id = NULLIF(item.value->>'activityId', '')::integer
          ),
          (
            SELECT concat_ws(' ', doc.document_type, 'nº', doc.document_number, '—', doc.description)
            FROM documents doc
            WHERE doc.id = NULLIF(item.value->>'documentId', '')::integer
          ),
          'Matéria da pauta'
        ),
        'closedAt', round.closed_at::text,
        'votes', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'name', voter.name, 'choice', vote.choice, 'receivedAt', vote.received_at::text
          ) ORDER BY voter.name, vote.received_at)
          FROM session_panel_votes vote
          JOIN users voter ON voter.id = vote.user_id
          WHERE vote.round_id = round.id
        ), '[]'::jsonb)
      ) ORDER BY round.closed_at, round.sequence)
      FROM session_panel_voting_rounds round
      LEFT JOIN LATERAL (
        SELECT agenda_item.value
        FROM jsonb_array_elements(a.sections) AS agenda_section(value),
             jsonb_array_elements(agenda_section.value->'items') AS agenda_item(value)
        WHERE agenda_item.value->>'id' = round.item_id
        LIMIT 1
      ) item ON true
      WHERE round.event_id = e.id AND round.status = 'closed' AND round.invalidated = false
        AND round.workflow->'disclosure'->>'authorizedAt' IS NOT NULL
    ), '[]'::jsonb)
  ) ORDER BY e.event_date DESC, e.event_number DESC), '[]'::jsonb) AS records
  FROM session_agendas a
  JOIN events e ON e.id = a.event_id
  LEFT JOIN session_panel_runtime execution_runtime ON execution_runtime.event_id=e.id
  WHERE e.category ILIKE 'Sessão%'
    AND a.revision > 0
    AND a.status IN ('concluida', 'arquivada')
    AND a.published_document_id IS NOT NULL
    AND (execution_runtime.voting_states->'__execution' IS NULL
      OR execution_runtime.voting_states->'__execution'->>'status' = 'finished')
    AND ($1::integer = 0 OR e.id = $1::integer)
`;

export class SessionReportRepository {
  constructor(private readonly sql: PanelSql) {}

  private async rawSession(eventId: number | null) {
    const rows = await this.sql(sessionRecordSql, [eventId ?? 0]);
    if (!Array.isArray(rows) || rows.length !== 1) {
      throw new Error("O banco não confirmou a consulta da sessão.");
    }
    return readRows<any>(rows[0], "records").map((record) => ({
      snapshot: buildSessionReportSnapshot(record),
    }));
  }

  async getSession(eventId: number) {
    const records = await this.rawSession(eventId);
    return records[0] ?? null;
  }

  async nextVersion(eventId: number) {
    const rows = await this.sql(`
      SELECT COALESCE(MAX(version), 0) + 1 AS next_version
      FROM session_report_versions
      WHERE event_id = $1::integer
    `, [eventId]);
    const next = Number(rows[0]?.next_version);
    if (!Number.isSafeInteger(next) || next < 1) throw new Error("Não foi possível identificar a próxima versão do relatório.");
    return next;
  }

  async list() {
    const [sessions, versionRows] = await Promise.all([
      this.rawSession(null),
      this.sql(`
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'id', report.id, 'eventId', report.event_id, 'version', report.version,
          'fileName', report.file_name, 'generatedAt', report.generated_at::text,
          'generatedBy', COALESCE(actor.name, report.generated_by)
        ) ORDER BY report.event_id, report.version DESC), '[]'::jsonb) AS records
        FROM session_report_versions report
        LEFT JOIN users actor ON actor.id = report.generated_by
      `),
    ]);
    const versions = readRows<any>(versionRows[0], "records");
    const versionsByEvent = new Map<number, any[]>();
    for (const version of versions) {
      const eventId = Number(version.eventId);
      const history = versionsByEvent.get(eventId) ?? [];
      history.push({
        id: Number(version.id),
        eventId,
        version: Number(version.version),
        fileName: String(version.fileName),
        generatedAt: String(version.generatedAt),
        generatedBy: String(version.generatedBy),
        downloadUrl: `/api/session-reports/${eventId}/versions/${Number(version.version)}/pdf`,
      });
      versionsByEvent.set(eventId, history);
    }
    return sessions.map((session) => ({
      ...session,
      versions: versionsByEvent.get(session.snapshot.event.id) ?? [],
    }));
  }

  async createVersion(input: {
    eventId: number;
    expectedVersion: number;
    snapshot: unknown;
    filePath: string;
    fileName: string;
    actorId: string;
  }) {
    const rows = await this.sql(`
      WITH next_version AS (
        SELECT COALESCE(MAX(version), 0) + 1 AS version
        FROM session_report_versions
        WHERE event_id = $1::integer
      ), inserted AS (
        INSERT INTO session_report_versions(
          event_id, version, snapshot, file_path, file_name, generated_by
        )
        SELECT $1::integer, next_version.version, $3::jsonb, $4::text, $5::varchar, $6::varchar
        FROM next_version
        WHERE next_version.version = $2::integer
        ON CONFLICT (event_id, version) DO NOTHING
        RETURNING id, event_id, version, file_name, generated_at
      )
      SELECT jsonb_build_object(
        'record', (SELECT to_jsonb(inserted) FROM inserted),
        'nextVersion', (SELECT version FROM next_version)
      ) AS result
    `, [
      input.eventId,
      input.expectedVersion,
      JSON.stringify(input.snapshot),
      input.filePath,
      input.fileName,
      input.actorId,
    ]);
    const result = readJson<any>(rows[0]?.result, null);
    const record = result?.record;
    if (!record) {
      throw new SessionReportConflictError(`A próxima versão disponível é ${Number(result?.nextVersion ?? 1)}. Atualize o histórico e tente novamente.`);
    }
    return {
      id: Number(record.id),
      eventId: Number(record.event_id),
      version: Number(record.version),
      fileName: String(record.file_name),
      generatedAt: String(record.generated_at),
      downloadUrl: `/api/session-reports/${Number(record.event_id)}/versions/${Number(record.version)}/pdf`,
    };
  }

  async getVersion(eventId: number, version: number) {
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', id, 'eventId', event_id, 'version', version,
        'snapshot', snapshot, 'filePath', file_path, 'fileName', file_name,
        'generatedAt', generated_at::text, 'generatedBy', generated_by
      )), '[]'::jsonb) AS records
      FROM session_report_versions
      WHERE event_id = $1::integer AND version = $2::integer
    `, [eventId, version]);
    return readRows<any>(rows[0], "records")[0] ?? null;
  }
}
