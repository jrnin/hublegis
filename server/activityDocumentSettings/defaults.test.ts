import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { initializeActivityDocumentSettings, originalActivityDocumentSettings } from "./defaults";
import type { PublicSql } from "../ouvidoriaEsic/publicRepository";
import { createPublicSqlAdapter } from "../ouvidoriaEsic/publicSqlAdapter";

const pg = new PGlite();
const database: PublicSql = createPublicSqlAdapter(async (text, params) => (await pg.query(text, params)).rows);
before(async () => {
  await pg.exec(`CREATE TABLE activity_document_settings(
    id serial PRIMARY KEY,module text NOT NULL,setting_type text NOT NULL,
    value text NOT NULL,sort_order integer NOT NULL DEFAULT 0);`);
  await pg.exec(await readFile("migrations/0008_activity_document_settings_initializations.sql", "utf8"));
});
after(async () => { await pg.close(); });
const reset = () => pg.exec("TRUNCATE activity_document_settings,activity_document_settings_initializations RESTART IDENTITY");

test("restores all original types, situations and exercises into an empty database", async () => {
  await reset();
  assert.equal(await initializeActivityDocumentSettings(database), 58);
  const counts = await database.query(`SELECT module,setting_type,count(*)::int AS total
    FROM activity_document_settings GROUP BY module,setting_type ORDER BY module,setting_type`);
  assert.deepEqual(counts.map(row => row.total), [5, 11, 14, 5, 4, 19]);
});
test("preserves custom options and existing original IDs and ordering", async () => {
  await reset();
  await pg.exec(`INSERT INTO activity_document_settings(module,setting_type,value,sort_order)
    VALUES ('document','type','Portaria',99),('activity','type','Tipo personalizado',80)`);
  assert.equal(await initializeActivityDocumentSettings(database), 57);
  const [existing] = await database.query("SELECT id,sort_order FROM activity_document_settings WHERE value='Portaria'");
  assert.deepEqual(existing, { id: 1, sort_order: 99 });
  const [custom] = await database.query("SELECT count(*)::int AS count FROM activity_document_settings WHERE value='Tipo personalizado'");
  assert.equal(custom.count, 1);
});
test("a restart does not duplicate defaults or restore deliberate administrator deletions", async () => {
  await reset();
  await initializeActivityDocumentSettings(database);
  assert.equal(await initializeActivityDocumentSettings(database), 0);
  await pg.exec("DELETE FROM activity_document_settings WHERE module='activity' AND value='Pauta'");
  assert.equal(await initializeActivityDocumentSettings(database), 0);
  const [count] = await database.query("SELECT count(*)::int AS total FROM activity_document_settings");
  assert.equal(count.total, 57);
});
test("initialization failure rolls back the marker, allowing a safe retry", async () => {
  await reset();
  await pg.exec("ALTER TABLE activity_document_settings ADD CONSTRAINT reject_seed CHECK(value <> 'Portaria')");
  await assert.rejects(initializeActivityDocumentSettings(database));
  const [count] = await database.query("SELECT count(*)::int AS total FROM activity_document_settings_initializations");
  assert.equal(count.total, 0);
  await pg.exec("ALTER TABLE activity_document_settings DROP CONSTRAINT reject_seed");
  assert.equal(await initializeActivityDocumentSettings(database), originalActivityDocumentSettings.length);
});
