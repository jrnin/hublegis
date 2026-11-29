import type { CreateMinutes, MinutesCommand, MinutesStatus, MinutesVersion, SessionDossier } from "../../shared/sessionMinutes";
import type { PanelSql } from "../sessionCouncilorPanel/repository";
import { SessionReportConflictError, stableJson } from "./domain";
import { contentHash, dossierSql, json, SessionDossierRepository } from "./dossier";

export class MinutesAccessError extends Error { status = 403; }
const authority = `(actor.role='admin' OR (actor.role='councilor' AND EXISTS (
  SELECT 1 FROM board_members bm JOIN boards b ON b.id=bm.board_id
  WHERE bm.user_id=actor.id AND b.legislature_id=actor.legislature_id
    AND CURRENT_DATE BETWEEN b.start_date AND b.end_date
)))`;
const expected: Record<MinutesCommand["action"], MinutesStatus> = { review: "draft", approve: "review", sign: "approved", publish: "signed" };
const target: Record<MinutesCommand["action"], MinutesStatus> = { review: "review", approve: "approved", sign: "signed", publish: "published" };

function version(row: any): MinutesVersion {
  return {
    id: row.id, eventId: row.event_id, version: row.version, revision: row.revision, status: row.status,
    body: row.body, snapshot: row.snapshot, contentHash: row.content_hash, reason: row.reason,
    createdBy: row.created_name, createdAt: row.created_at, approvedBy: row.approved_name, approvedAt: row.approved_at,
    signedBy: row.signed_name, signedAt: row.signed_at, signedHash: row.signed_hash,
    publishedAt: row.published_at, documentId: row.document_id, reportDocumentId: row.report_document_id, history: row.history,
  };
}
export type PublicationFiles = { minutes: { path: string; name: string }; report: { path: string; name: string } };

export async function isPublishedSessionDocument(sql: PanelSql, documentId: number) {
  const rows=await sql(`SELECT jsonb_build_object('protected',EXISTS(
    SELECT 1 FROM session_minutes_versions WHERE document_id=$1 OR report_document_id=$1
  )) AS result`,[documentId]);
  return json(rows[0]?.result)?.protected===true;
}

export class SessionMinutesRepository {
  readonly dossiers: SessionDossierRepository;
  constructor(private sql: PanelSql) { this.dossiers = new SessionDossierRepository(sql); }

  async canApprove(actorId: string) {
    const rows = await this.sql(`SELECT jsonb_build_object('allowed',EXISTS(
      SELECT 1 FROM users actor WHERE actor.id=$1 AND actor.is_active=true AND ${authority}
    )) AS result`, [actorId]);
    return json(rows[0]?.result)?.allowed === true;
  }
  async versions(eventId: number): Promise<MinutesVersion[]> {
    const rows = await this.sql(`SELECT COALESCE(jsonb_agg(to_jsonb(v) ORDER BY v.version DESC),'[]'::jsonb) AS records
      FROM session_minutes_versions v WHERE event_id=$1`, [eventId]);
    return (json<any[]>(rows[0]?.records) ?? []).map(version);
  }
  async get(eventId: number, number: number) {
    return (await this.versions(eventId)).find(item => item.version === number) ?? null;
  }
  async workspace(eventId: number, actorId: string) {
    const [dossier, versions, canApprove] = await Promise.all([this.dossiers.load(eventId), this.versions(eventId), this.canApprove(actorId)]);
    return dossier ? { dossier, versions, canApprove } : null;
  }

