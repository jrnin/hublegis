import { sessionAgendaSectionsSchema } from "../../shared/sessionAgendas";
import { publicVotingStateSql } from "./votingSql";
import type {
  SessionPanelActivity,
  SessionPanelFile,
  SessionPanelRuntime,
  SessionPanelSpeaker,
} from "../../shared/councilorPanel";

export type SessionPanelActor = {
  id: string;
  role: string;
  isActive: boolean;
  legislatureId: number | null;
};

export type PanelSql = (query: string, params?: unknown[]) => Promise<any[]>;

type SessionRecord = {
  event: {
    id: number;
    eventNumber: number;
    eventDate: string;
    eventTime: string;
    category: string;
    status: string;
    description: string;
    location: string;
    legislatureId: number;
    isActionable: boolean;
  };
  agenda: {
    id: number;
    status: string;
    revision: number;
    sections: unknown;
    publishedDocumentId: number | null;
  };
  runtime: SessionPanelRuntime;
  attendance: { status: string; registeredAt: string | null } | null;
  activeRound: { id: string; sequence: number; itemId: string; eligible: boolean; ownVote: any | null; context?: any } | null;
  ownSpeakerRequest: SessionPanelSpeaker | null;
};

export class SessionPanelAccessError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "SessionPanelAccessError";
  }
}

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

function documentFile(document: any, eventId: number): SessionPanelFile {
  const id = Number(document.id);
  const hasFile = Boolean(document.hasFile);
  const fileUrl = hasFile ? `/api/councilor-panel/events/${eventId}/files/document/${id}` : null;
  return {
    id,
    activityId: document.activityId == null ? null : Number(document.activityId),
    documentNumber: Number(document.documentNumber),
    documentType: String(document.documentType ?? ""),
    category: document.category == null ? null : String(document.category),
    documentDate: String(document.documentDate ?? ""),
    description: String(document.description ?? ""),
    fileName: document.fileName == null ? null : String(document.fileName),
    hasFile,
    parentDocumentId: document.parentDocumentId == null ? null : Number(document.parentDocumentId),
    downloadUrl: fileUrl ? `${fileUrl}?download=true` : null,
    viewUrl: fileUrl,
  };
}

function documentRoot(document: SessionPanelFile, byId: Map<number, SessionPanelFile>) {
  const visited = new Set<number>();
  let current: SessionPanelFile | undefined = document;
  while (current?.parentDocumentId && !visited.has(current.id)) {
    visited.add(current.id);
    current = byId.get(current.parentDocumentId);
  }
  return current?.id ?? document.id;
}

const boardAuthoritySql = `(
  actor.role = 'admin'
  OR (
    actor.role = 'councilor'
    AND actor.legislature_id = e.legislature_id
    AND EXISTS (
      SELECT 1
      FROM board_members bm
      JOIN boards b ON b.id = bm.board_id
      WHERE bm.user_id = actor.id
        AND b.legislature_id = e.legislature_id
        AND e.event_date::date BETWEEN b.start_date AND b.end_date
    )
  )
)`;

export class SessionPanelRepository {
  constructor(private readonly sql: PanelSql) {}

