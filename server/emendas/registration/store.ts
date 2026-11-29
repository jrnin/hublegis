import { randomUUID } from "node:crypto";
import { neonSql } from "../../db";
import {
  decodeRegistrationRows,
  registrationMutationEnvelope,
  registrationSelectEnvelope,
} from "./resultRows";

export const EMENDAS_MUNICIPALITY_ID = "80000000-0000-4000-8000-000000000001";
export const EMENDAS_ORGANIZATION_ID = "80000000-0000-4000-8000-000000000002";

export type CatalogKind = "sphere" | "processing" | "situation";
export type CatalogOption = {
  id: string;
  code: string;
  label: string;
  isActive: boolean;
  sortOrder: number;
};
export type ExecutionMethod = "external_transfer" | "direct_execution";
export type RecipientLegalNature = "public_entity" | "private_nonprofit" | "other";
export type RegistrationAuthorInput = {
  councilorUserId: string;
  indicatedAmountMinorUnits: number;
  isPrimary: boolean;
};
export type RegistrationInput = {
  exerciseYear: number;
  authors: RegistrationAuthorInput[];
  hasCoauthorship: boolean;
  presentationDate: string;
  totalAmountMinorUnits: number;
  code: string;
  sphereId: string;
  processingOrganizationId: string;
  object: string;
  situationId: string;
  executionMethod: ExecutionMethod;
  recipientName: string;
  recipientLegalNature: RecipientLegalNature;
  recipientLegalNatureOther: string;
  recipientCnpj: string;
  transferAmountMinorUnits: number | null;
};
export type AmendmentDocumentRecord = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: string;
  uploadedBy: string;
  uploadedAt: string;
  downloadUrl: string;
};
type AmendmentDocumentStorageRecord = AmendmentDocumentRecord & { objectPath: string };

const catalogTables: Record<CatalogKind, string> = {
  sphere: "emendas_spheres",
  processing: "emendas_processing_organizations",
  situation: "emendas_situations",
};

function rowsFrom<T>(result: unknown): T[] {
  return decodeRegistrationRows<T>(result);
}

const readSql = (query: string, params: unknown[] = []) =>
  neonSql(registrationSelectEnvelope(query), params);
const writeSql = (query: string, params: unknown[] = []) =>
  neonSql(registrationMutationEnvelope(query), params);

export function catalogTable(kind: CatalogKind): string {
  return catalogTables[kind];
}

export async function readCatalog(kind: CatalogKind): Promise<CatalogOption[]> {
  return rowsFrom<CatalogOption>(await readSql(
    `SELECT id::text, code, label, is_active AS "isActive", sort_order AS "sortOrder"
     FROM public.${catalogTable(kind)}
     ORDER BY sort_order, label`,
  ));
}

export async function createCatalogOption(
  kind: CatalogKind,
  input: { code: string; label: string; sortOrder: number },
): Promise<CatalogOption | null> {
  const result = await writeSql(
    `INSERT INTO public.${catalogTable(kind)} (id, code, label, sort_order)
     VALUES ($1::uuid, $2::varchar, $3::text, $4::integer)
     RETURNING id::text, code, label, is_active AS "isActive", sort_order AS "sortOrder"`,
    [randomUUID(), input.code, input.label, input.sortOrder],
  );
  return rowsFrom<CatalogOption>(result)[0] ?? null;
}

export async function updateCatalogOption(
  kind: CatalogKind,
  id: string,
  input: { code: string; label: string; sortOrder: number; isActive: boolean },
): Promise<CatalogOption | null> {
  const result = await writeSql(
    `UPDATE public.${catalogTable(kind)}
     SET code=$2::varchar, label=$3::text, sort_order=$4::integer,
         is_active=$5::boolean, updated_at=now()
     WHERE id=$1::uuid
     RETURNING id::text, code, label, is_active AS "isActive", sort_order AS "sortOrder"`,
    [id, input.code, input.label, input.sortOrder, input.isActive],
  );
  return rowsFrom<CatalogOption>(result)[0] ?? null;
}

export async function deactivateCatalogOption(kind: CatalogKind, id: string): Promise<boolean> {
  const result = await writeSql(
    `UPDATE public.${catalogTable(kind)}
     SET is_active=false, updated_at=now()
     WHERE id=$1::uuid AND is_active
     RETURNING id`,
    [id],
  );
  return rowsFrom(result).length === 1;
}

export async function readExercises() {
  return rowsFrom<{ year: number; label: string | null; isActive: boolean }>(await readSql(
    `SELECT year, label, is_active AS "isActive"
     FROM public.emendas_exercises
     WHERE municipality_id=$1::uuid
     ORDER BY year DESC`,
    [EMENDAS_MUNICIPALITY_ID],
  ));
}

export async function createExercise(year: number, label: string) {
  const result = await writeSql(
    `INSERT INTO public.emendas_exercises (id, municipality_id, year, label, is_active)
     VALUES ($1::uuid, $2::uuid, $3::integer, NULLIF($4::text, ''), true)
     ON CONFLICT (municipality_id, year) DO NOTHING
     RETURNING year, label, is_active AS "isActive"`,
    [randomUUID(), EMENDAS_MUNICIPALITY_ID, year, label],
  );
  return rowsFrom(result)[0] ?? null;
}

