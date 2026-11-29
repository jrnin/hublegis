import type { PublicConfig, PublicDomain, PublicSubject, PublicSubmission, PublicReceipt, PublicLookup, PublicUnit } from "@shared/ouvidoriaPublic";
import { randomUUID } from "node:crypto";
import { generatePublicProtocol, hashAccessKey, calculateBaseDeadline } from "./domain";
import { persistedDeadlineDisplay } from "./publicValidation";
import type { PublicAttachmentStorage, ValidatedStagedAttachment } from "./publicAttachmentStorage";

export const publicAttachmentLimits = {
  maximumFiles: 5,
  maximumFileBytes: 5 * 1024 * 1024,
  maximumTotalBytes: 10 * 1024 * 1024,
  allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
} as const;

export interface PublicSql {
  query<T extends Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}
function unwrapCteRows<T extends Record<string, unknown>>(rows: T[]): T[] {
  const records = rows.length === 1 ? rows[0]?.["records"] : undefined;
  return Array.isArray(records) ? records as T[] : rows;
}
export class PublicServiceError extends Error {
  constructor(public code: string, public status: number, message: string) { super(message); }
}
const unavailable = () => new PublicServiceError("NOT_CONFIGURED", 503, "O recebimento ainda não está disponível. A entidade precisa concluir as configurações oficiais.");
type Preparation = {
  ruleId: string; initialDays: number; prefix: string; codeLength: number; alphabet: string;
};
export function databaseErrorCode(error: unknown): { code?: string; message?: string; constraint?: string } {
  if (!error || typeof error !== "object") return {};
  const candidate = error as { code?: string; message?: string; constraint?: string; cause?: unknown };
  return candidate.code ? candidate : candidate.cause ? databaseErrorCode(candidate.cause) : {};
}

export class PublicRepository {
  constructor(private sql: PublicSql, private attachmentStorage?: PublicAttachmentStorage) {}

