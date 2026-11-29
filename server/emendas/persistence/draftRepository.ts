import type {
  DraftBundle,
  DraftDetail,
  DraftListQuery,
  DraftRecord,
  DraftRepository,
  DraftUpdateBundle,
} from "../application/drafts";
import {
  draftHistoryEntrySchema,
  draftRecordSchema,
} from "../application/drafts";

export interface DraftSql {
  query(text: string, params?: unknown[]): Promise<unknown>;
}

function decodeRecords<T>(result: unknown): T[] {
  const rows = Array.isArray(result)
    ? result
    : result && typeof result === "object" &&
        Array.isArray((result as { rows?: unknown[] }).rows)
      ? (result as { rows: unknown[] }).rows
      : null;
  if (!rows || rows.length !== 1 || !rows[0] || typeof rows[0] !== "object") {
    throw new Error("Resposta inválida do repositório de Emendas.");
  }
  let records = (rows[0] as { records?: unknown }).records;
  if (typeof records === "string") {
    try {
      records = JSON.parse(records);
    } catch {
      throw new Error("O repositório de Emendas retornou JSON inválido.");
    }
  }
  if (!Array.isArray(records)) {
    throw new Error("O repositório de Emendas não retornou uma lista.");
  }
  return records as T[];
}

const envelope = (selection: string) =>
  `SELECT COALESCE(jsonb_agg(records), '[]'::jsonb) AS records FROM (${selection}) records`;

const searchFilter = `(
  $3::text = '' OR lower(concat_ws(' ',
    snapshot->>'number',
    snapshot->>'description',
    snapshot->>'justification',
    snapshot#>>'{recipient,displayName}',
    snapshot->>'applicationArea',
    snapshot->>'destinationObject'
  )) LIKE '%' || lower($3::text) || '%'
)`;

export class PostgresDraftRepository implements DraftRepository {
  constructor(private readonly sql: DraftSql) {}

  async list(
    scope: { municipalityId: string; organizationId: string },
    query: DraftListQuery,
  ): Promise<{ items: DraftRecord[]; total: number }> {
    const result = await this.sql.query(envelope(`WITH latest AS (
      SELECT DISTINCT ON (a.id)
        a.id, a.updated_at, a.status, r.snapshot
      FROM emendas_amendments a
      JOIN emendas_amendment_revisions r
        ON r.municipality_id = a.municipality_id
       AND r.organization_id = a.organization_id
       AND r.amendment_id = a.id
       AND r.version = a.version
      WHERE a.municipality_id = $1::uuid
        AND a.organization_id = $2::uuid
    ), filtered AS MATERIALIZED (
      SELECT * FROM latest
      WHERE ($4::integer IS NULL OR (snapshot->>'exerciseYear')::integer = $4::integer)
        AND ($5::text = '' OR status = $5::text)
        AND ${searchFilter}
    ), page AS (
      SELECT snapshot, updated_at, id FROM filtered
      ORDER BY updated_at DESC, id
      LIMIT $6::integer OFFSET $7::integer
    )
    SELECT jsonb_build_object(
      'items', COALESCE((SELECT jsonb_agg(snapshot ORDER BY updated_at DESC, id) FROM page), '[]'::jsonb),
      'total', (SELECT count(*)::integer FROM filtered)
    ) AS value`), [
      scope.municipalityId,
      scope.organizationId,
      query.q,
      query.exerciseYear ?? null,
      query.status ?? "",
      query.pageSize,
      (query.page - 1) * query.pageSize,
    ]);
    const rows = decodeRecords<{ value: { items: DraftRecord[]; total: number } }>(result);
    if (rows.length !== 1 || !Array.isArray(rows[0].value?.items) ||
        !Number.isSafeInteger(rows[0].value.total)) {
      throw new Error("O repositório de Emendas retornou uma página inválida.");
    }
    return {
      items: rows[0].value.items.map((item) => draftRecordSchema.parse(item)),
      total: rows[0].value.total,
    };
  }