  async publicDisplay(eventId: number | null = null) {
    const rows = await this.sql(`
      SELECT
        (
          SELECT jsonb_build_object(
            'event', jsonb_build_object(
              'eventNumber', e.event_number,
              'eventDate', e.event_date::text,
              'eventTime', e.event_time,
              'category', e.category,
              'status', e.status,
              'location', e.location
            ),
            'agendaStatus', a.status,
            'attendance', (
              SELECT jsonb_build_object(
                'callOpen',COALESCE(r.attendance_call_open,false),
                'total',totals.total,'present',totals.present,
                'minimum',q.minimum,
                'quorumReached',CASE WHEN q.minimum IS NULL THEN NULL ELSE totals.present >= q.minimum END
              )
              FROM (
                SELECT count(*)::integer AS total,
                  count(*) FILTER(WHERE latest.status='Presente')::integer AS present
                FROM users member
                JOIN legislatures legislature ON legislature.id=member.legislature_id
                  AND e.event_date::date BETWEEN legislature.start_date AND legislature.end_date
                LEFT JOIN LATERAL (
                  SELECT ea.status FROM event_attendance ea
                  WHERE ea.event_id=e.id AND ea.user_id=member.id
                  ORDER BY ea.registered_at DESC NULLS LAST,ea.id DESC LIMIT 1
                ) latest ON true
                WHERE member.role='councilor' AND member.is_active=true
                  AND member.legislature_id=e.legislature_id
              ) totals LEFT JOIN session_attendance_quorums q ON q.event_id=e.id
            ),
            'activeSpeaker', (
              SELECT jsonb_build_object(
                'name', u.name, 'photo', u.profile_image_url,
                'context', COALESCE(sr.speech_state->>'context', 'discussao'),
                'durationSeconds', COALESCE((sr.speech_state->>'durationSeconds')::integer, 300)
              )
              FROM session_panel_speaker_requests sr JOIN users u ON u.id = sr.user_id
              WHERE sr.id = r.active_speaker_request_id AND sr.event_id = e.id AND sr.status = 'speaking'
            ),
            'currentItem', CASE WHEN current_item.id IS NULL THEN NULL ELSE
              jsonb_build_object(
                'id', current_item.id,
                'title', current_item.title,
                'sectionTitle', current_item.section_title,
                'appreciationType', current_item.appreciation_type,
                'ementa',current_item.ementa,'author',current_item.author,'turn',current_item.turn
              )
            END,
            'runtime', jsonb_build_object(
              'votingState', ${publicVotingStateSql},
              'currentItemId', r.current_item_id,
              'timerStartedAt', r.timer_started_at::text,
              'timerElapsedSeconds', COALESCE(r.timer_elapsed_seconds, 0),
              'execution', CASE WHEN r.voting_states->'__execution' IS NULL THEN NULL ELSE jsonb_build_object(
                'status',r.voting_states->'__execution'->'status',
                'step',r.voting_states->'__execution'->'step',
                'startedAt',r.voting_states->'__execution'->'startedAt',
                'endedAt',r.voting_states->'__execution'->'endedAt',
                'suspendedAt',r.voting_states->'__execution'->'suspendedAt',
                'suspendedSeconds',r.voting_states->'__execution'->'suspendedSeconds'
              ) END,
              'activeVotingRound', CASE WHEN vr.id IS NULL THEN NULL
                ELSE jsonb_build_object('sequence', vr.sequence) END
            )
          )
          FROM session_agendas a
          JOIN events e ON e.id = a.event_id
          LEFT JOIN session_panel_runtime r ON r.event_id = e.id
          LEFT JOIN session_panel_voting_rounds vr
            ON vr.id = r.active_voting_round_id AND vr.status = 'open'
          LEFT JOIN LATERAL (
            SELECT
              item.value->>'id' AS id,
              COALESCE(
                NULLIF(item.value->>'title', ''),
                NULLIF(item.value->>'ementa', ''),
                'Matéria da pauta'
              ) AS title,
              section.value->>'title' AS section_title,
              item.value->>'appreciationType' AS appreciation_type,
              item.value->>'ementa' AS ementa,
              item.value->>'author' AS author,
              item.value->>'turn' AS turn
            FROM jsonb_array_elements(
              CASE WHEN jsonb_typeof(a.sections) = 'array' THEN a.sections ELSE '[]'::jsonb END
            ) AS section(value)
            CROSS JOIN LATERAL jsonb_array_elements(
              CASE WHEN jsonb_typeof(section.value->'items') = 'array'
                THEN section.value->'items' ELSE '[]'::jsonb END
            ) AS item(value)
            WHERE item.value->>'id' = r.current_item_id
            LIMIT 1
          ) current_item ON true
          WHERE e.category ILIKE 'Sessão%'
            AND ($1::integer = 0 OR e.id=$1)
            AND a.revision > 0
            AND (
              a.status = 'execucao'
              OR (a.status = 'publicada' AND e.event_date::date >= CURRENT_DATE)
              OR (a.status = 'concluida' AND e.event_date::date = CURRENT_DATE)
            )
          ORDER BY
            CASE WHEN a.status = 'execucao' THEN 0 ELSE 1 END,
            CASE WHEN a.status = 'publicada' THEN e.event_date END ASC NULLS LAST,
            e.event_number DESC
          LIMIT 1
        ) AS session,
        clock_timestamp()::text AS server_time
    `, [eventId ?? 0]);
    if (!Array.isArray(rows) || rows.length !== 1) {
      throw new Error("O banco não confirmou a consulta pública do painel da sessão.");
    }

    return {
      session: readJson<any>(rows[0]?.session, null),
      serverTime: String(rows[0]?.server_time ?? new Date().toISOString()),
    };
  }

