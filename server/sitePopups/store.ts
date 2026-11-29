import { randomUUID } from "node:crypto";

export type PopupRow = {
  id: string;
  title: string | null;
  redirectUrl: string | null;
  displaySize: "small" | "medium" | "large";
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};
export type PopupInput = {
  title: string | null;
  redirectUrl: string | null;
  displaySize: "small" | "medium" | "large";
  isActive: boolean;
  image?: { data: string; mimeType: string; fileName: string; fileSize: number };
};
export interface PopupSql {
  query(text: string, params?: unknown[]): Promise<unknown>;
  lockedWrite(text: string, params: unknown[]): Promise<unknown>;
}

const projection = `id::text AS id, NULLIF(title, '') AS title, NULLIF(redirect_url, '') AS "redirectUrl",
  display_size AS "displaySize", is_active AS "isActive",
  created_at AS "createdAt", updated_at AS "updatedAt"`;
const returning = `RETURNING ${projection}`;
const envelope = (source: string) => `SELECT COALESCE(jsonb_agg(records), '[]'::jsonb) AS records FROM (${source}) records`;
export const POPUP_WRITE_LOCK = "SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext('site-popups'))) popup_lock";

export function popupRecords<T>(result: unknown): T[] {
  if (!Array.isArray(result) || result.length !== 1 ||
      typeof result[0] !== "object" || !result[0] || !Array.isArray(result[0].records)) {
    throw new Error("Resposta inválida do banco de pop-ups.");
  }
  return result[0].records as T[];
}

export class SitePopupStore {
  constructor(private readonly sql: PopupSql) {}

  async list(): Promise<PopupRow[]> {
    return popupRecords(await this.sql.query(envelope(`SELECT ${projection} FROM site_popups ORDER BY created_at DESC, id`)));
  }

  async active(): Promise<PopupRow | null> {
    return popupRecords<PopupRow>(await this.sql.query(envelope(`SELECT ${projection} FROM site_popups WHERE is_active LIMIT 1`)))[0] ?? null;
  }

  async image(id: string): Promise<{ data: string; mimeType: string } | null> {
    return popupRecords<{ data: string; mimeType: string }>(await this.sql.query(envelope(
      `SELECT image_data AS data, mime_type AS "mimeType" FROM site_popups WHERE id = $1::uuid`,
    ), [id]))[0] ?? null;
  }

  async create(input: PopupInput): Promise<PopupRow> {
    if (!input.image) throw new Error("A imagem é obrigatória.");
    const result = await this.sql.lockedWrite(`WITH deactivated AS (
      UPDATE site_popups SET is_active = false, updated_at = now() WHERE $5::boolean AND is_active RETURNING id
    ), inserted AS (
      INSERT INTO site_popups(id,title,redirect_url,display_size,is_active,image_data,mime_type,file_name,file_size)
      SELECT $1::uuid,NULLIF($2::varchar,''),NULLIF($3::varchar,''),$4::varchar,$5::boolean,$6,$7,$8,$9::integer
      FROM (SELECT count(*) FROM deactivated) completed
      ${returning}
    ) ${envelope("SELECT * FROM inserted")}`, [
      randomUUID(), input.title, input.redirectUrl, input.displaySize, input.isActive,
      input.image.data, input.image.mimeType, input.image.fileName, input.image.fileSize,
    ]);
    const row = popupRecords<PopupRow>(result)[0];
    if (!row) throw new Error("O banco não confirmou o cadastro do pop-up.");
    return row;
  }

  async update(id: string, input: PopupInput): Promise<PopupRow | null> {
    // Omit image assignments when preserving the image. Null optional image
    // parameters are not reliably decoded by the current HTTP SQL transport.
    const imageUpdate = input.image
      ? ", image_data = $6::text, mime_type = $7::varchar, file_name = $8::varchar, file_size = $9::integer"
      : "";
    const params: unknown[] = [id, input.title, input.redirectUrl, input.displaySize, input.isActive];
    if (input.image) params.push(input.image.data, input.image.mimeType, input.image.fileName, input.image.fileSize);
    const result = await this.sql.lockedWrite(`WITH target AS MATERIALIZED (
      SELECT id FROM site_popups WHERE id = $1::uuid
    ), deactivated AS (
      UPDATE site_popups SET is_active = false, updated_at = now()
      WHERE $5::boolean AND is_active AND id <> $1::uuid AND EXISTS (SELECT 1 FROM target) RETURNING id
    ), updated AS (
      UPDATE site_popups SET title = NULLIF($2::varchar,''), redirect_url = NULLIF($3::varchar,''),
        display_size = $4::varchar, is_active = $5::boolean,
        updated_at = now() ${imageUpdate}
      WHERE id = $1::uuid AND (SELECT count(*) FROM deactivated) >= 0 ${returning}
    ) ${envelope("SELECT * FROM updated")}`, params);
    return popupRecords<PopupRow>(result)[0] ?? null;
  }

  async activate(id: string, isActive: boolean): Promise<PopupRow | null> {
    const result = await this.sql.lockedWrite(`WITH target AS MATERIALIZED (
      SELECT id FROM site_popups WHERE id = $1::uuid
    ), deactivated AS (
      UPDATE site_popups SET is_active = false, updated_at = now()
      WHERE $2::boolean AND is_active AND id <> $1::uuid AND EXISTS (SELECT 1 FROM target) RETURNING id
    ), updated AS (
      UPDATE site_popups SET is_active = $2::boolean, updated_at = now()
      WHERE id = $1::uuid AND (SELECT count(*) FROM deactivated) >= 0 ${returning}
    ) ${envelope("SELECT * FROM updated")}`, [id, isActive]);
    return popupRecords<PopupRow>(result)[0] ?? null;
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.sql.lockedWrite(`WITH removed AS (
      DELETE FROM site_popups WHERE id = $1::uuid RETURNING id::text AS id
    ) ${envelope("SELECT * FROM removed")}`, [id]);
    return popupRecords<{ id: string }>(result)[0]?.id === id;
  }
}