  async get(
    scope: { municipalityId: string; organizationId: string },
    id: string,
  ): Promise<DraftDetail | null> {
    const result = await this.sql.query(envelope(`WITH target AS MATERIALIZED (
      SELECT id, version
      FROM emendas_amendments
      WHERE municipality_id = $1::uuid
        AND organization_id = $2::uuid
        AND id = $3::uuid
    ), latest AS (
      SELECT r.snapshot
      FROM target t
      JOIN emendas_amendment_revisions r
        ON r.amendment_id = t.id AND r.version = t.version
      LIMIT 1
    ), history AS (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'version', r.version,
        'action', CASE WHEN r.version = 1 THEN 'created' ELSE 'updated' END,
        'recordedAt', r.recorded_at::text,
        'actorId', r.actor_id,
        'snapshot', r.snapshot
      ) ORDER BY r.version), '[]'::jsonb) AS items
      FROM target t
      JOIN emendas_amendment_revisions r ON r.amendment_id = t.id
    )
    SELECT jsonb_build_object(
      'record', (SELECT snapshot FROM latest),
      'history', (SELECT items FROM history)
    ) AS value
    WHERE EXISTS (SELECT 1 FROM latest)`), [
      scope.municipalityId,
      scope.organizationId,
      id,
    ]);
    const rows = decodeRecords<{ value: DraftDetail }>(result);
    if (!rows[0]) return null;
    const detail = rows[0].value;
    return {
      record: draftRecordSchema.parse(detail.record),
      history: detail.history.map((item) => draftHistoryEntrySchema.parse(item)),
    };
  }

  async createAtomic(bundle: DraftBundle): Promise<void> {
    const record = bundle.record;
    const event = bundle.event;
    const audit = bundle.audit;
    const result = await this.sql.query(`WITH input AS MATERIALIZED (
      SELECT
        $1::uuid AS id, $2::uuid AS municipality_id, $3::uuid AS organization_id,
        $4::integer AS exercise_year, $5::varchar AS number, $6::text AS status,
        $7::bigint AS version, $8::timestamptz AS created_at,
        $9::timestamptz AS updated_at, $10::jsonb AS author_ids
    ), valid AS MATERIALIZED (
      SELECT i.* FROM input i
      WHERE EXISTS (
        SELECT 1 FROM emendas_exercises e
        WHERE e.municipality_id = i.municipality_id AND e.year = i.exercise_year
      )
        AND EXISTS (
          SELECT 1 FROM emendas_organizations o
          WHERE o.municipality_id = i.municipality_id AND o.id = i.organization_id
        )
        AND NOT EXISTS (
          SELECT 1
          FROM jsonb_array_elements_text(i.author_ids) AS author(id)
          WHERE NOT EXISTS (
            SELECT 1 FROM emendas_authors a
            WHERE a.id = author.id
              AND a.municipality_id = i.municipality_id
              AND a.organization_id = i.organization_id
          )
        )
    ), created AS (
      INSERT INTO emendas_amendments
        (id, municipality_id, organization_id, exercise_year, number, status, version, created_at, updated_at)
      SELECT id, municipality_id, organization_id, exercise_year, number, status, version, created_at, updated_at
      FROM valid
      RETURNING id, municipality_id, organization_id
    ), recipient AS (
      INSERT INTO emendas_beneficiaries
        (id, municipality_id, organization_id, kind, display_name, external_reference)
      SELECT $11::uuid, c.municipality_id, c.organization_id, $12::text, $13::text, NULLIF($14::text, '')
      FROM created c
      RETURNING id
    ), allocation AS (
      INSERT INTO emendas_allocations
        (id, municipality_id, organization_id, amendment_organization_id, amendment_id,
         beneficiary_organization_id, beneficiary_id, description, amount_minor_units, currency, fraction_digits)
      SELECT $15::uuid, c.municipality_id, c.organization_id, c.organization_id, c.id,
        c.organization_id, r.id, $16::text, $17::bigint, $18::varchar, $19::integer
      FROM created c CROSS JOIN recipient r
      RETURNING id
    ), authorship AS (
      INSERT INTO emendas_amendment_authors
        (municipality_id, amendment_organization_id, amendment_id, author_organization_id, author_id)
      SELECT c.municipality_id, c.organization_id, c.id, c.organization_id, author.id
      FROM created c CROSS JOIN input i
      CROSS JOIN LATERAL jsonb_array_elements_text(i.author_ids) AS author(id)
      RETURNING author_id
    ), revision AS (
      INSERT INTO emendas_amendment_revisions
        (id, municipality_id, organization_id, amendment_id, version, snapshot, recorded_at, actor_id, correlation_id)
      SELECT $20::uuid, c.municipality_id, c.organization_id, c.id, $7::bigint,
        $21::jsonb, $8::timestamptz, $22::varchar, $23::uuid
      FROM created c
      WHERE (SELECT count(*) FROM authorship) = jsonb_array_length((SELECT author_ids FROM input))
        AND EXISTS (SELECT 1 FROM recipient)
        AND EXISTS (SELECT 1 FROM allocation)
      RETURNING id
    ), event_log AS (
      INSERT INTO emendas_domain_events
        (event_id, type, version, municipality_id, source_organization_id,
         destination_organization_id, occurred_at, correlation_id, payload, classification)
      SELECT $24::uuid, $25::text, $26::bigint, c.municipality_id, c.organization_id,
        c.organization_id, $27::timestamptz, $28::uuid, $29::jsonb, $30::text
      FROM created c CROSS JOIN revision
      RETURNING event_id
    ), audit_log AS (
      INSERT INTO emendas_audit_events
        (id, municipality_id, organization_id, actor_id, action, resource_type,
         resource_id, occurred_at, correlation_id, version)
      SELECT $31::uuid, c.municipality_id, c.organization_id, $32::varchar, $33::text,
        $34::text, c.id, $35::timestamptz, $36::uuid, $37::bigint
      FROM created c CROSS JOIN event_log
      RETURNING id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id::text)), '[]'::jsonb) AS records
    FROM created c WHERE EXISTS (SELECT 1 FROM audit_log)`, [
      record.id,
      record.municipalityId,
      record.organizationId,
      record.exerciseYear,
      record.number,
      record.status,
      record.version,
      record.createdAt,
      record.updatedAt,
      JSON.stringify(record.authorIds),
      record.recipient.id,
      record.recipient.kind,
      record.recipient.displayName,
      record.recipient.externalReference ?? "",
      record.allocationId,
      record.destinationObject,
      record.proposedAmount.amountMinorUnits,
      record.proposedAmount.currency,
      record.proposedAmount.fractionDigits,
      bundle.revisionId,
      JSON.stringify(record),
      bundle.audit.actorId,
      bundle.audit.correlationId,
      event.eventId,
      event.type,
      event.version,
      event.occurredAt,
      event.correlationId,
      JSON.stringify(event.payload),
      event.classification,
      bundle.audit.id,
      bundle.audit.actorId,
      bundle.audit.action,
      bundle.audit.resourceType,
      bundle.audit.occurredAt,
      bundle.audit.correlationId,
      bundle.audit.version,
    ]);
    const rows = decodeRecords<{ id: string }>(result);
    if (rows[0]?.id !== record.id) {
      throw new Error("Exercício, autoria ou organização não estão configurados para este rascunho.");
    }
  }