export async function updateExercise(
  year: number,
  input: { nextYear: number; label: string; isActive: boolean },
) {
  const result = await writeSql(
    `UPDATE public.emendas_exercises
     SET year=$3::integer, label=NULLIF($4::text, ''), is_active=$5::boolean
     WHERE municipality_id=$1::uuid AND year=$2::integer
     RETURNING year, label, is_active AS "isActive"`,
    [EMENDAS_MUNICIPALITY_ID, year, input.nextYear, input.label, input.isActive],
  );
  return rowsFrom(result)[0] ?? null;
}

export async function deactivateExercise(year: number): Promise<boolean> {
  const result = await writeSql(
    `UPDATE public.emendas_exercises SET is_active=false
     WHERE municipality_id=$1::uuid AND year=$2::integer AND is_active
     RETURNING year`,
    [EMENDAS_MUNICIPALITY_ID, year],
  );
  return rowsFrom(result).length === 1;
}

export async function readAuthors() {
  return rowsFrom<{
    id: string;
    displayName: string;
    isActive: boolean;
    councilorUserId: string | null;
    councilorUserIsActive: boolean | null;
  }>(await readSql(
    `SELECT a.id, COALESCE(u.name, a.display_name) AS "displayName",
       a.is_active AS "isActive", a.councilor_user_id AS "councilorUserId",
       CASE WHEN u.role='councilor' AND u.is_active=true THEN true
            WHEN a.councilor_user_id IS NULL THEN NULL
            ELSE false END AS "councilorUserIsActive"
     FROM public.emendas_authors a
     LEFT JOIN public.users u ON u.id=a.councilor_user_id
     WHERE a.municipality_id=$1::uuid AND a.organization_id=$2::uuid
     ORDER BY COALESCE(u.name, a.display_name)`,
    [EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID],
  ));
}

export async function readRegisteredCouncilors() {
  return rowsFrom<{ id: string; name: string }>(await readSql(
    `SELECT id, name
     FROM public.users
     WHERE role='councilor' AND is_active=true
     ORDER BY lower(name), name`,
  ));
}

export async function linkRegisteredCouncilor(userId: string, displayName: string) {
  const result = await writeSql(
    `INSERT INTO public.emendas_authors
       (id, municipality_id, organization_id, display_name, is_active, councilor_user_id)
     VALUES ($1::varchar, $2::uuid, $3::uuid, $4::text, true, $5::varchar)
     ON CONFLICT (municipality_id, organization_id, councilor_user_id)
       WHERE councilor_user_id IS NOT NULL
     DO UPDATE SET display_name=EXCLUDED.display_name, is_active=true
     RETURNING id, display_name AS "displayName", is_active AS "isActive",
       councilor_user_id AS "councilorUserId", true AS "councilorUserIsActive"`,
    [randomUUID(), EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID, displayName, userId],
  );
  return rowsFrom(result)[0] ?? null;
}

export async function createAuthor(displayName: string) {
  const result = await writeSql(
    `INSERT INTO public.emendas_authors (id, municipality_id, organization_id, display_name, is_active)
     VALUES ($1::varchar, $2::uuid, $3::uuid, $4::text, true)
     RETURNING id, display_name AS "displayName", is_active AS "isActive",
       councilor_user_id AS "councilorUserId", NULL::boolean AS "councilorUserIsActive"`,
    [randomUUID(), EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID, displayName],
  );
  return rowsFrom(result)[0] ?? null;
}

export async function updateAuthor(id: string, displayName: string, isActive: boolean) {
  const result = await writeSql(
    `UPDATE public.emendas_authors
     SET display_name=CASE WHEN councilor_user_id IS NULL THEN $4::text ELSE display_name END,
       is_active=$5::boolean
     WHERE municipality_id=$1::uuid AND organization_id=$2::uuid AND id=$3::varchar
     RETURNING id, display_name AS "displayName", is_active AS "isActive",
       councilor_user_id AS "councilorUserId", NULL::boolean AS "councilorUserIsActive"`,
    [EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID, id, displayName, isActive],
  );
  return rowsFrom(result)[0] ?? null;
}

export async function deactivateAuthor(id: string): Promise<boolean> {
  const result = await writeSql(
    `UPDATE public.emendas_authors SET is_active=false
     WHERE municipality_id=$1::uuid AND organization_id=$2::uuid
       AND id=$3::varchar AND is_active
     RETURNING id`,
    [EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID, id],
  );
  return rowsFrom(result).length === 1;
}

