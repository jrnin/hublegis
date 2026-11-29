import { canAccessManifestation, hashAccessKey, type ManifestationDomain } from "./domain";
import { ManifestationStoreError } from "./errors";
import type { ManifestationStaffContext } from "./manifestationApi";
import type { PublicSql } from "./publicRepository";

export type ResponseClaim = { id: string; token: string };
export function responseOwner(context: ManifestationStaffContext, id: string) {
  return hashAccessKey(`staff-response:${context.userId}:${id}`);
}

/** Uses the canonical case and attachment tables; public release is explicit in
 * the response audit event, never inferred from a file being attached. */
export class StaffCollaboration {
  constructor(private sql: PublicSql) {}

  async units() {
    return this.sql.query<{ id: string; name: string }>(
      "SELECT id,name FROM ouvidoria_administrative_units WHERE active ORDER BY name");
  }

  async accessible(id: string, context: ManifestationStaffContext) {
    const [record] = await this.sql.query<{
      id: string; domain: ManifestationDomain; unitId: string; status: string; version: number;
    }>(`SELECT id,domain,administrative_unit_id AS "unitId",status,version
        FROM ouvidoria_manifestations m WHERE m.id=$1::uuid
          AND NOT EXISTS (
            SELECT 1 FROM ouvidoria_audit_events deleted
            WHERE deleted.entity_type='MANIFESTATION'
              AND deleted.entity_id=m.id::text
              AND deleted.action='MANIFESTATION_DELETED'
          )`, [id]);
    if (!record || !canAccessManifestation(context, record.domain, record.unitId))
      throw new ManifestationStoreError("Manifestação não encontrada ou sem acesso a esta unidade.", 404);
    if (record.status !== "EM_ANALISE")
      throw new ManifestationStoreError("Reabra a manifestação antes de responder ou encaminhar.", 409);
    return record;
  }

  async respond(id: string, context: ManifestationStaffContext, publicNote: string, attachments: ResponseClaim[]) {
    if (!publicNote.trim() || publicNote.length > 5000 || attachments.length > 5 ||
      new Set(attachments.map((file) => file.id)).size !== attachments.length)
      throw new ManifestationStoreError("Confira a resposta e os anexos selecionados.", 400);
    const record = await this.accessible(id, context);
    const claims = JSON.stringify(attachments.map((file) => ({ id: file.id, tokenHash: hashAccessKey(file.token) })));
    const metadata = JSON.stringify({ publicNote, attachmentIds: attachments.map((file) => file.id) });
    // Lock all claimed staged files before validating count/ownership. Concurrent
    // sends cannot publish a partial response or claim the same file twice.
    const rows = await this.sql.query<{ updated: number }>(`
      WITH files AS MATERIALIZED (
        SELECT a.id,a.byte_length FROM ouvidoria_manifestation_attachments a
        JOIN jsonb_to_recordset($5::jsonb) AS c(id uuid,"tokenHash" text)
          ON a.id=c.id AND a.upload_token_hash=c."tokenHash"
        WHERE a.state='STAGED' AND a.expires_at>now() AND a.temporary_owner_hash=$6
        FOR UPDATE OF a
      ), changed AS (
        UPDATE ouvidoria_manifestations SET version=version+1,updated_at=now()
        WHERE id=$1::uuid AND administrative_unit_id=$2::uuid
          AND status='EM_ANALISE' AND version=$3
          AND NOT EXISTS (
            SELECT 1 FROM ouvidoria_audit_events deleted
            WHERE deleted.entity_type='MANIFESTATION'
              AND deleted.entity_id=ouvidoria_manifestations.id::text
              AND deleted.action='MANIFESTATION_DELETED'
          )
          AND (SELECT count(*) FROM files)=$4
          AND COALESCE((SELECT sum(byte_length) FROM files),0)<=10485760
        RETURNING id
      ), attached AS (
        UPDATE ouvidoria_manifestation_attachments a
        SET manifestation_id=m.id,state='ATTACHED',upload_token_hash=NULL,expires_at=NULL
        FROM changed m,files f WHERE a.id=f.id RETURNING a.id
      ), timeline AS (
        INSERT INTO ouvidoria_timeline_events(manifestation_id,event_type,public_description,is_public)
        SELECT id,'MANIFESTATION_RESPONSE_SENT',$7,true FROM changed RETURNING id
      ), audit AS (
        INSERT INTO ouvidoria_audit_events(actor_id,action,entity_type,entity_id,before_state,after_state,metadata)
        SELECT $8,'MANIFESTATION_RESPONSE_SENT','MANIFESTATION',id::text,
          '{"status":"EM_ANALISE"}'::jsonb,'{"status":"EM_ANALISE"}'::jsonb,$9::jsonb
        FROM changed RETURNING id
      )
      SELECT jsonb_build_array(jsonb_build_object(
        'updated',(SELECT count(*)::int FROM changed),
        'attached',(SELECT count(*)::int FROM attached),
        'timeline',(SELECT count(*)::int FROM timeline),
        'audit',(SELECT count(*)::int FROM audit))) AS records`, [
      id, record.unitId, record.version, attachments.length, claims,
      responseOwner(context, id), publicNote, context.userId, metadata,
    ]);
    if (Number(rows[0]?.updated) !== 1)
      throw new ManifestationStoreError("A manifestação mudou ou um anexo expirou. Atualize a tela e confira os arquivos.", 409);
  }