  async create(eventId: number, actorId: string, input: CreateMinutes) {
    const dossier = await this.dossiers.load(eventId);
    if (!dossier) throw new SessionReportConflictError("Encerre formalmente a sessão antes de consolidar a minuta.");
    if (dossier.sourceHash !== input.sourceHash) throw new SessionReportConflictError("Os fatos oficiais mudaram. Confira os registros e gere uma nova minuta.");
    if (input.expectedVersion > 1 && input.reason.length < 3) throw new SessionReportConflictError("Informe o motivo da retificação ou nova versão.");
    const hash = contentHash({ eventId, version: input.expectedVersion, body: input.body, snapshot: dossier });
    const rows = await this.sql(`
      WITH fresh AS (${dossierSql}), allowed AS MATERIALIZED (
        SELECT actor.id,actor.name FROM users actor CROSS JOIN fresh
        WHERE actor.id=$2 AND actor.is_active=true AND fresh.result->>'sourceHash'=$3
          AND fresh.result->'record'->'base'->'event'->>'id'=$1::text
      ), claimed AS (
        INSERT INTO session_minutes_heads(event_id,version,revision)
        SELECT $1,$4,1 FROM allowed WHERE
          ($4=1 OR EXISTS(SELECT 1 FROM session_minutes_heads WHERE event_id=$1 AND version=$4-1))
          AND NOT EXISTS(SELECT 1 FROM session_minutes_versions WHERE request_id=$5::uuid)
        ON CONFLICT(event_id) DO UPDATE SET version=excluded.version,revision=1
          WHERE session_minutes_heads.version=excluded.version-1
        RETURNING event_id
      ), saved AS (
        INSERT INTO session_minutes_versions(event_id,version,request_id,request_payload,body,snapshot,
          content_hash,reason,created_by,created_name,history)
        SELECT $1,$4,$5::uuid,$6::jsonb,$7,$8::jsonb,$9,$10,allowed.id,allowed.name,
          jsonb_build_array(jsonb_build_object('requestId',$5::text,'action','create','actor',allowed.name,
            'at',clock_timestamp()::text,'reason',$10::text))
        FROM allowed CROSS JOIN claimed
        ON CONFLICT DO NOTHING RETURNING *
      )
      SELECT jsonb_build_object('record',COALESCE((SELECT to_jsonb(saved) FROM saved),(
        SELECT to_jsonb(v) FROM session_minutes_versions v
        WHERE v.event_id=$1 AND v.request_id=$5::uuid AND v.created_by=$2 AND v.request_payload=$6::jsonb
      ))) AS result`, [
      eventId,actorId,input.sourceHash,input.expectedVersion,input.requestId,JSON.stringify(input),
      input.body,JSON.stringify(dossier),hash,input.reason,
    ]);
    const saved = json(rows[0]?.result)?.record;
    if (!saved) throw new SessionReportConflictError("A versão ou os fatos da sessão mudaram. Atualize a conferência antes de salvar.");
    return version(saved);
  }