const recordSelect = `
  SELECT a.id::text, a.exercise_year AS "exerciseYear", a.number AS code,
    primary_author.author_id AS "authorId", primary_author.display_name AS "authorName",
    (SELECT COALESCE(jsonb_agg(jsonb_build_object(
       'authorId', aa.author_id,
       'councilorUserId', au.councilor_user_id,
       'displayName', au.display_name,
       'indicatedAmountMinorUnits', aa.indicated_amount_minor_units::text,
       'isPrimary', aa.is_primary
     ) ORDER BY aa.is_primary DESC NULLS LAST, au.display_name), '[]'::jsonb)
     FROM public.emendas_amendment_authors aa
     JOIN public.emendas_authors au
       ON au.municipality_id=aa.municipality_id
      AND au.organization_id=aa.author_organization_id
      AND au.id=aa.author_id
     WHERE aa.municipality_id=a.municipality_id
       AND aa.amendment_organization_id=a.organization_id
       AND aa.amendment_id=a.id) AS authors,
    a.sphere_id::text AS "sphereId", sp.label AS sphere,
    a.processing_organization_id::text AS "processingOrganizationId",
    po.label AS "processingOrganization",
    a.object, a.situation_id::text AS "situationId", si.label AS situation,
    a.presentation_date::text AS "presentationDate",
    a.total_amount_minor_units::text AS "totalAmountMinorUnits",
    a.has_coauthorship AS "hasCoauthorship",
    a.execution_method AS "executionMethod",
    a.recipient_name AS "recipientName",
    a.recipient_legal_nature AS "recipientLegalNature",
    a.recipient_legal_nature_other AS "recipientLegalNatureOther",
    a.recipient_cnpj AS "recipientCnpj",
    a.transfer_amount_minor_units::text AS "transferAmountMinorUnits",
    a.version::integer AS version, a.created_at::text AS "createdAt",
    a.updated_at::text AS "updatedAt"
  FROM public.emendas_amendments a
  LEFT JOIN LATERAL (
    SELECT aa.author_id, au.display_name
    FROM public.emendas_amendment_authors aa
    JOIN public.emendas_authors au
      ON au.municipality_id=aa.municipality_id
     AND au.organization_id=aa.author_organization_id
     AND au.id=aa.author_id
    WHERE aa.municipality_id=a.municipality_id
      AND aa.amendment_organization_id=a.organization_id
      AND aa.amendment_id=a.id
    ORDER BY aa.is_primary DESC NULLS LAST, aa.author_id
    LIMIT 1
  ) primary_author ON true
  JOIN public.emendas_spheres sp ON sp.id=a.sphere_id
  JOIN public.emendas_processing_organizations po ON po.id=a.processing_organization_id
  JOIN public.emendas_situations si ON si.id=a.situation_id
  WHERE a.municipality_id=$1::uuid AND a.organization_id=$2::uuid`;

export async function listAmendments(search = "") {
  return rowsFrom(await readSql(
    `${recordSelect}
     AND ($3::text='' OR concat_ws(' ', a.number, a.object, primary_author.display_name, sp.label, po.label, si.label)
       ILIKE '%' || $3::text || '%')
     ORDER BY a.updated_at DESC, a.id`,
    [EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID, search],
  ));
}

export async function getAmendment(id: string) {
  const [record] = rowsFrom(await readSql(
    `${recordSelect} AND a.id=$3::uuid LIMIT 1`,
    [EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID, id],
  ));
  if (!record) return null;
  const history = rowsFrom(await readSql(
    `SELECT version::integer AS version, recorded_at::text AS "recordedAt",
       actor_id AS "actorId", snapshot
     FROM public.emendas_amendment_revisions
     WHERE municipality_id=$1::uuid AND organization_id=$2::uuid AND amendment_id=$3::uuid
     ORDER BY version`,
    [EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID, id],
  ));
  const documents = await listAmendmentDocuments(id);
  return { record, history, documents };
}

function amendmentDocumentSelect() {
  return `SELECT id::text, file_name AS "fileName", mime_type AS "mimeType",
    size_bytes::text AS "sizeBytes", uploaded_by AS "uploadedBy",
    uploaded_at::text AS "uploadedAt",
    '/api/admin/emendas/documents/' || id::text || '/download' AS "downloadUrl",
    object_path AS "objectPath"
  FROM public.emendas_amendment_documents
  WHERE municipality_id=$1::uuid AND organization_id=$2::uuid`;
}

export async function listAmendmentDocuments(amendmentId: string): Promise<AmendmentDocumentRecord[]> {
  return rowsFrom<AmendmentDocumentRecord>(await readSql(
    `${amendmentDocumentSelect()}
     AND amendment_id=$3::uuid
     ORDER BY uploaded_at DESC, id`,
    [EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID, amendmentId],
  ));
}

export async function getAmendmentDocument(id: string): Promise<AmendmentDocumentStorageRecord | null> {
  const [document] = rowsFrom<AmendmentDocumentStorageRecord>(await readSql(
    `${amendmentDocumentSelect()} AND id=$3::uuid LIMIT 1`,
    [EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID, id],
  ));
  return document ?? null;
}

