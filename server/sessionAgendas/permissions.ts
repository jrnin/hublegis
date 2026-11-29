import {
  defaultSessionAgendaPermissions,
  sessionAgendaPermissionsSchema,
  type SessionAgendaPermissions,
} from "../../shared/sessionAgendas";
import { neonSql } from "../db";

function decodeRoleList(value: unknown): unknown {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }
  return value;
}

export async function readSessionAgendaPermissions(): Promise<SessionAgendaPermissions> {
  const rows = await neonSql(`
    SELECT prepare_roles, review_roles, publish_roles
    FROM session_agenda_permissions
    WHERE id = 1
  `);
  const row = rows[0];
  if (!row) return defaultSessionAgendaPermissions;

  const parsed = sessionAgendaPermissionsSchema.safeParse({
    prepareRoles: decodeRoleList(row.prepare_roles),
    reviewRoles: decodeRoleList(row.review_roles),
    publishRoles: decodeRoleList(row.publish_roles),
  });
  if (!parsed.success) throw new Error("A configuração de permissões da gestão de pautas está inválida.");
  return parsed.data;
}

export async function writeSessionAgendaPermissions(
  permissions: SessionAgendaPermissions,
  actorId: string,
): Promise<SessionAgendaPermissions> {
  await neonSql(`
    INSERT INTO session_agenda_permissions(id, prepare_roles, review_roles, publish_roles, updated_by, updated_at)
    VALUES (1, $1::jsonb, $2::jsonb, $3::jsonb, $4::varchar, now())
    ON CONFLICT (id) DO UPDATE SET
      prepare_roles = EXCLUDED.prepare_roles,
      review_roles = EXCLUDED.review_roles,
      publish_roles = EXCLUDED.publish_roles,
      updated_by = EXCLUDED.updated_by,
      updated_at = EXCLUDED.updated_at
  `, [
    JSON.stringify(permissions.prepareRoles),
    JSON.stringify(permissions.reviewRoles),
    JSON.stringify(permissions.publishRoles),
    actorId,
  ]);
  return readSessionAgendaPermissions();
}