  async forward(id: string, context: ManifestationStaffContext, unitId: string, reason: string) {
    const record = await this.accessible(id, context);
    if (record.unitId === unitId)
      throw new ManifestationStoreError("Selecione uma unidade diferente da atual.", 400);
    const rows = await this.sql.query<{ updated: number }>(`
      WITH destination AS (
        SELECT id,name FROM ouvidoria_administrative_units WHERE id=$4::uuid AND active
      ), source AS (
        SELECT name FROM ouvidoria_administrative_units WHERE id=$2::uuid
      ), moved AS (
        UPDATE ouvidoria_manifestations SET administrative_unit_id=$4::uuid,
          updated_at=now(),version=version+1
        WHERE id=$1::uuid AND administrative_unit_id=$2::uuid
          AND version=$3 AND status='EM_ANALISE' AND EXISTS(SELECT 1 FROM destination)
          AND NOT EXISTS (
            SELECT 1 FROM ouvidoria_audit_events deleted
            WHERE deleted.entity_type='MANIFESTATION'
              AND deleted.entity_id=ouvidoria_manifestations.id::text
              AND deleted.action='MANIFESTATION_DELETED'
          )
        RETURNING id
      ), timeline AS (
        INSERT INTO ouvidoria_timeline_events(manifestation_id,event_type,public_description,is_public)
        SELECT id,'MANIFESTATION_FORWARDED',NULL,false FROM moved RETURNING id
      ), audit AS (
        INSERT INTO ouvidoria_audit_events(actor_id,action,entity_type,entity_id,before_state,after_state,metadata)
        SELECT $5,'MANIFESTATION_FORWARDED','MANIFESTATION',id::text,
          jsonb_build_object('unitId',$2::text,'status','EM_ANALISE'),
          jsonb_build_object('unitId',$4::text,'status','EM_ANALISE'),
           jsonb_build_object(
             'fromUnitName',(SELECT name FROM source),
             'toUnitName',(SELECT name FROM destination),
             'internalNote',
            'Encaminhada de ' || (SELECT name FROM source) || ' para ' ||
            (SELECT name FROM destination) || '. Justificativa: ' || $6::text)
        FROM moved RETURNING id
      )
      SELECT jsonb_build_array(jsonb_build_object(
        'updated',(SELECT count(*)::int FROM moved),
        'audit',(SELECT count(*)::int FROM audit),
        'timeline',(SELECT count(*)::int FROM timeline))) AS records`, [
      id, record.unitId, record.version, unitId, context.userId, reason,
    ]);
    if (Number(rows[0]?.updated) !== 1)
      throw new ManifestationStoreError("A manifestação mudou ou a unidade de destino não está ativa. Atualize a tela.", 409);
  }
}