  private async panelSessions(actor: SessionPanelActor) {
    const rows = await this.sql(`
      SELECT
        COALESCE(jsonb_agg(jsonb_build_object(
          'event', jsonb_build_object(
            'id', e.id, 'eventNumber', e.event_number, 'eventDate', e.event_date::text,
            'eventTime', e.event_time, 'category', e.category, 'status', e.status,
            'description', e.description, 'location', e.location,
            'legislatureId', e.legislature_id,
            'isActionable', e.event_date::date >= CURRENT_DATE
          ),
          'agenda', jsonb_build_object(
            'id', a.id, 'status', a.status, 'revision', a.revision,
            'sections', a.sections, 'publishedDocumentId', a.published_document_id
          ),
          'runtime', COALESCE((
            SELECT jsonb_build_object(
              'votingState', ${publicVotingStateSql},
              'revision', r.revision, 'currentItemId', r.current_item_id,
              'attendanceCallOpen', r.attendance_call_open,
              'speechRequestsOpen', r.speech_requests_open,
              'activeSpeakerRequestId', r.active_speaker_request_id,
              'timerStartedAt', r.timer_started_at::text,
            'timerElapsedSeconds', r.timer_elapsed_seconds,
            'execution', (r.voting_states->'__execution') - 'steps',
              'updatedAt', r.updated_at::text,
              'activeVotingRound', CASE WHEN vr.id IS NULL THEN NULL ELSE
                jsonb_build_object('id', vr.id, 'sequence', vr.sequence, 'itemId', vr.item_id) END
            )
            FROM session_panel_runtime r
            LEFT JOIN session_panel_voting_rounds vr
              ON vr.id = r.active_voting_round_id AND vr.status = 'open'
            WHERE r.event_id = e.id
          ), jsonb_build_object(
            'revision', 0, 'currentItemId', NULL, 'attendanceCallOpen', false,
            'speechRequestsOpen', false, 'activeSpeakerRequestId', NULL,
            'timerStartedAt', NULL, 'timerElapsedSeconds', 0, 'updatedAt', NULL,
            'activeVotingRound', NULL
          )),
          'attendance', (
            SELECT jsonb_build_object('status', ea.status, 'registeredAt', ea.registered_at::text)
            FROM event_attendance ea
            WHERE ea.event_id = e.id AND ea.user_id = $1
            ORDER BY ea.registered_at DESC NULLS LAST, ea.id DESC LIMIT 1
          ),
          'activeRound', (
            SELECT jsonb_build_object(
              'id', vr.id, 'sequence', vr.sequence, 'itemId', vr.item_id, 'context', vr.context,
              'eligible',EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(vr.context->'eligible','[]'::jsonb)) member(value) WHERE member.value->>'userId'=$1),
              'ownVote', (
                SELECT jsonb_build_object('id', v.id, 'choice', v.choice, 'receivedAt', v.received_at::text, 'voteRevision', v.vote_revision, 'source', v.source)
                FROM session_panel_votes v
                WHERE v.round_id = vr.id AND v.user_id = $1
              )
            )
            FROM session_panel_voting_rounds vr
            WHERE vr.id = (SELECT r.active_voting_round_id FROM session_panel_runtime r WHERE r.event_id = e.id)
              AND vr.status = 'open'
          ),
          'ownSpeakerRequest', (
            SELECT jsonb_build_object(
              'id', sr.id, 'name', u.name, 'itemId', sr.item_id,
              'status', sr.status, 'requestedAt', sr.requested_at::text
            )
            FROM session_panel_speaker_requests sr
            JOIN users u ON u.id = sr.user_id
            WHERE sr.event_id = e.id AND sr.user_id = $1
              AND sr.status IN ('requested', 'speaking')
            ORDER BY sr.requested_at DESC LIMIT 1
          )
        ) ORDER BY
          CASE WHEN e.status = 'Andamento' THEN 0
               WHEN e.event_date >= now() THEN 1 ELSE 2 END,
          CASE WHEN e.event_date >= now() THEN e.event_date END ASC NULLS LAST,
          CASE WHEN e.event_date < now() THEN e.event_date END DESC NULLS LAST,
          e.event_number DESC
        ), '[]'::jsonb) AS records,
        clock_timestamp()::text AS server_time
      FROM session_agendas a
      JOIN events e ON e.id = a.event_id
      JOIN users actor ON actor.id = $1
        AND actor.is_active = true
        AND actor.role = 'councilor'
        AND actor.legislature_id = e.legislature_id
      WHERE e.category ILIKE 'Sessão%'
        AND a.revision > 0
    `, [actor.id]);
    if (!Array.isArray(rows) || rows.length !== 1) {
      throw new Error("O banco não confirmou a consulta privada das sessões.");
    }
    return {
      sessions: readRows<SessionRecord>(rows[0], "records"),
      serverTime: String(rows[0]?.server_time ?? new Date().toISOString()),
    };
  }