export async function createAmendmentDocument(input: {
  id: string;
  amendmentId: string;
  objectPath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}, actorId: string): Promise<AmendmentDocumentRecord | null> {
  const timestamp = new Date().toISOString();
  const auditId = randomUUID();
  const correlationId = randomUUID();
  const result = await writeSql(
    `WITH amendment AS MATERIALIZED (
       SELECT id, municipality_id, organization_id, version
       FROM public.emendas_amendments
       WHERE municipality_id=$2::uuid AND organization_id=$3::uuid AND id=$4::uuid
     ), inserted AS (
       INSERT INTO public.emendas_amendment_documents
         (id, municipality_id, organization_id, amendment_id, object_path,
          file_name, mime_type, size_bytes, uploaded_by, uploaded_at)
       SELECT $1::uuid, amendment.municipality_id, amendment.organization_id,
         amendment.id, $5::text, $6::varchar, $7::varchar, $8::bigint,
         $9::varchar, $10::timestamptz
       FROM amendment
       RETURNING id, municipality_id, organization_id, amendment_id,
         object_path, file_name, mime_type, size_bytes, uploaded_by, uploaded_at
     ), audit AS (
       INSERT INTO public.emendas_audit_events
         (id, municipality_id, organization_id, actor_id, action, resource_type,
          resource_id, occurred_at, correlation_id, version)
       SELECT $11::uuid, inserted.municipality_id, inserted.organization_id,
         $9::varchar, 'amendment.document_added', 'amendment_document',
         inserted.id, $10::timestamptz, $12::uuid, amendment.version
       FROM inserted JOIN amendment ON amendment.id=inserted.amendment_id
       RETURNING resource_id
     )
     SELECT inserted.id::text, inserted.file_name AS "fileName",
       inserted.mime_type AS "mimeType", inserted.size_bytes::text AS "sizeBytes",
       inserted.uploaded_by AS "uploadedBy", inserted.uploaded_at::text AS "uploadedAt",
       '/api/admin/emendas/documents/' || inserted.id::text || '/download' AS "downloadUrl"
     FROM inserted WHERE EXISTS (SELECT 1 FROM audit)`,
    [
      input.id, EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID, input.amendmentId,
      input.objectPath, input.fileName, input.mimeType, input.sizeBytes, actorId,
      timestamp, auditId, correlationId,
    ],
  );
  return rowsFrom<AmendmentDocumentRecord>(result)[0] ?? null;
}

function publicAuthorsSelect(alias: string) {
  return `(
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'displayName', public_author.display_name,
      'indicatedAmountMinorUnits', public_link.indicated_amount_minor_units::text,
      'isPrimary', public_link.is_primary
    ) ORDER BY public_link.is_primary DESC NULLS LAST, public_author.display_name), '[]'::jsonb)
    FROM public.emendas_amendment_authors public_link
    JOIN public.emendas_authors public_author
      ON public_author.municipality_id=public_link.municipality_id
     AND public_author.organization_id=public_link.author_organization_id
     AND public_author.id=public_link.author_id
    WHERE public_link.municipality_id=${alias}.municipality_id
      AND public_link.amendment_organization_id=${alias}.organization_id
      AND public_link.amendment_id=${alias}.id
  ) AS authors`;
}

export async function getPublicEmendasFilters() {
  const years = rowsFrom<{ year: number }>(await readSql(
    `SELECT DISTINCT a.exercise_year AS year
     FROM public.emendas_amendments a
     WHERE a.municipality_id=$1::uuid AND a.organization_id=$2::uuid
     ORDER BY year DESC`,
    [EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID],
  ));
  const authors = rowsFrom<{ displayName: string }>(await readSql(
    `SELECT DISTINCT au.display_name AS "displayName"
     FROM public.emendas_amendment_authors aa
     JOIN public.emendas_authors au
       ON au.municipality_id=aa.municipality_id
      AND au.organization_id=aa.author_organization_id
      AND au.id=aa.author_id
     WHERE aa.municipality_id=$1::uuid
       AND aa.amendment_organization_id=$2::uuid
     ORDER BY "displayName"`,
    [EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID],
  ));
  return { exercises: years.map(({ year }) => year), authors: authors.map(({ displayName }) => displayName) };
}

export async function listPublicAmendments(filters: { exerciseYear?: number; author?: string; search?: string }) {
  const params: unknown[] = [EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID];
  const conditions: string[] = [];
  if (filters.exerciseYear !== undefined) {
    params.push(filters.exerciseYear);
    conditions.push(`AND a.exercise_year=$${params.length}::integer`);
  }
  if (filters.author !== undefined) {
    params.push(filters.author);
    conditions.push(`AND EXISTS (
         SELECT 1
         FROM public.emendas_amendment_authors filter_link
         JOIN public.emendas_authors filter_author
           ON filter_author.municipality_id=filter_link.municipality_id
          AND filter_author.organization_id=filter_link.author_organization_id
          AND filter_author.id=filter_link.author_id
         WHERE filter_link.municipality_id=a.municipality_id
           AND filter_link.amendment_organization_id=a.organization_id
           AND filter_link.amendment_id=a.id
           AND filter_author.display_name=$${params.length}::text
       )`);
  }
  if (filters.search !== undefined) {
    params.push(filters.search);
    const searchParam = `$${params.length}::text`;
    conditions.push(`AND (
      position(lower(${searchParam}) in lower(COALESCE(a.number::text, ''))) > 0
      OR position(lower(${searchParam}) in lower(COALESCE(a.object, ''))) > 0
      OR position(lower(${searchParam}) in lower(COALESCE(a.recipient_name, ''))) > 0
      OR position(lower(${searchParam}) in lower(a.exercise_year::text)) > 0
      OR EXISTS (
        SELECT 1
        FROM public.emendas_amendment_authors search_link
        JOIN public.emendas_authors search_author
          ON search_author.municipality_id=search_link.municipality_id
         AND search_author.organization_id=search_link.author_organization_id
         AND search_author.id=search_link.author_id
        WHERE search_link.municipality_id=a.municipality_id
          AND search_link.amendment_organization_id=a.organization_id
          AND search_link.amendment_id=a.id
          AND position(lower(${searchParam}) in lower(search_author.display_name)) > 0
      )
    )`);
  }
  return rowsFrom(await readSql(
    `SELECT a.id::text, a.exercise_year AS "exerciseYear", a.number AS code,
       ${publicAuthorsSelect("a")},
        a.total_amount_minor_units::text AS "totalAmountMinorUnits",
        a.object, a.recipient_name AS "recipientName"
     FROM public.emendas_amendments a
     WHERE a.municipality_id=$1::uuid AND a.organization_id=$2::uuid
       ${conditions.join("\n       ")}
     ORDER BY a.exercise_year DESC, a.number, a.id`,
    params,
  ));
}