  async config(): Promise<PublicConfig> {
    const [types, units, policies, attachmentTable] = await Promise.all([
      this.sql.query<PublicConfig["types"][number]>(`
        SELECT t.id,t.domain,t.code,t.label,t.allows_anonymous AS "allowsAnonymous",
          t.requires_identity AS "requiresIdentity",
          (EXISTS(SELECT 1 FROM ouvidoria_deadline_rules r WHERE r.domain=t.domain
            AND (r.manifestation_type_id=t.id OR r.manifestation_type_id IS NULL) AND r.effective_from <= now())
          AND EXISTS(SELECT 1 FROM ouvidoria_protocol_configurations p WHERE p.domain=t.domain)
          AND (SELECT count(*) FROM ouvidoria_workflow_states s WHERE s.domain=t.domain AND s.initial)=1
          AND EXISTS(SELECT 1 FROM ouvidoria_unit_subjects us JOIN ouvidoria_administrative_units u ON u.id=us.unit_id
            JOIN ouvidoria_subjects sub ON sub.id=us.subject_id WHERE us.active AND u.active AND sub.active)
          ) AS "registrationAvailable"
        FROM ouvidoria_manifestation_types t WHERE t.active ORDER BY t.sort_order,t.label`),
      this.units(),
      this.sql.query<{ domain: PublicDomain; url: string | null }>(
        'SELECT domain,privacy_policy_url AS url FROM ouvidoria_protocol_configurations'),
      this.sql.query<{ available: boolean }>(
        "SELECT to_regclass('ouvidoria_manifestation_attachments') IS NOT NULL AS available"),
    ]);
    const privacyPolicyUrls: PublicConfig["privacyPolicyUrls"] = { OUVIDORIA: null, ESIC: null };
    for (const policy of policies) {
      // Only safe protocols; legacy/manual configuration cannot introduce javascript: links.
      if (policy.url && /^https:\/\//i.test(policy.url)) privacyPolicyUrls[policy.domain] = policy.url;
    }
    const enabled = attachmentTable[0]?.available === true && this.attachmentStorage?.isConfigured?.() === true;
    return { types, units, privacyPolicyUrls, attachments: {
      enabled, enabledDomains: enabled ? ["OUVIDORIA"] : [],
      maximumFiles: publicAttachmentLimits.maximumFiles,
      maximumFileBytes: publicAttachmentLimits.maximumFileBytes,
      maximumTotalBytes: publicAttachmentLimits.maximumTotalBytes,
      allowedMimeTypes: [...publicAttachmentLimits.allowedMimeTypes],
    } };
  }
  async stageAttachment(attachment: ValidatedStagedAttachment, uploadTokenHash: string): Promise<void> {
    await this.sql.query(`WITH inserted AS (
      INSERT INTO ouvidoria_manifestation_attachments(
        id,private_object_key,original_name,verified_mime_type,byte_length,sha256,
        upload_token_hash,temporary_owner_hash,state,expires_at)
      VALUES($1::uuid,$2,$3,$4,$5,$6,$7,$8,'STAGED',$9::timestamptz)
      RETURNING id
    ) SELECT coalesce(jsonb_agg(id), '[]'::jsonb) AS records FROM inserted`, [
      attachment.id, attachment.privateObjectKey, attachment.originalName,
      attachment.verifiedMimeType, attachment.byteLength, attachment.sha256,
      uploadTokenHash, attachment.temporaryOwnerHash, attachment.expiresAt.toISOString(),
    ]);
  }
  async deleteStagedAttachment(id: string, uploadTokenHash: string): Promise<boolean> {
    const deleted = unwrapCteRows(await this.sql.query<{ id: string; records?: unknown }>(`WITH deleted AS (
      DELETE FROM ouvidoria_manifestation_attachments
      WHERE id=$1::uuid AND upload_token_hash=$2 AND state='STAGED'
      RETURNING id
    ) SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id)), '[]'::jsonb) AS records
      FROM deleted`, [id, uploadTokenHash]));
    return deleted.some((row) => row.id === id);
  }
  async expireStagedAttachments(): Promise<Array<{ id: string; private_object_key: string; temporary_owner_hash: string }>> {
    return unwrapCteRows(await this.sql.query<{ id: string; private_object_key: string; temporary_owner_hash: string; records?: unknown }>(`WITH deleted AS (
      DELETE FROM ouvidoria_manifestation_attachments
      WHERE state='STAGED' AND expires_at <= now()
      RETURNING id,private_object_key AS "privateObjectKey",temporary_owner_hash AS "temporaryOwnerHash"
    ) SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id',id,'private_object_key',"privateObjectKey",'temporary_owner_hash',"temporaryOwnerHash"
    )), '[]'::jsonb) AS records FROM deleted`));
  }
  async units(): Promise<PublicUnit[]> {
    return this.sql.query<PublicUnit>(`
      SELECT u.id,u.name FROM ouvidoria_administrative_units u WHERE u.active
      AND EXISTS(SELECT 1 FROM ouvidoria_unit_subjects us JOIN ouvidoria_subjects s ON s.id=us.subject_id
        WHERE us.unit_id=u.id AND us.active AND s.active) ORDER BY u.sort_order,u.name`);
  }
  async subjects(unitId: string): Promise<PublicSubject[]> {
    return this.sql.query<PublicSubject>(`
      SELECT s.id,s.name,COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id',c.id,'name',c.name) ORDER BY c.sort_order,c.name)
        FROM ouvidoria_subject_categories sc JOIN ouvidoria_categories c ON c.id=sc.category_id
        WHERE sc.subject_id=s.id AND sc.active AND c.active), '[]'::jsonb) AS categories
      FROM ouvidoria_unit_subjects us JOIN ouvidoria_subjects s ON s.id=us.subject_id
      JOIN ouvidoria_administrative_units u ON u.id=us.unit_id
      WHERE us.unit_id=$1::uuid AND us.active AND s.active AND u.active ORDER BY s.sort_order,s.name`, [unitId]);
  }
  async takeLimit(bucketHash: string, maximum: number, seconds: number): Promise<boolean> {
    const [row] = await this.sql.query<{ allowed: boolean }>(
      "SELECT ouvidoria_take_public_limit($1,$2,$3) AS allowed", [bucketHash, maximum, seconds]);
    return row?.allowed === true;
  }
  async register(data: PublicSubmission, requestId: string): Promise<PublicReceipt> {
    // Generate a non-sequential protocol. PostgreSQL revalidates the
    // selected rule, configuration and references atomically, and stores the deadline snapshot.
    for (let attempt = 0; attempt < 3; attempt++) {
      const openedAt = new Date();
      const [preparation] = await this.sql.query<Preparation>(`
        SELECT r.id AS "ruleId",r.initial_days AS "initialDays",p.prefix,
          p.random_code_length AS "codeLength",p.alphabet
        FROM ouvidoria_manifestation_types t
        JOIN ouvidoria_protocol_configurations p ON p.domain=t.domain
        JOIN LATERAL (SELECT * FROM ouvidoria_deadline_rules dr WHERE dr.domain=t.domain
          AND (dr.manifestation_type_id=t.id OR dr.manifestation_type_id IS NULL)
          AND dr.effective_from <= $3::timestamp
          ORDER BY (dr.manifestation_type_id IS NOT NULL) DESC,dr.effective_from DESC,dr.version DESC LIMIT 1) r ON true
        WHERE t.id=$1::uuid AND t.domain=$2 AND t.active`, [data.typeId, data.domain, openedAt.toISOString()]);
      if (!preparation) throw unavailable();
      const protocol = generatePublicProtocol(data.domain, openedAt.getUTCFullYear(),
        preparation.codeLength, preparation.alphabet, preparation.prefix);
      // Keep the legacy atomic function's required hash argument without issuing a key.
      // This compatibility value is never exposed or used for public consultation.
      const legacyHash = hashAccessKey(randomUUID());
      const deadline = calculateBaseDeadline(openedAt, preparation.initialDays, openedAt);
      try {
        const { attachments = [], ...manifestationData } = data;
        const params = [JSON.stringify(manifestationData), protocol, legacyHash, preparation.ruleId,
          openedAt.toISOString(), deadline.legalDueAt.toISOString(), requestId];
        const [row] = attachments.length
          ? await this.sql.query<{ receipt: PublicReceipt }>(`
            SELECT ouvidoria_register_manifestation_with_attachments(
              $1::jsonb,$2::varchar,$3::varchar,$4::uuid,$5::timestamp,$6::timestamp,$7::uuid,$8::jsonb
            ) AS receipt`, [...params, JSON.stringify(attachments.map(({ id, token }) =>
              ({ id, tokenHash: hashAccessKey(token) })) )])
          : await this.sql.query<{ receipt: PublicReceipt }>(`
            SELECT ouvidoria_register_manifestation($1::jsonb,$2::varchar,$3::varchar,$4::uuid,
              $5::timestamp,$6::timestamp,$7::uuid) AS receipt`, params);
        if (!row?.receipt) throw unavailable();
        return row.receipt;
      } catch (error: unknown) {
        const cause = databaseErrorCode(error);
        if (cause.code === "23505" && cause.constraint === "ouvidoria_manifestations_protocol_uidx") continue;
        if (cause.code === "P0001" && cause.message === "CONFIG_CHANGED") continue;
        if (cause.code === "P0001" && ["INVALID_IDENTIFICATION", "INVALID_INPUT", "INVALID_DESTINATION", "INVALID_ATTACHMENT"].includes(cause.message ?? ""))
          throw new PublicServiceError("INVALID_INPUT", 400, "Confira a identificação, o tipo e o destino selecionados.");
        if (cause.code === "P0001" && cause.message === "NOT_CONFIGURED") throw unavailable();
        throw error;
      }
    }
    throw new PublicServiceError("RETRY_LATER", 409, "Não foi possível registrar agora. Revise os dados e tente novamente.");
  }
  async lookup(protocol: string, requestId: string): Promise<PublicLookup | null> {
    const [row] = await this.sql.query<{
      id: string; protocol: string; domain: PublicDomain; openedAt: string; currentDueAt: string;
      typeLabel: string; unitName: string; statusLabel: string;
    }>(`
      SELECT m.id,m.protocol,m.domain,m.opened_at AT TIME ZONE 'UTC' AS "openedAt",
        m.current_due_at AT TIME ZONE 'UTC' AS "currentDueAt",t.label AS "typeLabel",
        u.name AS "unitName",s.label AS "statusLabel"
      FROM ouvidoria_manifestations m
      JOIN ouvidoria_manifestation_types t ON t.id=m.manifestation_type_id
      JOIN ouvidoria_administrative_units u ON u.id=m.administrative_unit_id
      JOIN ouvidoria_workflow_states s ON s.domain=m.domain AND s.code=m.status
      WHERE m.protocol=$1
        AND NOT EXISTS (
          SELECT 1 FROM ouvidoria_audit_events deleted
          WHERE deleted.entity_type='MANIFESTATION'
            AND deleted.entity_id=m.id::text
            AND deleted.action='MANIFESTATION_DELETED'
        )`, [protocol]);
    await this.auditLookup(!!row, row?.id, requestId);
    if (!row) return null;
    const timeline = await this.sql.query<{ date: string; description: string }>(`
      SELECT created_at AT TIME ZONE 'UTC' AS date,public_description AS description
      FROM ouvidoria_timeline_events WHERE manifestation_id=$1::uuid AND is_public
        AND public_description IS NOT NULL ORDER BY created_at,id`, [row.id]);
    // Deliberate allowlist: no operational description, personal data, hashes or internal IDs.
    const dateString = (date: string) => new Date(date).toISOString();
    const responseAttachments = await this.sql.query<{
      id: string; name: string; mimeType: string; byteLength: number; respondedAt: string;
    }>(`
      SELECT a.id,a.original_name AS name,a.verified_mime_type AS "mimeType",
        a.byte_length AS "byteLength",e.created_at AT TIME ZONE 'UTC' AS "respondedAt"
      FROM ouvidoria_manifestation_attachments a
      JOIN ouvidoria_audit_events e ON e.entity_type='MANIFESTATION' AND e.entity_id=a.manifestation_id::text
        AND e.action='MANIFESTATION_RESPONSE_SENT' AND e.metadata->'attachmentIds' ? a.id::text
      WHERE a.manifestation_id=$1::uuid AND a.state='ATTACHED'
      ORDER BY e.created_at,a.created_at,a.id`, [row.id]);
    return {
      protocol: row.protocol, domain: row.domain, openedAt: dateString(row.openedAt),
      currentDueAt: dateString(row.currentDueAt), typeLabel: row.typeLabel, unitName: row.unitName,
      statusLabel: row.statusLabel, deadline: persistedDeadlineDisplay(dateString(row.currentDueAt)),
      responseAttachments: responseAttachments.map((file) => ({ ...file, respondedAt: dateString(file.respondedAt) })),
      timeline: timeline.map((event) => ({ date: dateString(event.date), description: event.description })),
    };
  }
  async publicResponseAttachment(protocol: string, id: string) {
    const [attachment] = await this.sql.query<{
      id: string; manifestationId: string; originalName: string; verifiedMimeType: string;
      byteLength: number; privateObjectKey: string;
    }>(`SELECT a.id,a.manifestation_id AS "manifestationId",a.original_name AS "originalName",
      a.verified_mime_type AS "verifiedMimeType",a.byte_length AS "byteLength",
      a.private_object_key AS "privateObjectKey"
      FROM ouvidoria_manifestation_attachments a
      JOIN ouvidoria_manifestations m ON m.id=a.manifestation_id
      WHERE m.protocol=$1 AND a.id=$2::uuid AND a.state='ATTACHED'
        AND NOT EXISTS (
          SELECT 1 FROM ouvidoria_audit_events deleted
          WHERE deleted.entity_type='MANIFESTATION'
            AND deleted.entity_id=m.id::text
            AND deleted.action='MANIFESTATION_DELETED'
        )
        AND EXISTS(SELECT 1 FROM ouvidoria_audit_events e
          WHERE e.entity_type='MANIFESTATION' AND e.entity_id=m.id::text
          AND e.action='MANIFESTATION_RESPONSE_SENT' AND e.metadata->'attachmentIds' ? a.id::text)`,
    [protocol, id]);
    return attachment;
  }
  async auditLookup(success: boolean, entityId: string | undefined, requestId: string): Promise<void> {
    await this.sql.query(`WITH recorded AS (
      INSERT INTO ouvidoria_audit_events(action,entity_type,entity_id,request_id)
      VALUES($1,'MANIFESTATION',$2,$3) RETURNING id
    ) SELECT COALESCE(jsonb_agg(recorded), '[]'::jsonb) AS records FROM recorded`, [
      success ? "PUBLIC_LOOKUP_SUCCEEDED" : "PUBLIC_LOOKUP_FAILED", entityId ?? null, requestId,
    ]);
  }
}