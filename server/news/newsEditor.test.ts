import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { getCouncilorNews, getNewsLinkOptions, getPublicNewsLinks, validateNewsLinks } from "./links";
import { verifiedNewsMime } from "./mediaValidation";
import type { PublicSql } from "../ouvidoriaEsic/publicRepository";

const pg = new PGlite();
const database: PublicSql = { query: async <T extends Record<string, unknown>>(text: string, params: unknown[] = []) =>
  (await pg.query<T>(text, params)).rows };
before(async () => {
  await pg.exec(`CREATE TABLE users(id varchar PRIMARY KEY,name text,slug text,profile_image_url text,partido text,role text);
    CREATE TABLE events(id serial PRIMARY KEY,event_number integer,event_date timestamp,event_time text,
      category text,description text,location text);
    CREATE TABLE news_articles(id serial PRIMARY KEY,title text,excerpt text,image_url text,
      status text,published_at timestamp,created_at timestamp DEFAULT now());`);
  await pg.exec(await readFile("migrations/0007_news_editor_links.sql", "utf8"));
  // Running the additive migration twice must remain safe.
  await pg.exec(await readFile("migrations/0007_news_editor_links.sql", "utf8"));
});
after(async () => { await pg.close(); });

test("empty linking options have explicit arrays", async () => {
  assert.deepEqual(await getNewsLinkOptions(database), { councilors: [], events: [] });
});
test("multiple councilors, one event and published-only profile coverage", async () => {
  await pg.exec(`INSERT INTO users VALUES('p1','Vereador Um','vereador-um',NULL,'ABC','councilor'),
    ('p2','Vereadora Dois','vereadora-dois',NULL,'DEF','councilor'),
    ('admin','Administrador',NULL,NULL,NULL,'admin');
    INSERT INTO events(event_number,event_date,event_time,category,description,location)
      VALUES(7,'2026-10-22','19:00','Sessão ordinária','Debate público','Plenário');
    INSERT INTO news_articles(title,excerpt,status,councilor_ids,event_id)
      VALUES('Notícia publicada','Resumo','published',ARRAY['p1','p2'],1),
      ('Rascunho privado','Resumo','draft',ARRAY['p1'],1);`);
  assert.deepEqual(await validateNewsLinks({ councilorIds: ["p1", "p2", "p1"], eventId: 1 }, database),
    { councilorIds: ["p1", "p2"], eventId: 1 });
  const options = await getNewsLinkOptions(database);
  assert.equal((options.councilors as unknown[]).length, 2);
  const links = await getPublicNewsLinks(1, database);
  assert.equal(links.available, true);
  assert.equal((links.councilors as unknown[]).length, 2);
  assert.equal((links.event as { id: number }).id, 1);
  assert.equal((await getCouncilorNews("p1", database)).length, 1);
  assert.equal((await getPublicNewsLinks(2, database)).available, false);
  assert.equal((await getPublicNewsLinks(999, database)).available, false);
});
test("reject nonexistent or non-councilor links without accepting arbitrary user IDs", async () => {
  await assert.rejects(validateNewsLinks({ councilorIds: ["admin"] }, database));
  await assert.rejects(validateNewsLinks({ councilorIds: ["unknown"] }, database));
  await assert.rejects(validateNewsLinks({ eventId: 999 }, database));
  await assert.rejects(validateNewsLinks({ eventId: "1" }, database));
  await assert.rejects(validateNewsLinks({ councilorIds: "p1" }, database));
});
test("editing and clearing links removes news from former profiles", async () => {
  await pg.exec("UPDATE news_articles SET councilor_ids=ARRAY['p2'],event_id=NULL WHERE id=1");
  assert.equal((await getCouncilorNews("p1", database)).length, 0);
  assert.equal((await getCouncilorNews("p2", database)).length, 1);
  await pg.exec("UPDATE news_articles SET councilor_ids='{}' WHERE id=1");
  assert.deepEqual(await validateNewsLinks({ councilorIds: [], eventId: null }, database),
    { councilorIds: [], eventId: null });
  const links = await getPublicNewsLinks(1, database);
  assert.deepEqual(links.councilors, []);
  assert.equal(links.event, null);
});
test("media type is verified from file contents, not browser MIME or extension", () => {
  assert.equal(verifiedNewsMime(Buffer.from("%PDF-1.7\\nDocument"), "document"), "application/pdf");
  assert.equal(verifiedNewsMime(Buffer.from("<script>alert(1)</script>"), "document"), undefined);
  assert.equal(verifiedNewsMime(Buffer.from("%PDF-1.7"), "gallery"), undefined);
  assert.equal(verifiedNewsMime(Buffer.from([137,80,78,71,13,10,26,10]), "gallery"), "image/png");
  assert.equal(verifiedNewsMime(Buffer.from([255,216,255,224]), "gallery"), "image/jpeg");
  assert.equal(verifiedNewsMime(Buffer.from("RIFF0000WEBP"), "gallery"), "image/webp");
  assert.equal(verifiedNewsMime(Buffer.from("PK random ZIP"), "document"), undefined);
});
