import type { SessionAgendaSection, SessionAgendaStatus } from "../../shared/sessionAgendas";

export type AgendaSql = (query: string, params?: unknown[]) => Promise<any[]>;
export class SessionAgendaNotFoundError extends Error {}
export class SessionAgendaConflictError extends Error {}

export type AgendaAction =
  | "created"
  | "saved"
  | "submit_review"
  | "return_to_draft"
  | "start_execution"
  | "complete"
  | "archive"
  | "cancel"
  | "publish"
  | "retify";

function jsonArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === "string") {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed as T[];
  }
  throw new Error("O banco retornou uma lista de pautas inválida.");
}

function normalizeRecord(value: any) {
  if (!value) return null;
  const rawAgenda = value.agenda;
  const rawDocument = value.publishedDocument;
  return {
    ...value,
    agenda: {
      id: Number(rawAgenda.id),
      eventId: Number(rawAgenda.event_id),
      status: rawAgenda.status,
      revision: Number(rawAgenda.revision),
      sections: rawAgenda.sections,
      publishedDocumentId: rawAgenda.published_document_id == null ? null : Number(rawAgenda.published_document_id),
      createdBy: rawAgenda.created_by,
      updatedBy: rawAgenda.updated_by,
      createdAt: rawAgenda.created_at,
      updatedAt: rawAgenda.updated_at,
    },
    publishedDocument: rawDocument ? {
      id: Number(rawDocument.id),
      documentNumber: Number(rawDocument.document_number),
      documentType: rawDocument.document_type,
      documentDate: rawDocument.document_date,
      authorType: rawDocument.author_type,
      description: rawDocument.description,
      filePath: rawDocument.file_path,
      fileName: rawDocument.file_name,
      fileType: rawDocument.file_type,
      status: rawDocument.status,
      eventId: rawDocument.event_id == null ? null : Number(rawDocument.event_id),
      parentDocumentId: rawDocument.parent_document_id == null ? null : Number(rawDocument.parent_document_id),
    } : null,
  };
}

export class SessionAgendaRepository {
  constructor(private readonly sql: AgendaSql) {}