  async command(eventId: number, number: number, actorId: string, command: MinutesCommand, files?: PublicationFiles) {
    if (command.action !== "review" && !await this.canApprove(actorId)) {
      throw new MinutesAccessError("Somente administrador ou membro da Mesa Diretora vigente pode aprovar, assinar ou publicar atas.");
    }
    if (command.action === "publish" && !files) throw new SessionReportConflictError("Os PDFs oficiais precisam ser gerados antes da publicação.");
    const payload = { ...command, actorId };
    const rows = await this.sql(`
      WITH fresh AS (${dossierSql}), authorized AS MATERIALIZED (
        SELECT actor.id,actor.name FROM users actor WHERE actor.id=$2 AND actor.is_active=true
          AND ($5::text='review' OR ${authority})
      ), claimed AS (
        UPDATE session_minutes_heads head SET revision=head.revision+1
        FROM fresh WHERE head.event_id=$1 AND head.version=$3 AND head.revision=$4
          AND EXISTS(SELECT 1 FROM authorized)
          AND EXISTS(SELECT 1 FROM session_minutes_versions v
            WHERE v.event_id=$1 AND v.version=$3 AND v.revision=$4 AND v.status=$6
              AND v.snapshot->>'sourceHash'=fresh.result->>'sourceHash'
              AND fresh.result->'record'->'base'->'event'->>'id'=$1::text
              AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v.history) h WHERE h->>'requestId'=$8))
        RETURNING head.event_id
      ), locked AS MATERIALIZED (
        SELECT v.*,authorized.name AS actor_name FROM session_minutes_versions v
        JOIN authorized ON true JOIN claimed ON claimed.event_id=v.event_id CROSS JOIN fresh
        WHERE v.event_id=$1 AND v.version=$3 AND v.revision=$4 AND v.status=$6
          AND v.version=(SELECT max(version) FROM session_minutes_versions WHERE event_id=$1)
          AND v.snapshot->>'sourceHash'=fresh.result->>'sourceHash'
          AND fresh.result->'record'->'base'->'event'->>'id'=$1::text
          AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v.history) h WHERE h->>'requestId'=$8)
        FOR UPDATE OF v
      ), documents_created AS (
        INSERT INTO documents(document_number,document_type,category,document_date,author_type,description,
          file_path,file_name,file_type,status,event_id,parent_document_id,exercicio)
        SELECT e.event_number,types.kind,'Sessões',clock_timestamp(),'Legislativo',
          types.kind||' — '||e.category||' nº '||e.event_number||' — versão '||locked.version,
          CASE WHEN types.kind='Ata de Sessão' THEN $10 ELSE $12 END,
          CASE WHEN types.kind='Ata de Sessão' THEN $11 ELSE $13 END,'application/pdf','Vigente',e.id,
          (SELECT CASE WHEN types.kind='Ata de Sessão' THEN previous.document_id ELSE previous.report_document_id END
            FROM session_minutes_versions previous WHERE previous.event_id=e.id AND previous.status='published'
            ORDER BY previous.version DESC LIMIT 1),
          EXTRACT(YEAR FROM e.event_date)::text
        FROM locked JOIN events e ON e.id=locked.event_id
        CROSS JOIN (VALUES('Ata de Sessão'),('Relatório de Sessão')) AS types(kind)
        WHERE $5='publish' RETURNING id,document_type
      ), saved AS (
        UPDATE session_minutes_versions v SET status=$7,revision=v.revision+1,
          approved_by=CASE WHEN $5='approve' THEN $2 ELSE v.approved_by END,
          approved_name=CASE WHEN $5='approve' THEN locked.actor_name ELSE v.approved_name END,
          approved_at=CASE WHEN $5='approve' THEN clock_timestamp() ELSE v.approved_at END,
          signed_by=CASE WHEN $5='sign' THEN $2 ELSE v.signed_by END,
          signed_name=CASE WHEN $5='sign' THEN locked.actor_name ELSE v.signed_name END,
          signed_at=CASE WHEN $5='sign' THEN clock_timestamp() ELSE v.signed_at END,
          signed_hash=CASE WHEN $5='sign' THEN v.content_hash ELSE v.signed_hash END,
          published_at=CASE WHEN $5='publish' THEN clock_timestamp() ELSE v.published_at END,
          document_id=COALESCE((SELECT id FROM documents_created WHERE document_type='Ata de Sessão'),v.document_id),
          report_document_id=COALESCE((SELECT id FROM documents_created WHERE document_type='Relatório de Sessão'),v.report_document_id),
          history=v.history||jsonb_build_array(jsonb_build_object('requestId',$8::text,'action',$5::text,
            'actor',locked.actor_name,'at',clock_timestamp()::text,'reason',$9::text,'payload',$14::jsonb))
        FROM locked WHERE v.id=locked.id RETURNING v.*
      )
      SELECT jsonb_build_object('record',COALESCE((SELECT to_jsonb(saved) FROM saved),(
        SELECT to_jsonb(v) FROM session_minutes_versions v WHERE v.event_id=$1 AND v.version=$3
          AND EXISTS(SELECT 1 FROM jsonb_array_elements(v.history) h WHERE h->>'requestId'=$8 AND h->'payload'=$14::jsonb)
          AND EXISTS(SELECT 1 FROM authorized)
      ))) AS result`, [
      eventId,actorId,number,command.expectedRevision,command.action,expected[command.action],target[command.action],
      command.requestId,command.reason,files?.minutes.path ?? "",files?.minutes.name ?? "",
      files?.report.path ?? "",files?.report.name ?? "",JSON.stringify(payload),
    ]);
    const result = json(rows[0]?.result)?.record;
    if (!result) throw new SessionReportConflictError("Etapa, versão ou fatos oficiais alterados. Confira a versão atual; aprovação, assinatura e publicação devem seguir a ordem.");
    return version(result);
  }
}
