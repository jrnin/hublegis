import { neonSql } from "../db";
import { defaultModuleAccess, moduleAccessSchema, normalizeModuleAccess, type ModuleAccessSettings, type ModuleAccessConfig } from "../../shared/moduleAccess";

export type AccessQuery = (text: string, params?: any[]) => Promise<any[]>;
export class ModuleAccessRepository {
  constructor(private query: AccessQuery = async (text, params = []) => await neonSql(text, params)) {}

  async read(): Promise<ModuleAccessSettings> {
    // Aggregate so Neon HTTP returns one row even before the first admin saves settings.
    const rows = await this.query(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'permissions', permissions, 'revision', revision
      )), '[]'::jsonb)::text AS records
      FROM profile_module_access WHERE id = 1
    `);
    const rawRecords = rows[0]?.records;
    const records = typeof rawRecords === "string" ? JSON.parse(rawRecords) : rawRecords;
    const row = Array.isArray(records) ? records[0] : undefined;
    if (!row) return { revision: 0, permissions: structuredClone(defaultModuleAccess) };
    return {
      revision: Number(row.revision),
      permissions: normalizeModuleAccess(moduleAccessSchema.parse(typeof row.permissions === "string" ? JSON.parse(row.permissions) : row.permissions)),
    };
  }

  async write(permissions: ModuleAccessConfig, revision: number, actorId: string): Promise<boolean> {
    const validated = normalizeModuleAccess(moduleAccessSchema.parse(permissions));
    // Return the write result via a SELECT CTE; do not rely on adapter DML RETURNING.
    const rows = await this.query(`
      WITH changed AS (
        INSERT INTO profile_module_access(id, permissions, revision, updated_by)
        SELECT 1, $1::jsonb, 1, $3::varchar WHERE $2::integer = 0
        ON CONFLICT (id) DO UPDATE SET
          permissions = EXCLUDED.permissions,
          revision = profile_module_access.revision + 1,
          updated_by = EXCLUDED.updated_by, updated_at = now()
        WHERE profile_module_access.revision = $2::integer
        RETURNING id
      ), updated AS (
        UPDATE profile_module_access SET permissions = $1::jsonb,
          revision = revision + 1, updated_by = $3::varchar, updated_at = now()
        WHERE id = 1 AND revision = $2::integer AND $2::integer > 0
        RETURNING id
      )
      SELECT (SELECT count(*) FROM changed) + (SELECT count(*) FROM updated) AS count
    `, [JSON.stringify(validated), revision, actorId]);
    return Number(rows[0]?.count) === 1;
  }
}
export const moduleAccessRepository = new ModuleAccessRepository();