  async panel(actor: SessionPanelActor) {
    if (!actor.isActive || actor.role !== "councilor" || !actor.legislatureId) {
      throw new SessionPanelAccessError(403, "O Painel do Vereador está disponível somente para contas ativas vinculadas a uma legislatura.");
    }

    const result = await this.panelSessions(actor);
    const sectionsByEvent = new Map<number, ReturnType<typeof sessionAgendaSectionsSchema.parse>>();
    const activityIds = new Set<number>();
    const documentIds = new Set<number>();

    for (const session of result.sessions) {
      const parsed = sessionAgendaSectionsSchema.safeParse(readJson(session.agenda.sections, []));
      if (!parsed.success) throw new Error("A pauta salva contém conteúdo inválido para consulta.");
      sectionsByEvent.set(Number(session.event.id), parsed.data);
      for (const section of parsed.data) {
        for (const item of section.items) {
          if (item.activityId) activityIds.add(item.activityId);
          if (item.documentId) documentIds.add(item.documentId);
        }
      }
      if (session.agenda.publishedDocumentId) documentIds.add(session.agenda.publishedDocumentId);
    }

    const activityRows = activityIds.size ? await this.sql(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', a.id, 'activityNumber', a.activity_number, 'activityType', a.activity_type,
        'exercise', a.exercicio, 'description', a.description, 'fileName', a.file_name,
        'hasFile', (a.file_path IS NOT NULL),
        'authors', COALESCE((
          SELECT jsonb_agg(u.name ORDER BY u.name)
          FROM legislative_activities_authors aa
          JOIN users u ON u.id = aa.user_id
          WHERE aa.activity_id = a.id
        ), '[]'::jsonb)
      )), '[]'::jsonb) AS records
      FROM legislative_activities a
      WHERE a.id = ANY($1::integer[])
    `, [Array.from(activityIds)]) : [{ records: [] }];
    const activityRowsParsed = readRows<any>(activityRows[0], "records");
    const activities = new Map<number, any>(activityRowsParsed.map((row) => [Number(row.id), row]));

    const linkedDocumentRows = activityIds.size ? await this.sql(`
      SELECT COALESCE(jsonb_agg(id), '[]'::jsonb) AS records
      FROM documents WHERE activity_id = ANY($1::integer[])
    `, [Array.from(activityIds)]) : [{ records: [] }];
    const linkedDocumentIds = readRows<number>(linkedDocumentRows[0], "records").map(Number);
    for (const id of linkedDocumentIds) documentIds.add(id);

    const documentRows = documentIds.size ? await this.sql(`
      WITH RECURSIVE related(id) AS (
        SELECT d.id FROM documents d WHERE d.id = ANY($1::integer[])
        UNION
        SELECT next_version.id
        FROM related r
        JOIN documents d ON d.id = r.id OR d.parent_document_id = r.id
        CROSS JOIN LATERAL (
          VALUES (CASE WHEN d.id = r.id THEN d.parent_document_id ELSE d.id END)
        ) AS next_version(id)
        WHERE next_version.id IS NOT NULL
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', d.id, 'documentNumber', d.document_number, 'documentType', d.document_type,
        'category', d.category, 'documentDate', d.document_date::text,
        'description', d.description, 'fileName', d.file_name,
        'hasFile', (d.file_path IS NOT NULL),
        'parentDocumentId', d.parent_document_id, 'activityId', d.activity_id
      ) ORDER BY d.document_date DESC, d.id DESC), '[]'::jsonb) AS records
      FROM documents d JOIN related r ON r.id = d.id
    `, [Array.from(documentIds)]) : [{ records: [] }];
    const docs = readRows<any>(documentRows[0], "records").map((row) => ({
      ...row,
      ...documentFile(row, 0),
    })) as SessionPanelFile[];
    const docsById = new Map<number, SessionPanelFile>(docs.map((doc) => [doc.id, doc]));
    const eventDocuments = new Map<number, SessionPanelFile[]>();
    for (const session of result.sessions) {
      const eventId = Number(session.event.id);
      eventDocuments.set(eventId, docs.map((doc) => documentFileForEvent(doc, eventId)));
    }

    const sessions = result.sessions.map((session) => {
      const eventId = Number(session.event.id);
      const sections = sectionsByEvent.get(eventId) ?? [];
      const files = eventDocuments.get(eventId) ?? [];
      const fileById = new Map(files.map((file) => [file.id, file]));
      let enrichedSections = sections.map((section) => ({
        ...section,
        items: section.items.map((item) => {
          const activity = item.activityId ? activities.get(item.activityId) : null;
          const linkedActivityDocuments = activity ? (() => {
            const activityRoots = new Set(
              files
                .filter((doc) => doc.activityId === Number(activity.id))
                .map((doc) => documentRoot(doc, docsById)),
            );
            return files.filter((doc) => activityRoots.has(documentRoot(doc, docsById)));
          })() : [];
          const activityView: SessionPanelActivity | null = activity ? {
            id: Number(activity.id),
            activityNumber: Number(activity.activityNumber),
            activityType: String(activity.activityType ?? ""),
            exercise: String(activity.exercise ?? ""),
            description: String(activity.description ?? ""),
            authors: readJson<string[]>(activity.authors, []),
            fileName: activity.fileName == null ? null : String(activity.fileName),
            hasFile: Boolean(activity.hasFile),
            downloadUrl: activity.hasFile ? `/api/councilor-panel/events/${eventId}/files/activity/${activity.id}?download=true` : null,
            viewUrl: activity.hasFile ? `/api/councilor-panel/events/${eventId}/files/activity/${activity.id}` : null,
            documents: linkedActivityDocuments,
          } : null;

          const directDocument = item.documentId ? fileById.get(item.documentId) ?? null : null;
          const relatedVersions = directDocument
            ? files.filter((doc) => documentRoot(doc, docsById) === documentRoot(directDocument, docsById))
            : [];
          return {
            ...item,
            sectionTitle: section.title,
            activity: activityView,
            document: directDocument,
            documentVersions: relatedVersions,
          };
        }),
      }));

      const frozen = session.activeRound?.context;
      if (frozen?.schemaVersion === 1 && frozen.item) {
        const prefix = `/api/session-voting/events/${eventId}/rounds/${session.activeRound!.id}/files`;
        const frozenDocuments = (frozen.documents ?? []).map((d: any) => ({
          ...documentFile({ ...d, hasFile: Boolean(d.filePath) }, eventId),
          viewUrl: d.filePath ? `${prefix}/document/${d.id}` : null,
          downloadUrl: d.filePath ? `${prefix}/document/${d.id}?download=true` : null,
        }));
        const act = frozen.activity;
        const frozenActivity = act ? {
          id: act.id, activityNumber: act.activityNumber, activityType: act.activityType, description: act.description,
          fileName: act.fileName, hasFile: Boolean(act.filePath),
          viewUrl: act.filePath ? `${prefix}/activity/${act.id}` : null,
          downloadUrl: act.filePath ? `${prefix}/activity/${act.id}?download=true` : null,
          documents: frozenDocuments,
        } : null;
        enrichedSections = enrichedSections.map(section => ({
          ...section, items: section.items.map(item => item.id !== frozen.item.id ? item : ({
            ...item, ...frozen.item, turn: frozen.policy?.turn ?? frozen.item.turn,
            activity: frozenActivity, documentVersions: frozenDocuments,
            document: frozenDocuments.find((d: any) => d.id === (frozen.policy?.versionDocumentId ?? frozen.item.documentId)) ?? null,
          })),
        }));
      }
      const publishedDocument = session.agenda.publishedDocumentId
        ? fileById.get(Number(session.agenda.publishedDocumentId)) ?? null
        : null;
      return {
        event: session.event,
        agenda: {
          id: Number(session.agenda.id),
          status: session.agenda.status,
          revision: Number(session.agenda.revision),
          sections: enrichedSections,
          publishedDocument,
        },
        runtime: normalizeRuntime(session.runtime),
        attendance: session.attendance,
        activeRound: session.activeRound ? {
          id: session.activeRound.id, sequence: session.activeRound.sequence, itemId: session.activeRound.itemId, eligible: session.activeRound.eligible, ownVote: session.activeRound.ownVote,
        } : null,
        ownSpeakerRequest: session.ownSpeakerRequest,
      };
    });

    const historyRows = sessions.length ? await this.sql(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', v.id, 'eventId', e.id, 'eventNumber', e.event_number,
        'eventDate', e.event_date::text, 'itemId', v.item_id,
        'itemTitle', COALESCE(agenda_item.value->>'title', agenda_item.value->>'ementa', 'Matéria da pauta'),
        'roundId', r.id, 'roundSequence', r.sequence,
        'choice', v.choice, 'receivedAt', v.received_at::text, 'voteRevision', v.vote_revision, 'source', v.source
      ) ORDER BY v.received_at DESC), '[]'::jsonb) AS records
      FROM session_panel_votes v
      JOIN session_panel_voting_rounds r ON r.id = v.round_id
      JOIN events e ON e.id = v.event_id
      JOIN users actor ON actor.id = $1 AND actor.is_active = true
        AND actor.role = 'councilor' AND actor.legislature_id = e.legislature_id
      LEFT JOIN session_agendas a ON a.event_id = e.id
      LEFT JOIN LATERAL (
        SELECT item.value
        FROM jsonb_array_elements(a.sections) AS section(value),
             jsonb_array_elements(section.value->'items') AS item(value)
        WHERE item.value->>'id' = v.item_id
        LIMIT 1
      ) agenda_item ON true
      WHERE v.user_id = $1
    `, [actor.id]) : [{ records: [] }];

    return {
      sessions,
      history: readRows<any>(historyRows[0], "records"),
      serverTime: result.serverTime,
    };
  }

  async controlSessions(actor: SessionPanelActor, includeHistory = false) {
    if (!actor.isActive) throw new SessionPanelAccessError(401, "Conta local ativa necessária.");
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'event', jsonb_build_object(
          'id', e.id, 'eventNumber', e.event_number, 'eventDate', e.event_date::text,
          'eventTime', e.event_time, 'category', e.category, 'status', e.status,
          'description', e.description, 'location', e.location, 'legislatureId', e.legislature_id,
          'isActionable', e.event_date::date >= CURRENT_DATE
        ),
        'agenda', jsonb_build_object('id', a.id, 'status', a.status, 'revision', a.revision, 'sections', a.sections),
        'runtime', COALESCE((
          SELECT jsonb_build_object(
            'votingState', COALESCE(r.voting_states->r.current_item_id, '{"phase":"waiting"}'::jsonb),
            'revision', r.revision, 'currentItemId', r.current_item_id,
            'attendanceCallOpen', r.attendance_call_open, 'speechRequestsOpen', r.speech_requests_open,
            'activeSpeakerRequestId', r.active_speaker_request_id,
            'activeVotingRound', CASE WHEN vr.id IS NULL THEN NULL ELSE
              jsonb_build_object('id', vr.id, 'sequence', vr.sequence, 'itemId', vr.item_id) END,
            'timerStartedAt', r.timer_started_at::text,
            'timerElapsedSeconds', r.timer_elapsed_seconds, 'updatedAt', r.updated_at::text,
            'execution', r.voting_states->'__execution'
          )
          FROM session_panel_runtime r
          LEFT JOIN session_panel_voting_rounds vr ON vr.id = r.active_voting_round_id AND vr.status = 'open'
          WHERE r.event_id = e.id
        ), jsonb_build_object(
          'revision', 0, 'currentItemId', NULL, 'attendanceCallOpen', false,
          'speechRequestsOpen', false, 'activeSpeakerRequestId', NULL,
          'activeVotingRound', NULL, 'timerStartedAt', NULL,
          'timerElapsedSeconds', 0, 'updatedAt', NULL
        )),
        'speakers', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', sr.id, 'name', u.name,
            'itemId', sr.item_id, 'status', sr.status, 'requestedAt', sr.requested_at::text
          ) ORDER BY CASE WHEN sr.status = 'speaking' THEN 0 ELSE 1 END, sr.requested_at, sr.id)
          FROM session_panel_speaker_requests sr
          JOIN users u ON u.id = sr.user_id
          WHERE sr.event_id = e.id AND sr.status IN ('requested', 'speaking')
        ), '[]'::jsonb),
        'activeVoteCount', COALESCE((
          SELECT count(*)::integer FROM session_panel_votes v
          JOIN session_panel_voting_rounds vr ON vr.id = v.round_id AND vr.status = 'open'
          WHERE vr.event_id = e.id
        ), 0),
        'attendanceSummary', jsonb_build_object(
          'totalCouncilors', (
            SELECT count(*)::integer FROM users councilor
            WHERE councilor.role = 'councilor' AND councilor.is_active = true
              AND councilor.legislature_id = e.legislature_id
          ),
          'confirmedPresent', (
            SELECT count(DISTINCT ea.user_id)::integer
            FROM event_attendance ea
            JOIN users councilor ON councilor.id = ea.user_id
            WHERE ea.event_id = e.id AND ea.status = 'Presente'
              AND ea.id=(SELECT latest.id FROM event_attendance latest WHERE latest.event_id=e.id AND latest.user_id=ea.user_id
                ORDER BY latest.registered_at DESC NULLS LAST,latest.id DESC LIMIT 1)
              AND councilor.role = 'councilor' AND councilor.is_active = true
              AND councilor.legislature_id = e.legislature_id
          )
        )
      ) ORDER BY e.event_date, e.event_number), '[]'::jsonb) AS records
      FROM events e
      JOIN session_agendas a ON a.event_id = e.id
      JOIN users actor ON actor.id = $1 AND actor.is_active = true
      WHERE e.category ILIKE 'Sessão%'
        AND a.revision > 0
        AND (a.status IN ('publicada', 'execucao') OR $2::boolean)
        AND ${boardAuthoritySql}
    `, [actor.id, includeHistory]);
    return readRows<any>(rows[0], "records").map((record) => normalizeControlRecord(record));
  }

  async control(eventId: number, actor: SessionPanelActor, includeHistory = false) {
    if (!actor.isActive) throw new SessionPanelAccessError(401, "Conta local ativa necessária.");
    const rows = await this.sql(`
      SELECT jsonb_build_object(
        'event', jsonb_build_object(
          'id', e.id, 'eventNumber', e.event_number, 'eventDate', e.event_date::text,
          'eventTime', e.event_time, 'category', e.category, 'status', e.status,
          'description', e.description, 'location', e.location, 'legislatureId', e.legislature_id,
          'isActionable', e.event_date::date >= CURRENT_DATE
        ),
        'agenda', jsonb_build_object('id', a.id, 'status', a.status, 'revision', a.revision, 'sections', a.sections),
        'runtime', COALESCE((
          SELECT jsonb_build_object(
            'votingState', COALESCE(r.voting_states->r.current_item_id, '{"phase":"waiting"}'::jsonb),
            'revision', r.revision, 'currentItemId', r.current_item_id,
            'attendanceCallOpen', r.attendance_call_open, 'speechRequestsOpen', r.speech_requests_open,
            'activeSpeakerRequestId', r.active_speaker_request_id,
            'activeVotingRound', CASE WHEN vr.id IS NULL THEN NULL ELSE
              jsonb_build_object('id', vr.id, 'sequence', vr.sequence, 'itemId', vr.item_id) END,
            'timerStartedAt', r.timer_started_at::text,
            'timerElapsedSeconds', r.timer_elapsed_seconds, 'updatedAt', r.updated_at::text,
            'execution', r.voting_states->'__execution'
          )
          FROM session_panel_runtime r
          LEFT JOIN session_panel_voting_rounds vr ON vr.id = r.active_voting_round_id AND vr.status = 'open'
          WHERE r.event_id = e.id
        ), jsonb_build_object(
          'revision', 0, 'currentItemId', NULL, 'attendanceCallOpen', false,
          'speechRequestsOpen', false, 'activeSpeakerRequestId', NULL,
          'activeVotingRound', NULL, 'timerStartedAt', NULL,
          'timerElapsedSeconds', 0, 'updatedAt', NULL
        )),
        'speakers', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', sr.id, 'name', u.name,
            'itemId', sr.item_id, 'status', sr.status, 'requestedAt', sr.requested_at::text
          ) ORDER BY CASE WHEN sr.status = 'speaking' THEN 0 ELSE 1 END, sr.requested_at, sr.id)
          FROM session_panel_speaker_requests sr
          JOIN users u ON u.id = sr.user_id
          WHERE sr.event_id = e.id AND sr.status IN ('requested', 'speaking')
        ), '[]'::jsonb),
        'activeVoteCount', COALESCE((
          SELECT count(*)::integer FROM session_panel_votes v
          JOIN session_panel_voting_rounds vr ON vr.id = v.round_id AND vr.status = 'open'
          WHERE vr.event_id = e.id
        ), 0),
        'attendanceSummary', jsonb_build_object(
          'totalCouncilors', (
            SELECT count(*)::integer FROM users councilor
            WHERE councilor.role = 'councilor' AND councilor.is_active = true
              AND councilor.legislature_id = e.legislature_id
          ),
          'confirmedPresent', (
            SELECT count(DISTINCT ea.user_id)::integer
            FROM event_attendance ea
            JOIN users councilor ON councilor.id = ea.user_id
            WHERE ea.event_id = e.id AND ea.status = 'Presente'
              AND ea.id=(SELECT latest.id FROM event_attendance latest WHERE latest.event_id=e.id AND latest.user_id=ea.user_id
                ORDER BY latest.registered_at DESC NULLS LAST,latest.id DESC LIMIT 1)
              AND councilor.role = 'councilor' AND councilor.is_active = true
              AND councilor.legislature_id = e.legislature_id
          )
        )
      ) AS record
      FROM events e
      JOIN session_agendas a ON a.event_id = e.id
      JOIN users actor ON actor.id = $2 AND actor.is_active = true
      WHERE e.id = $1
        AND e.category ILIKE 'Sessão%'
        AND a.revision > 0
        AND (a.status IN ('publicada', 'execucao') OR $3::boolean)
        AND ${boardAuthoritySql}
    `, [eventId, actor.id, includeHistory]);
    const record = readJson<any>(rows[0]?.record, null);
    if (!record) throw new SessionPanelAccessError(404, "Sessão não encontrada ou acesso não autorizado.");
    return normalizeControlRecord(record);
  }

  async fileSource(
    eventId: number,
    kind: "activity" | "document",
    sourceId: number,
    actor: SessionPanelActor,
  ) {
    if (!actor.isActive || actor.role !== "councilor" || !actor.legislatureId) {
      throw new SessionPanelAccessError(403, "Acesso ao arquivo não autorizado.");
    }
    const query = kind === "activity" ? `
      SELECT a.file_path AS file_path, a.file_name AS file_name, a.file_type AS file_type
      FROM session_agendas g
      JOIN events e ON e.id = g.event_id
      JOIN users actor ON actor.id = $3 AND actor.is_active = true
        AND actor.role = 'councilor' AND actor.legislature_id = e.legislature_id
      JOIN legislative_activities a ON a.id = $2
      WHERE e.id = $1 AND e.category ILIKE 'Sessão%' AND g.revision > 0
        AND EXISTS (
          SELECT 1
          FROM jsonb_array_elements(g.sections) AS section(value),
            jsonb_array_elements(section.value->'items') AS item(value)
          WHERE item.value->>'kind' = 'activity' AND (item.value->>'activityId')::integer = a.id
        )
      LIMIT 1
    ` : `
      WITH RECURSIVE agenda_documents(id) AS (
        SELECT item.value->>'documentId'
        FROM session_agendas g
        JOIN events e ON e.id = g.event_id
        JOIN users actor ON actor.id = $3 AND actor.is_active = true
          AND actor.role = 'councilor' AND actor.legislature_id = e.legislature_id
        CROSS JOIN LATERAL jsonb_array_elements(g.sections) AS section(value)
        CROSS JOIN LATERAL jsonb_array_elements(section.value->'items') AS item(value)
        WHERE e.id = $1 AND e.category ILIKE 'Sessão%' AND g.revision > 0
          AND item.value->>'kind' = 'document' AND item.value ? 'documentId'
        UNION
        SELECT g.published_document_id::text
        FROM session_agendas g
        JOIN events e ON e.id = g.event_id
        JOIN users actor ON actor.id = $3 AND actor.is_active = true
          AND actor.role = 'councilor' AND actor.legislature_id = e.legislature_id
        WHERE e.id = $1 AND e.category ILIKE 'Sessão%' AND g.revision > 0
          AND g.published_document_id IS NOT NULL
        UNION
        SELECT d.id::text
        FROM session_agendas g
        JOIN events e ON e.id = g.event_id
        JOIN users actor ON actor.id = $3 AND actor.is_active = true
          AND actor.role = 'councilor' AND actor.legislature_id = e.legislature_id
        CROSS JOIN LATERAL jsonb_array_elements(g.sections) AS section(value)
        CROSS JOIN LATERAL jsonb_array_elements(section.value->'items') AS item(value)
        JOIN documents d ON d.activity_id = (item.value->>'activityId')::integer
        WHERE e.id = $1 AND e.category ILIKE 'Sessão%' AND g.revision > 0
          AND item.value->>'kind' = 'activity' AND item.value ? 'activityId'
      ), related(id) AS (
        SELECT id::integer FROM agenda_documents
        UNION
        SELECT next_version.id
        FROM related r
        JOIN documents d ON d.id = r.id OR d.parent_document_id = r.id
        CROSS JOIN LATERAL (
          VALUES (CASE WHEN d.id = r.id THEN d.parent_document_id ELSE d.id END)
        ) AS next_version(id)
        WHERE next_version.id IS NOT NULL
      )
      SELECT d.file_path, d.file_name, d.file_type
      FROM related r JOIN documents d ON d.id = r.id
      WHERE d.id = $2
      LIMIT 1
    `;
    const rows = await this.sql(query, [eventId, sourceId, actor.id]);
    const file = rows[0];
    if (!file || typeof file.file_path !== "string" || !file.file_path) {
      throw new SessionPanelAccessError(404, "O arquivo não está vinculado a uma pauta disponível para este mandato.");
    }
    return {
      filePath: String(file.file_path),
      fileName: String(file.file_name ?? "documento"),
      fileType: String(file.file_type ?? "application/octet-stream"),
    };
  }

  async isActivityInOpenSessionVote(eventId: number, activityId: number) {
    const rows = await this.sql(`
      SELECT EXISTS(
        SELECT 1
        FROM session_panel_runtime r
        JOIN session_agendas a ON a.event_id = r.event_id
        JOIN events e ON e.id = r.event_id
        JOIN session_panel_voting_rounds vr ON vr.id = r.active_voting_round_id AND vr.status = 'open'
        CROSS JOIN LATERAL jsonb_array_elements(a.sections) AS section(value)
        CROSS JOIN LATERAL jsonb_array_elements(section.value->'items') AS item(value)
        WHERE e.id = $1 AND e.category ILIKE 'Sessão%'
          AND a.status = 'execucao'
          AND vr.item_id = item.value->>'id'
          AND item.value->>'kind' = 'activity'
          AND (item.value->>'activityId')::integer = $2
      ) AS open
    `, [eventId, activityId]);
    return rows[0]?.open === true || rows[0]?.open === "true";
  }

  async isActivityManagedBySession(eventId: number, activityId: number) {
    const rows = await this.sql(`
      SELECT EXISTS (
        SELECT 1 FROM session_agendas a JOIN events e ON e.id = a.event_id
        CROSS JOIN LATERAL jsonb_array_elements(a.sections) section(value)
        CROSS JOIN LATERAL jsonb_array_elements(section.value->'items') item(value)
        WHERE e.id = $1 AND e.category ILIKE 'Sessão%' AND a.revision > 0
          AND item.value->>'kind' = 'activity' AND NULLIF(item.value->>'activityId', '')::integer = $2
      ) AS managed
    `, [eventId, activityId]);
    return rows[0]?.managed === true || rows[0]?.managed === "true";
  }

  async isDocumentManagedBySession(documentId: number) {
    const rows = await this.sql(`
      WITH RECURSIVE family AS (
        SELECT id,parent_document_id,activity_id FROM documents WHERE id=$1
        UNION
        SELECT d.id,d.parent_document_id,d.activity_id FROM documents d JOIN family f ON d.id=f.parent_document_id OR d.parent_document_id=f.id
      )
      SELECT EXISTS (
        SELECT 1 FROM session_agendas a JOIN events e ON e.id = a.event_id
        CROSS JOIN LATERAL jsonb_array_elements(a.sections) section(value)
        CROSS JOIN LATERAL jsonb_array_elements(section.value->'items') item(value)
        WHERE e.category ILIKE 'Sessão%' AND a.revision > 0
          AND (
            NULLIF(item.value->>'documentId', '')::integer IN (SELECT id FROM family) OR EXISTS (
              SELECT 1 FROM family d WHERE d.activity_id IS NOT NULL
                AND d.activity_id = NULLIF(item.value->>'activityId', '')::integer
            )
          )
      ) AS managed
    `, [documentId]);
    return rows[0]?.managed === true || rows[0]?.managed === "true";
  }

  async isActivityInPastSession(eventId: number, activityId: number) {
    const rows = await this.sql(`
      SELECT EXISTS(
        SELECT 1
        FROM session_agendas a
        JOIN events e ON e.id = a.event_id
        CROSS JOIN LATERAL jsonb_array_elements(a.sections) AS section(value)
        CROSS JOIN LATERAL jsonb_array_elements(section.value->'items') AS item(value)
        WHERE e.id = $1
          AND e.category ILIKE 'Sessão%'
          AND e.event_date::date < CURRENT_DATE
          AND a.revision > 0
          AND item.value->>'kind' = 'activity'
          AND (item.value->>'activityId')::integer = $2
      ) AS blocked
    `, [eventId, activityId]);
    return rows[0]?.blocked === true || rows[0]?.blocked === "true";
  }

  async publicVotes(eventId: number) {
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'sequence', r.sequence,
        'itemTitle', COALESCE(
          NULLIF(agenda_item.value->>'title', ''),
          NULLIF(agenda_item.value->>'ementa', ''),
          'Matéria da pauta'
        ),
        'votes', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'name', u.name,
            'position', CASE WHEN v.choice = 'A_FAVOR' THEN 'A favor' WHEN v.choice = 'CONTRA' THEN 'Contra' ELSE 'Abstenção' END
          ) ORDER BY u.name, v.received_at)
          FROM session_panel_votes v
          JOIN users u ON u.id = v.user_id
          WHERE v.round_id = r.id
        ), '[]'::jsonb)
      ) ORDER BY r.closed_at, r.sequence), '[]'::jsonb) AS records
      FROM session_panel_voting_rounds r
      JOIN events e ON e.id = r.event_id
      JOIN session_agendas a ON a.event_id = e.id
      LEFT JOIN LATERAL (
        SELECT item.value
        FROM jsonb_array_elements(a.sections) AS section(value),
             jsonb_array_elements(section.value->'items') AS item(value)
        WHERE item.value->>'id' = r.item_id
        LIMIT 1
      ) agenda_item ON true
      WHERE e.id = $1
        AND e.category ILIKE 'Sessão%'
        AND r.status = 'closed'
        AND r.invalidated = false
        AND r.workflow->'disclosure'->>'authorizedAt' IS NOT NULL
        AND a.published_document_id IS NOT NULL
        AND a.status IN ('publicada', 'execucao', 'concluida', 'arquivada', 'cancelada')
    `, [eventId]);
    return readRows<any>(rows[0], "records");
  }
}