  async updateAtomic(bundle: DraftUpdateBundle): Promise<boolean> {
    const record = bundle.record;
    const event = bundle.event;
    const audit = bundle.audit;
    const result = await this.sql.query(`WITH input AS MATERIALIZED (
      SELECT
        $1::uuid AS id, $2::uuid AS municipality_id, $3::uuid AS organization_id,
        $4::integer AS exercise_year, $5::varchar AS number, $6::text AS status,
        $7::integer AS expected_version, $8::bigint AS next_version,
        $9::timestamptz AS updated_at, $10::jsonb AS author_ids
    ), valid AS MATERIALIZED (
      SELECT i.* FROM input i
      WHERE EXISTS (
        SELECT 1 FROM emendas_exercises e
        WHERE e.municipality_id = i.municipality_id AND e.year = i.exercise_year
      )
        AND NOT EXISTS (
          SELECT 1
          FROM jsonb_array_elements_text(i.author_ids) AS author(id)
          WHERE NOT EXISTS (
            SELECT 1 FROM emendas_authors a
            WHERE a.id = author.id
              AND a.municipality_id = i.municipality_id
              AND a.organization_id = i.organization_id
          )
        )
    ), changed AS (
      UPDATE emendas_amendments a
      SET exercise_year = v.exercise_year, number = v.number,
          version = v.next_version, updated_at = v.updated_at
      FROM valid v
      WHERE a.id = v.id
        AND a.municipality_id = v.municipality_id
        AND a.organization_id = v.organization_id
        AND a.version = v.expected_version
        AND a.status = 'elaboration'
        AND EXISTS (
          SELECT 1 FROM emendas_allocations al
          WHERE al.municipality_id = a.municipality_id
            AND al.amendment_organization_id = a.organization_id
            AND al.amendment_id = a.id
            AND al.id = $11::uuid
        )
        AND EXISTS (
          SELECT 1 FROM emendas_beneficiaries b
          WHERE b.municipality_id = a.municipality_id
            AND b.organization_id = a.organization_id
            AND b.id = $12::uuid
        )
      RETURNING a.id, a.municipality_id, a.organization_id
    ), recipient AS (
      UPDATE emendas_beneficiaries b
      SET kind = $13::text, display_name = $14::text,
          external_reference = NULLIF($15::text, '')
      FROM changed c
      WHERE b.municipality_id = c.municipality_id
        AND b.organization_id = c.organization_id
        AND b.id = $12::uuid
      RETURNING b.id
    ), allocation AS (
      UPDATE emendas_allocations a
      SET description = $16::text,
          amount_minor_units = $17::bigint,
          currency = $18::varchar,
          fraction_digits = $19::integer
      FROM changed c
      WHERE a.municipality_id = c.municipality_id
        AND a.organization_id = c.organization_id
        AND a.amendment_organization_id = c.organization_id
        AND a.amendment_id = c.id
        AND a.id = $11::uuid
      RETURNING a.id
    ), removed_authors AS (
      DELETE FROM emendas_amendment_authors aa
      USING changed c, input i
      WHERE aa.municipality_id = c.municipality_id
        AND aa.amendment_organization_id = c.organization_id
        AND aa.amendment_id = c.id
        AND NOT (aa.author_id = ANY(ARRAY(
          SELECT jsonb_array_elements_text(i.author_ids)
        )))
      RETURNING aa.author_id
    ), added_authors AS (
      INSERT INTO emendas_amendment_authors
        (municipality_id, amendment_organization_id, amendment_id, author_organization_id, author_id)
      SELECT c.municipality_id, c.organization_id, c.id, c.organization_id, author.id
      FROM changed c CROSS JOIN input i
      CROSS JOIN LATERAL jsonb_array_elements_text(i.author_ids) AS author(id)
      WHERE NOT EXISTS (
        SELECT 1 FROM emendas_amendment_authors old
        WHERE old.municipality_id = c.municipality_id
          AND old.amendment_organization_id = c.organization_id
          AND old.amendment_id = c.id
          AND old.author_id = author.id
      )
      RETURNING author_id
    ), revision AS (
      INSERT INTO emendas_amendment_revisions
        (id, municipality_id, organization_id, amendment_id, version, snapshot, recorded_at, actor_id, correlation_id)
      SELECT $20::uuid, c.municipality_id, c.organization_id, c.id, $8::bigint,
        $21::jsonb, $9::timestamptz, $22::varchar, $23::uuid
      FROM changed c
      WHERE EXISTS (SELECT 1 FROM recipient)
        AND EXISTS (SELECT 1 FROM allocation)
      RETURNING id
    ), event_log AS (
      INSERT INTO emendas_domain_events
        (event_id, type, version, municipality_id, source_organization_id,
         destination_organization_id, occurred_at, correlation_id, payload, classification)
      SELECT $24::uuid, $25::text, $26::bigint, c.municipality_id, c.organization_id,
        c.organization_id, $27::timestamptz, $28::uuid, $29::jsonb, $30::text
      FROM changed c CROSS JOIN revision
      RETURNING event_id
    ), audit_log AS (
      INSERT INTO emendas_audit_events
        (id, municipality_id, organization_id, actor_id, action, resource_type,
         resource_id, occurred_at, correlation_id, version)
      SELECT $31::uuid, c.municipality_id, c.organization_id, $32::varchar, $33::text,
        $34::text, c.id, $35::timestamptz, $36::uuid, $37::bigint
      FROM changed c CROSS JOIN event_log
      RETURNING id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id::text)), '[]'::jsonb) AS records
    FROM (SELECT id FROM changed WHERE EXISTS (SELECT 1 FROM audit_log)) saved`, [
      record.id,
      record.municipalityId,
      record.organizationId,
      record.exerciseYear,
      record.number,
      record.status,
      bundle.expectedVersion,
      record.version,
      record.updatedAt,
      JSON.stringify(record.authorIds),
      record.allocationId,
      record.recipient.id,
      record.recipient.kind,
      record.recipient.displayName,
      record.recipient.externalReference ?? "",
      record.destinationObject,
      record.proposedAmount.amountMinorUnits,
      record.proposedAmount.currency,
      record.proposedAmount.fractionDigits,
      bundle.revisionId,
      JSON.stringify(record),
      bundle.audit.actorId,
      bundle.audit.correlationId,
      event.eventId,
      event.type,
      event.version,
      event.occurredAt,
      event.correlationId,
      JSON.stringify(event.payload),
      event.classification,
      bundle.audit.id,
      bundle.audit.actorId,
      bundle.audit.action,
      bundle.audit.resourceType,
      bundle.audit.occurredAt,
      bundle.audit.correlationId,
      bundle.audit.version,
    ]);
    return decodeRecords<{ id: string }>(result)[0]?.id === record.id;
  }
}

