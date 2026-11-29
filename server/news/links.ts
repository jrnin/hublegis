import { z } from "zod";
import { neonSql } from "../db";
import { createPublicSqlAdapter } from "../ouvidoriaEsic/publicSqlAdapter";
import type { PublicSql } from "../ouvidoriaEsic/publicRepository";

export const newsLinksSchema = z.object({
  councilorIds: z.array(z.string().trim().min(1).max(255)).max(100).optional(),
  eventId: z.number().int().positive().nullable().optional(),
});
const sql = createPublicSqlAdapter((text, params) => neonSql(text, params));

export async function validateNewsLinks(input: unknown, database: PublicSql = sql) {
  const links = newsLinksSchema.parse(input);
  if (links.councilorIds) {
    links.councilorIds = Array.from(new Set(links.councilorIds));
    const [result] = await database.query<{ ids: string[] }>(
      `SELECT coalesce(jsonb_agg(id),'[]'::jsonb) AS ids FROM users
       WHERE role='councilor' AND id=ANY($1::varchar[])`, [links.councilorIds]);
    if (result.ids.length !== links.councilorIds.length) {
      throw new z.ZodError([{ code: "custom", path: ["councilorIds"], message: "Selecione vereadores válidos." }]);
    }
  }
  if (links.eventId != null) {
    const [result] = await database.query<{ valid: boolean }>(
      "SELECT EXISTS(SELECT 1 FROM events WHERE id=$1) AS valid", [links.eventId]);
    if (!result.valid) {
      throw new z.ZodError([{ code: "custom", path: ["eventId"], message: "Selecione um evento válido." }]);
    }
  }
  return links;
}

const councilorJson = `jsonb_build_object('id',u.id,'name',u.name,'slug',u.slug,
  'profileImageUrl',replace(u.profile_image_url,'/objects/','/public-objects/'),'partido',u.partido)`;
const eventJson = `jsonb_build_object('id',e.id,'eventNumber',e.event_number,
  'eventDate',e.event_date,'eventTime',e.event_time,'category',e.category,
  'description',e.description,'location',e.location)`;

export async function getNewsLinkOptions(database: PublicSql = sql) {
  const [result] = await database.query(`SELECT
    (SELECT coalesce(jsonb_agg(${councilorJson} ORDER BY u.name),'[]'::jsonb)
      FROM users u WHERE u.role='councilor') AS councilors,
    (SELECT coalesce(jsonb_agg(${eventJson} ORDER BY e.event_date DESC),'[]'::jsonb)
      FROM events e) AS events`);
  return result;
}

export async function getPublicNewsLinks(id: number, database: PublicSql = sql) {
  const [result] = await database.query(`SELECT
    EXISTS(SELECT 1 FROM news_articles WHERE id=$1 AND status='published') AS available,
    (SELECT coalesce(jsonb_agg(${councilorJson} ORDER BY u.name),'[]'::jsonb)
      FROM users u JOIN news_articles n ON u.id=ANY(n.councilor_ids)
      WHERE n.id=$1 AND n.status='published' AND u.role='councilor') AS councilors,
    (SELECT ${eventJson} FROM events e JOIN news_articles n ON n.event_id=e.id
      WHERE n.id=$1 AND n.status='published') AS event`, [id]);
  return result;
}

export async function getCouncilorNews(id: string, database: PublicSql = sql) {
  const [result] = await database.query<{ articles: unknown[] }>(`SELECT
    coalesce(jsonb_agg(jsonb_build_object('id',n.id,'title',n.title,'excerpt',n.excerpt,
      'imageUrl',replace(n.image_url,'/objects/','/public-objects/'),
      'publishedAt',n.published_at,'createdAt',n.created_at)
      ORDER BY n.published_at DESC NULLS LAST),'[]'::jsonb) AS articles
    FROM news_articles n WHERE n.status='published' AND $1=ANY(n.councilor_ids)`, [id]);
  return result.articles;
}