export async function getPublicAmendment(id: string) {
  const [record] = rowsFrom(await readSql(
    `SELECT a.id::text, a.exercise_year AS "exerciseYear", a.number AS code,
       ${publicAuthorsSelect("a")},
       a.total_amount_minor_units::text AS "totalAmountMinorUnits",
       a.presentation_date::text AS "presentationDate",
       sp.label AS sphere, po.label AS "processingOrganization",
       a.object, si.label AS situation,
       a.has_coauthorship AS "hasCoauthorship",
       a.execution_method AS "executionMethod",
       a.recipient_name AS "recipientName",
       a.recipient_legal_nature AS "recipientLegalNature",
       a.recipient_legal_nature_other AS "recipientLegalNatureOther",
       a.recipient_cnpj AS "recipientCnpj",
       a.transfer_amount_minor_units::text AS "transferAmountMinorUnits"
     FROM public.emendas_amendments a
     JOIN public.emendas_spheres sp ON sp.id=a.sphere_id
     JOIN public.emendas_processing_organizations po ON po.id=a.processing_organization_id
     JOIN public.emendas_situations si ON si.id=a.situation_id
     WHERE a.municipality_id=$1::uuid AND a.organization_id=$2::uuid
       AND a.id=$3::uuid
     LIMIT 1`,
    [EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID, id],
  ));
  return record ?? null;
}

function registrationInputJson(input: RegistrationInput): string {
  return JSON.stringify({
    exercise_year: input.exerciseYear,
    number: input.code,
    object: input.object,
    sphere_id: input.sphereId,
    processing_organization_id: input.processingOrganizationId,
    situation_id: input.situationId,
    presentation_date: input.presentationDate,
    total_amount_minor_units: input.totalAmountMinorUnits,
    has_coauthorship: input.hasCoauthorship,
    execution_method: input.executionMethod,
    recipient_name: input.recipientName,
    recipient_legal_nature: input.recipientLegalNature,
    recipient_legal_nature_other: input.recipientLegalNatureOther || null,
    recipient_cnpj: input.recipientCnpj || null,
    transfer_amount_minor_units: input.transferAmountMinorUnits,
    authors: input.authors.map((author) => ({
      author_record_id: randomUUID(),
      councilor_user_id: author.councilorUserId,
      indicated_amount_minor_units: author.indicatedAmountMinorUnits,
      is_primary: author.isPrimary,
    })),
  });
}