function documentFileForEvent(document: SessionPanelFile, eventId: number): SessionPanelFile {
  const baseUrl = `/api/councilor-panel/events/${eventId}/files/document/${document.id}`;
  return {
    ...document,
    downloadUrl: document.hasFile ? `${baseUrl}?download=true` : null,
    viewUrl: document.hasFile ? baseUrl : null,
  };
}

function normalizeRuntime(runtime: any): SessionPanelRuntime {
  const value = readJson<any>(runtime, {});
  return {
    votingState: value.votingState ?? { phase: "waiting" },
    revision: Number(value.revision ?? 0),
    currentItemId: value.currentItemId == null ? null : String(value.currentItemId),
    attendanceCallOpen: value.attendanceCallOpen === true,
    speechRequestsOpen: value.speechRequestsOpen === true,
    activeSpeakerRequestId: value.activeSpeakerRequestId == null ? null : String(value.activeSpeakerRequestId),
    activeVotingRound: value.activeVotingRound
      ? {
        id: String(value.activeVotingRound.id),
        sequence: Number(value.activeVotingRound.sequence),
        itemId: String(value.activeVotingRound.itemId),
      }
      : null,
    timerStartedAt: value.timerStartedAt == null ? null : String(value.timerStartedAt),
    timerElapsedSeconds: Number(value.timerElapsedSeconds ?? 0),
    execution: value.execution ?? null,
    updatedAt: value.updatedAt == null ? null : String(value.updatedAt),
  };
}

function normalizeControlRecord(record: any) {
  const agenda = record.agenda ?? {};
  const sections = sessionAgendaSectionsSchema.parse(readJson(agenda.sections, []));
  return {
    event: {
      ...record.event,
      isActionable: record.event?.isActionable === true,
    },
    agenda: {
      id: Number(agenda.id),
      status: String(agenda.status ?? ""),
      revision: Number(agenda.revision ?? 0),
      sections,
    },
    runtime: normalizeRuntime(record.runtime),
    speakers: readJson<SessionPanelSpeaker[]>(record.speakers, []),
    activeVoteCount: Number(record.activeVoteCount ?? 0),
    attendanceSummary: readJson(record.attendanceSummary, { totalCouncilors: 0, confirmedPresent: 0 }),
  };
}