  async list() {
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'agenda', to_jsonb(a),
        'event', jsonb_build_object(
          'id', e.id, 'eventNumber', e.event_number, 'eventDate', e.event_date::text,
          'eventTime', e.event_time, 'category', e.category, 'status', e.status,
          'description', e.description, 'location', e.location
        ),
        'publishedDocument', CASE WHEN d.id IS NULL THEN NULL ELSE to_jsonb(d) END
      ) ORDER BY e.event_date DESC, e.event_number DESC), '[]'::jsonb) AS records
      FROM session_agendas a
      JOIN events e ON e.id = a.event_id
      LEFT JOIN documents d ON d.id = a.published_document_id
    `);
    return jsonArray(rows[0]?.records).map(normalizeRecord);
  }

  async get(id: number) {
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'agenda', to_jsonb(a),
        'event', jsonb_build_object(
          'id', e.id, 'eventNumber', e.event_number, 'eventDate', e.event_date::text,
          'eventTime', e.event_time, 'category', e.category, 'status', e.status,
          'description', e.description, 'location', e.location
        ),
        'publishedDocument', CASE WHEN d.id IS NULL THEN NULL ELSE to_jsonb(d) END
      )), '[]'::jsonb) AS records
      FROM session_agendas a
      JOIN events e ON e.id = a.event_id
      LEFT JOIN documents d ON d.id = a.published_document_id
      WHERE a.id = $1::integer
    `, [id]);
    return normalizeRecord(jsonArray(rows[0]?.records)[0]);
  }

  async getByEvent(eventId: number) {
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'agenda', to_jsonb(a),
        'event', jsonb_build_object(
          'id', e.id, 'eventNumber', e.event_number, 'eventDate', e.event_date::text,
          'eventTime', e.event_time, 'category', e.category, 'status', e.status,
          'description', e.description, 'location', e.location
        ),
        'publishedDocument', CASE WHEN d.id IS NULL THEN NULL ELSE to_jsonb(d) END
      )), '[]'::jsonb) AS records
      FROM session_agendas a
      JOIN events e ON e.id = a.event_id
      LEFT JOIN documents d ON d.id = a.published_document_id
      WHERE a.event_id = $1::integer
    `, [eventId]);
    return normalizeRecord(jsonArray(rows[0]?.records)[0]);
  }

  async history(id: number) {
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(
        to_jsonb(h) || jsonb_build_object('actor_name', COALESCE(u.name, h.actor_id))
        ORDER BY h.created_at DESC, h.id DESC
      ), '[]'::jsonb) AS records
      FROM session_agenda_history h
      LEFT JOIN users u ON u.id = h.actor_id
      WHERE h.agenda_id = $1::integer
    `, [id]);
    return jsonArray<any>(rows[0]?.records).map((record) => ({
      id: Number(record.id),
      agendaId: Number(record.agenda_id),
      action: record.action,
      fromStatus: record.from_status,
      toStatus: record.to_status,
      justification: record.justification,
      snapshot: record.snapshot,
      actorId: record.actor_id,
      actorName: record.actor_name,
      createdAt: record.created_at,
    }));
  }

  async create(eventId: number, actorId: string) {
    const rows = await this.sql(`
      WITH created AS (
        INSERT INTO session_agendas(event_id, status, revision, sections, created_by, updated_by)
        VALUES ($1::integer, 'rascunho', 0,
          '[{"id":"expediente","title":"Expediente","items":[]},{"id":"ordem-do-dia","title":"Ordem do Dia","items":[]}]'::jsonb,
          $2::varchar, $2::varchar)
        RETURNING *
      ), history AS (
        INSERT INTO session_agenda_history(agenda_id, action, from_status, to_status, snapshot, actor_id)
        SELECT id, 'created', NULL, status,
          jsonb_build_object('revision', revision, 'sections', sections, 'publishedDocumentId', published_document_id),
          $2::varchar FROM created
      )
      SELECT COALESCE(jsonb_agg(id), '[]'::jsonb) AS ids FROM created
    `, [eventId, actorId]);
    const ids = jsonArray<number>(rows[0]?.ids);
    if (!ids.length) throw new SessionAgendaConflictError("Não foi possível criar a pauta para este evento.");
    return this.get(Number(ids[0]));
  }

  async save(id: number, expectedRevision: number, sections: SessionAgendaSection[], actorId: string) {
    const rows = await this.sql(`
      WITH changed AS (
        UPDATE session_agendas
        SET sections = $3::jsonb, revision = revision + 1, updated_by = $4::varchar, updated_at = now()
        WHERE id = $1::integer AND revision = $2::integer AND status IN ('rascunho', 'revisao')
        RETURNING *
      ), history AS (
        INSERT INTO session_agenda_history(agenda_id, action, from_status, to_status, snapshot, actor_id)
        SELECT id, 'saved', status, status,
          jsonb_build_object('revision', revision, 'sections', sections, 'publishedDocumentId', published_document_id),
          $4::varchar FROM changed
      )
      SELECT COALESCE(jsonb_agg(to_jsonb(changed)), '[]'::jsonb) AS records FROM changed
    `, [id, expectedRevision, JSON.stringify(sections), actorId]);
    const records = jsonArray(rows[0]?.records);
    if (!records.length) throw new SessionAgendaConflictError("A pauta mudou ou não está mais editável. Recarregue antes de continuar.");
    return this.get(id);
  }

  async transition(
    id: number,
    expectedRevision: number,
    fromStatus: SessionAgendaStatus,
    toStatus: SessionAgendaStatus,
    action: Exclude<AgendaAction, "created" | "saved" | "publish" | "retify">,
    justification: string,
    actorId: string,
  ) {
    const rows = await this.sql(`
      WITH changed AS (
        UPDATE session_agendas
        SET status = $4::varchar, revision = revision + 1, updated_by = $7::varchar, updated_at = now()
        WHERE id = $1::integer AND revision = $2::integer AND status = $3::varchar
        RETURNING *
      ), suspended_document AS (
        UPDATE documents d SET status = 'Suspenso', updated_at = now()
        FROM changed c
        WHERE $5::varchar = 'cancel' AND d.id = c.published_document_id
        RETURNING d.id
      ), history AS (
        INSERT INTO session_agenda_history(agenda_id, action, from_status, to_status, justification, snapshot, actor_id)
        SELECT id, $5::varchar, $3::varchar, status, NULLIF($6::text, ''),
          jsonb_build_object('revision', revision, 'sections', sections, 'publishedDocumentId', published_document_id),
          $7::varchar FROM changed
      )
      SELECT COALESCE(jsonb_agg(to_jsonb(changed)), '[]'::jsonb) AS records FROM changed
    `, [id, expectedRevision, fromStatus, toStatus, action, justification, actorId]);
    if (!jsonArray(rows[0]?.records).length) {
      throw new SessionAgendaConflictError("O estado da pauta foi alterado. Recarregue antes de continuar.");
    }
    return this.get(id);
  }

  async publish(
    id: number,
    expectedRevision: number,
    actorId: string,
    file: { path: string; name: string; mimeType: string },
    mode: "publish" | "retify",
    justification = "",
    sections?: SessionAgendaSection[],
  ) {
    const requiredStatus = mode === "publish" ? "revisao" : "publicada";
    const year = new Date().getFullYear();
    const rows = await this.sql(`
      WITH eligible AS (
        SELECT id, event_id, status, revision, published_document_id, sections
        FROM session_agendas
        WHERE id = $1::integer AND revision = $2::integer AND status = $3::varchar
        FOR UPDATE
      ), number_lock AS (
        SELECT pg_advisory_xact_lock(18473, $4::integer) AS locked
      ), next_number AS (
        SELECT COALESCE(MAX(document_number), 0) + 1 AS document_number
        FROM documents
        WHERE document_date >= make_date($4::integer, 1, 1)
          AND document_date < make_date($4::integer + 1, 1, 1)
      ), old_document AS (
        UPDATE documents d SET status = 'Alterada', updated_at = now()
        FROM eligible e
        WHERE d.id = e.published_document_id AND e.published_document_id IS NOT NULL
        RETURNING d.id
      ), new_document AS (
        INSERT INTO documents(
          document_number, document_type, document_date, exercicio, author_type, description,
          file_path, file_name, file_type, status, event_id, parent_document_id
        )
        SELECT n.document_number, 'Pauta', now(), $4::varchar, 'Legislativo',
          'Pauta da ' || ev.category || ' nº ' || ev.event_number::text,
          $5::varchar, $6::varchar, $7::varchar, 'Vigente', e.event_id,
          CASE WHEN previous.id IS NULL THEN NULL ELSE COALESCE(previous.parent_document_id, previous.id) END
        FROM eligible e
        JOIN events ev ON ev.id = e.event_id
        CROSS JOIN next_number n
        CROSS JOIN number_lock
        CROSS JOIN (SELECT count(*) AS updated FROM old_document) old
        LEFT JOIN documents previous ON previous.id = e.published_document_id
        RETURNING id
      ), changed AS (
        UPDATE session_agendas a
        SET status = 'publicada',
            revision = a.revision + 1,
            sections = COALESCE(NULLIF($8::text, '')::jsonb, a.sections),
            published_document_id = (SELECT id FROM new_document),
            updated_by = $9::varchar,
            updated_at = now()
        FROM eligible e, new_document d
        WHERE a.id = e.id
        RETURNING a.*
      ), history AS (
        INSERT INTO session_agenda_history(agenda_id, action, from_status, to_status, justification, snapshot, actor_id)
        SELECT c.id, $10::varchar, e.status, c.status, NULLIF($11::text, ''),
          jsonb_build_object('revision', c.revision, 'sections', c.sections,
            'publishedDocumentId', c.published_document_id),
          $9::varchar
        FROM changed c JOIN eligible e ON e.id = c.id
      ), notifications AS (
        INSERT INTO session_agenda_notifications(
          agenda_id, event_id, published_document_id, recipient_user_id,
          message, link_path, recipient_email, email_status
        )
        SELECT c.id, c.event_id, c.published_document_id, recipient.id,
          'A pauta da ' || e.category || ' nº ' || e.event_number::text ||
            ', em ' || to_char(e.event_date::date, 'DD/MM/YYYY') || ', ' ||
            CASE WHEN $10::varchar = 'retify' THEN 'foi retificada' ELSE 'foi publicada' END ||
            ' e está disponível para leitura prévia.',
          '/eventos/' || c.event_id::text || '#pauta',
          NULLIF(BTRIM(recipient.email), ''),
          CASE WHEN NULLIF(BTRIM(recipient.email), '') IS NULL THEN 'skipped' ELSE 'pending' END
        FROM changed c
        JOIN events e ON e.id = c.event_id AND e.category ILIKE 'Sessão%'
        JOIN users recipient ON recipient.role = 'councilor'
          AND recipient.is_active = true
          AND recipient.legislature_id = e.legislature_id
        ON CONFLICT (published_document_id, recipient_user_id) DO NOTHING
        RETURNING id
      ), notification_total AS (
        SELECT count(*)::integer AS total FROM notifications
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'agenda', to_jsonb(c), 'documentId', d.id,
        'notificationsCreated', notification_total.total
      )), '[]'::jsonb) AS records
      FROM changed c CROSS JOIN new_document d CROSS JOIN notification_total
    `, [
      id, expectedRevision, requiredStatus, String(year),
      file.path, file.name, file.mimeType, sections ? JSON.stringify(sections) : "",
      actorId, mode, justification,
    ]);
    const records = jsonArray<{ agenda: unknown; documentId: number }>(rows[0]?.records);
    if (!records.length) throw new SessionAgendaConflictError("A pauta mudou de estado. Recarregue antes de publicar.");
    return { ...(await this.get(id) as object), documentId: Number(records[0].documentId) };
  }
}