function registrationSnapshot(
  id: string,
  version: number,
  input: RegistrationInput,
  timestamp: string,
) {
  return JSON.stringify({
    id,
    exerciseYear: input.exerciseYear,
    code: input.code,
    presentationDate: input.presentationDate,
    totalAmountMinorUnits: input.totalAmountMinorUnits,
    hasCoauthorship: input.hasCoauthorship,
    authors: input.authors,
    sphereId: input.sphereId,
    processingOrganizationId: input.processingOrganizationId,
    object: input.object,
    situationId: input.situationId,
    executionMethod: input.executionMethod,
    recipientName: input.recipientName,
    recipientLegalNature: input.recipientLegalNature,
    recipientLegalNatureOther: input.recipientLegalNatureOther,
    recipientCnpj: input.recipientCnpj,
    transferAmountMinorUnits: input.transferAmountMinorUnits,
    version,
    status: "elaboration",
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

export async function createAmendment(input: RegistrationInput, actorId: string) {
  const id = randomUUID();
  const revisionId = randomUUID();
  const auditId = randomUUID();
  const correlationId = randomUUID();
  const timestamp = new Date().toISOString();
  const formJson = registrationInputJson(input);
  const snapshot = registrationSnapshot(id, 1, input, timestamp);
  const [result] = await neonSql.transaction((tx) => [
    tx(
      `WITH input AS MATERIALIZED (
        SELECT * FROM jsonb_to_record($4::jsonb) AS form(
          exercise_year integer, number varchar, object text, sphere_id uuid,
          processing_organization_id uuid, situation_id uuid, presentation_date date,
          total_amount_minor_units bigint, has_coauthorship boolean,
          execution_method varchar, recipient_name text, recipient_legal_nature varchar,
          recipient_legal_nature_other text, recipient_cnpj varchar,
          transfer_amount_minor_units bigint, authors jsonb
        )
      ), incoming_authors AS MATERIALIZED (
        SELECT * FROM jsonb_to_recordset((SELECT authors FROM input)) AS participant(
          author_record_id varchar, councilor_user_id varchar,
          indicated_amount_minor_units bigint, is_primary boolean
        )
      ), eligible_authors AS MATERIALIZED (
        SELECT participant.*, councilor.name
        FROM incoming_authors participant
        JOIN public.users councilor
          ON councilor.id=participant.councilor_user_id
         AND councilor.role='councilor' AND councilor.is_active=true
      ), preconditions AS MATERIALIZED (
        SELECT 1 FROM input i
        WHERE EXISTS (SELECT 1 FROM public.emendas_exercises
          WHERE municipality_id=$2::uuid AND year=i.exercise_year AND is_active)
          AND EXISTS (SELECT 1 FROM public.emendas_spheres WHERE id=i.sphere_id AND is_active)
          AND EXISTS (SELECT 1 FROM public.emendas_processing_organizations
            WHERE id=i.processing_organization_id AND is_active)
          AND EXISTS (SELECT 1 FROM public.emendas_situations WHERE id=i.situation_id AND is_active)
          AND (SELECT count(*) FROM eligible_authors)=(SELECT count(*) FROM incoming_authors)
          AND (SELECT count(DISTINCT councilor_user_id) FROM incoming_authors)=(SELECT count(*) FROM incoming_authors)
          AND (SELECT count(*) FROM incoming_authors WHERE is_primary)=1
          AND ((i.has_coauthorship AND (SELECT count(*) FROM incoming_authors)>1)
            OR (NOT i.has_coauthorship AND (SELECT count(*) FROM incoming_authors)=1))
      ), matched_authors AS (
        UPDATE public.emendas_authors existing
        SET councilor_user_id=participant.councilor_user_id, is_active=true
        FROM eligible_authors participant CROSS JOIN preconditions
        WHERE existing.municipality_id=$2::uuid
          AND existing.organization_id=$3::uuid
          AND existing.councilor_user_id IS NULL
          AND lower(btrim(existing.display_name))=lower(btrim(participant.name))
          AND NOT EXISTS (SELECT 1 FROM public.emendas_authors linked
            WHERE linked.municipality_id=$2::uuid
              AND linked.organization_id=$3::uuid
              AND linked.councilor_user_id=participant.councilor_user_id)
        RETURNING existing.id, existing.councilor_user_id, existing.display_name
      ), inserted_authors AS (
        INSERT INTO public.emendas_authors
          (id, municipality_id, organization_id, display_name, is_active, councilor_user_id)
        SELECT participant.author_record_id, $2::uuid, $3::uuid,
          participant.name, true, participant.councilor_user_id
        FROM eligible_authors participant CROSS JOIN preconditions
        WHERE NOT EXISTS (SELECT 1 FROM matched_authors matched
          WHERE matched.councilor_user_id=participant.councilor_user_id)
        ON CONFLICT (municipality_id, organization_id, councilor_user_id)
          WHERE councilor_user_id IS NOT NULL
        DO UPDATE SET is_active=true
        RETURNING id, councilor_user_id, display_name
      ), linked_authors AS (
        SELECT * FROM matched_authors
        UNION ALL
        SELECT * FROM inserted_authors
      ), created AS (
        INSERT INTO public.emendas_amendments
          (id, municipality_id, organization_id, exercise_year, number, status,
           version, created_at, updated_at, object, sphere_id,
           processing_organization_id, situation_id, presentation_date,
           total_amount_minor_units, has_coauthorship, execution_method,
           recipient_name, recipient_legal_nature, recipient_legal_nature_other,
           recipient_cnpj, transfer_amount_minor_units)
        SELECT $1::uuid, $2::uuid, $3::uuid, i.exercise_year, i.number,
          'elaboration', 1, $5::timestamptz, $5::timestamptz, i.object,
          i.sphere_id, i.processing_organization_id, i.situation_id,
          i.presentation_date, i.total_amount_minor_units, i.has_coauthorship,
          i.execution_method, i.recipient_name, i.recipient_legal_nature,
          i.recipient_legal_nature_other, i.recipient_cnpj, i.transfer_amount_minor_units
        FROM input i
        WHERE EXISTS (SELECT 1 FROM preconditions)
          AND (SELECT count(*) FROM linked_authors)=(SELECT count(*) FROM incoming_authors)
        RETURNING id, municipality_id, organization_id
      ), authorship AS (
        INSERT INTO public.emendas_amendment_authors
          (municipality_id, amendment_organization_id, amendment_id,
           author_organization_id, author_id, indicated_amount_minor_units, is_primary)
        SELECT c.municipality_id, c.organization_id, c.id, c.organization_id,
          linked.id, participant.indicated_amount_minor_units, participant.is_primary
        FROM created c
        CROSS JOIN incoming_authors participant
        JOIN linked_authors linked ON linked.councilor_user_id=participant.councilor_user_id
        RETURNING amendment_id, author_id, indicated_amount_minor_units, is_primary
      ), revision AS (
        INSERT INTO public.emendas_amendment_revisions
          (id, municipality_id, organization_id, amendment_id, version,
           snapshot, recorded_at, actor_id, correlation_id)
        SELECT $7::uuid, c.municipality_id, c.organization_id, c.id, 1,
          jsonb_set($8::jsonb, '{authors}', (
            SELECT COALESCE(jsonb_agg(jsonb_build_object(
              'authorId', linked.id,
              'councilorUserId', participant.councilor_user_id,
              'displayName', linked.display_name,
              'indicatedAmountMinorUnits', participant.indicated_amount_minor_units::text,
              'isPrimary', participant.is_primary
            ) ORDER BY participant.is_primary DESC, linked.display_name), '[]'::jsonb)
            FROM incoming_authors participant
            JOIN linked_authors linked ON linked.councilor_user_id=participant.councilor_user_id
          ), true), $5::timestamptz, $6::varchar, $9::uuid
        FROM created c JOIN authorship aa ON aa.amendment_id=c.id
        RETURNING amendment_id
      ), audit AS (
        INSERT INTO public.emendas_audit_events
          (id, municipality_id, organization_id, actor_id, action, resource_type,
           resource_id, occurred_at, correlation_id, version)
        SELECT $10::uuid, c.municipality_id, c.organization_id, $6::varchar,
          'amendment.created', 'amendment', c.id, $5::timestamptz, $9::uuid, 1
        FROM created c JOIN revision r ON r.amendment_id=c.id
        RETURNING resource_id
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id::text)), '[]'::jsonb) AS records
      FROM created WHERE EXISTS (SELECT 1 FROM audit)`,
      [
        id, EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID, formJson,
        timestamp, actorId, revisionId, snapshot, correlationId, auditId,
      ],
    ),
  ]);
  const created = rowsFrom<{ id: string }>(result)[0];
  return created ? getAmendment(created.id) : null;
}

export async function updateAmendment(
  id: string,
  expectedVersion: number,
  input: RegistrationInput,
  actorId: string,
) {
  const revisionId = randomUUID();
  const auditId = randomUUID();
  const correlationId = randomUUID();
  const timestamp = new Date().toISOString();
  const formJson = registrationInputJson(input);
  const snapshot = registrationSnapshot(id, expectedVersion + 1, input, timestamp);
  const [result] = await neonSql.transaction((tx) => [
    tx(
      `WITH input AS MATERIALIZED (
        SELECT * FROM jsonb_to_record($5::jsonb) AS form(
          exercise_year integer, number varchar, object text, sphere_id uuid,
          processing_organization_id uuid, situation_id uuid, presentation_date date,
          total_amount_minor_units bigint, has_coauthorship boolean,
          execution_method varchar, recipient_name text, recipient_legal_nature varchar,
          recipient_legal_nature_other text, recipient_cnpj varchar,
          transfer_amount_minor_units bigint, authors jsonb
        )
      ), incoming_authors AS MATERIALIZED (
        SELECT * FROM jsonb_to_recordset((SELECT authors FROM input)) AS participant(
          author_record_id varchar, councilor_user_id varchar,
          indicated_amount_minor_units bigint, is_primary boolean
        )
      ), eligible_authors AS MATERIALIZED (
        SELECT participant.*, councilor.name
        FROM incoming_authors participant
        JOIN public.users councilor
          ON councilor.id=participant.councilor_user_id
         AND councilor.role='councilor' AND councilor.is_active=true
      ), preconditions AS MATERIALIZED (
        SELECT 1 FROM input i
        WHERE EXISTS (SELECT 1 FROM public.emendas_exercises
          WHERE municipality_id=$2::uuid AND year=i.exercise_year AND is_active)
          AND EXISTS (SELECT 1 FROM public.emendas_spheres WHERE id=i.sphere_id AND is_active)
          AND EXISTS (SELECT 1 FROM public.emendas_processing_organizations
            WHERE id=i.processing_organization_id AND is_active)
          AND EXISTS (SELECT 1 FROM public.emendas_situations WHERE id=i.situation_id AND is_active)
          AND (SELECT count(*) FROM eligible_authors)=(SELECT count(*) FROM incoming_authors)
          AND (SELECT count(DISTINCT councilor_user_id) FROM incoming_authors)=(SELECT count(*) FROM incoming_authors)
          AND (SELECT count(*) FROM incoming_authors WHERE is_primary)=1
          AND ((i.has_coauthorship AND (SELECT count(*) FROM incoming_authors)>1)
            OR (NOT i.has_coauthorship AND (SELECT count(*) FROM incoming_authors)=1))
      ), changed AS (
        UPDATE public.emendas_amendments a
        SET exercise_year=i.exercise_year, number=i.number, object=i.object,
            sphere_id=i.sphere_id, processing_organization_id=i.processing_organization_id,
            situation_id=i.situation_id, presentation_date=i.presentation_date,
            total_amount_minor_units=i.total_amount_minor_units,
            has_coauthorship=i.has_coauthorship, execution_method=i.execution_method,
            recipient_name=i.recipient_name, recipient_legal_nature=i.recipient_legal_nature,
            recipient_legal_nature_other=i.recipient_legal_nature_other,
            recipient_cnpj=i.recipient_cnpj,
            transfer_amount_minor_units=i.transfer_amount_minor_units,
            version=a.version+1, updated_at=$6::timestamptz
        FROM input i
        WHERE a.id=$1::uuid AND a.municipality_id=$2::uuid
          AND a.organization_id=$3::uuid AND a.version=$4::bigint
          AND a.status='elaboration'
          AND EXISTS (SELECT 1 FROM preconditions)
        RETURNING a.id, a.municipality_id, a.organization_id, a.version
      ), matched_authors AS (
        UPDATE public.emendas_authors existing
        SET councilor_user_id=participant.councilor_user_id, is_active=true
        FROM eligible_authors participant CROSS JOIN changed
        WHERE existing.municipality_id=$2::uuid
          AND existing.organization_id=$3::uuid
          AND existing.councilor_user_id IS NULL
          AND lower(btrim(existing.display_name))=lower(btrim(participant.name))
          AND NOT EXISTS (SELECT 1 FROM public.emendas_authors linked
            WHERE linked.municipality_id=$2::uuid
              AND linked.organization_id=$3::uuid
              AND linked.councilor_user_id=participant.councilor_user_id)
        RETURNING existing.id, existing.councilor_user_id, existing.display_name
      ), inserted_authors AS (
        INSERT INTO public.emendas_authors
          (id, municipality_id, organization_id, display_name, is_active, councilor_user_id)
        SELECT participant.author_record_id, $2::uuid, $3::uuid,
          participant.name, true, participant.councilor_user_id
        FROM eligible_authors participant CROSS JOIN changed
        WHERE NOT EXISTS (SELECT 1 FROM matched_authors matched
          WHERE matched.councilor_user_id=participant.councilor_user_id)
        ON CONFLICT (municipality_id, organization_id, councilor_user_id)
          WHERE councilor_user_id IS NOT NULL
        DO UPDATE SET is_active=true
        RETURNING id, councilor_user_id, display_name
      ), linked_authors AS (
        SELECT * FROM matched_authors
        UNION ALL
        SELECT * FROM inserted_authors
      ), removed AS (
        DELETE FROM public.emendas_amendment_authors aa USING changed c
        WHERE aa.municipality_id=c.municipality_id
          AND aa.amendment_organization_id=c.organization_id
          AND aa.amendment_id=c.id
          AND NOT EXISTS (SELECT 1 FROM linked_authors linked WHERE linked.id=aa.author_id)
        RETURNING aa.amendment_id
      ), authorship AS (
        INSERT INTO public.emendas_amendment_authors
          (municipality_id, amendment_organization_id, amendment_id,
           author_organization_id, author_id, indicated_amount_minor_units, is_primary)
        SELECT c.municipality_id, c.organization_id, c.id, c.organization_id,
          linked.id, participant.indicated_amount_minor_units, participant.is_primary
        FROM changed c
        CROSS JOIN incoming_authors participant
        JOIN linked_authors linked ON linked.councilor_user_id=participant.councilor_user_id
        WHERE (SELECT count(*) FROM removed) >= 0
        ON CONFLICT (amendment_id, author_id)
        DO UPDATE SET indicated_amount_minor_units=EXCLUDED.indicated_amount_minor_units,
          is_primary=EXCLUDED.is_primary
        RETURNING amendment_id, author_id, indicated_amount_minor_units, is_primary
      ), revision AS (
        INSERT INTO public.emendas_amendment_revisions
          (id, municipality_id, organization_id, amendment_id, version,
           snapshot, recorded_at, actor_id, correlation_id)
        SELECT $7::uuid, c.municipality_id, c.organization_id, c.id, c.version,
          jsonb_set($8::jsonb, '{authors}', (
            SELECT COALESCE(jsonb_agg(jsonb_build_object(
              'authorId', linked.id,
              'councilorUserId', participant.councilor_user_id,
              'displayName', linked.display_name,
              'indicatedAmountMinorUnits', participant.indicated_amount_minor_units::text,
              'isPrimary', participant.is_primary
            ) ORDER BY participant.is_primary DESC, linked.display_name), '[]'::jsonb)
            FROM incoming_authors participant
            JOIN linked_authors linked ON linked.councilor_user_id=participant.councilor_user_id
          ), true), $6::timestamptz, $9::varchar, $10::uuid
        FROM changed c JOIN authorship aa ON aa.amendment_id=c.id
        RETURNING amendment_id
      ), audit AS (
        INSERT INTO public.emendas_audit_events
          (id, municipality_id, organization_id, actor_id, action, resource_type,
           resource_id, occurred_at, correlation_id, version)
        SELECT $11::uuid, c.municipality_id, c.organization_id, $9::varchar,
          'amendment.updated', 'amendment', c.id, $6::timestamptz, $10::uuid, c.version
        FROM changed c JOIN revision r ON r.amendment_id=c.id
        RETURNING resource_id
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', id::text, 'version', version::integer
      )), '[]'::jsonb) AS records
      FROM changed WHERE EXISTS (SELECT 1 FROM audit)`,
      [
        id, EMENDAS_MUNICIPALITY_ID, EMENDAS_ORGANIZATION_ID, expectedVersion,
        formJson, timestamp, revisionId, snapshot, actorId, correlationId, auditId,
      ],
    ),
  ]);
  const updated = rowsFrom<{ id: string }>(result)[0];
  return updated ? getAmendment(updated.id) : null;
}
