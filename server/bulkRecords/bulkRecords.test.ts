import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import express from "express";
import { randomUUID } from "node:crypto";
import { BulkStore } from "./store";
import { createBulkRouter } from "./http";
import { recognizeFields } from "./recognition";
import { bulkActivitySchema, bulkDocumentSchema } from "@shared/bulkRecords";

const document = { date: "2026-10-07", type: "Ofício", description: "Ofício institucional", status: "Vigente", exercicio: "2026", authorType: "Legislativo" as const };
const activity = { ...document, number: 21, type: "Requerimento", status: "Em análise", authorIds: ["councilor-1", "councilor-2"], regimeTramitacao: "Ordinária" as const, approvalType: "" as const };
delete (activity as any).authorType;
const attachment = (index: number) => ({ filePath: `/objects/test/attempt/${index}-fingerprint`, fileName: `arquivo${index}.pdf`, fileType: "application/pdf" });
async function fixture() {
  const pg = new PGlite();
  await pg.exec(`
    CREATE TABLE activity_document_settings(module text,setting_type text,value text);
    INSERT INTO activity_document_settings VALUES
      ('document','type','Ofício'),('document','category','Concurso'),('document','status','Vigente'),('document','exercise','2026'),
      ('activity','type','Requerimento'),('activity','status','Em análise'),('activity','exercise','2026');
    CREATE TABLE users(id text PRIMARY KEY,role text);
    INSERT INTO users VALUES ('councilor-1','councilor'),('councilor-2','councilor'),('staff','admin'),('executive-1','executive');
    CREATE TABLE events(id integer PRIMARY KEY);
    INSERT INTO events VALUES(1);
    CREATE TABLE legislative_activities(id serial PRIMARY KEY,activity_number integer NOT NULL,
      activity_date timestamp NOT NULL,activity_type text,description text,situacao text,exercicio text,
      event_id integer,regime_tramitacao text,approval_type text,file_path text,file_name text,file_type text);
    CREATE TABLE legislative_activities_authors(activity_id integer REFERENCES legislative_activities,
      user_id text REFERENCES users,PRIMARY KEY(activity_id,user_id));
    CREATE TABLE documents(id serial PRIMARY KEY,document_number integer NOT NULL,document_date timestamp NOT NULL,
      document_type text,category text,description text,status text,exercicio text,author_type text,activity_id integer,
      event_id integer,parent_document_id integer,file_path text,file_name text,file_type text);
  `);
  const store = new BulkStore({
    async query(text, params = []) { return (await pg.query<Record<string, unknown>>(text, params)).rows; },
    async lockedWrite(text, params) {
      return pg.transaction(async (tx) => (await tx.query<Record<string, unknown>>(text, params)).rows);
    },
  });
  return { pg, store };
}
test("schemas enforce mandatory metadata, real dates and activity authors", () => {
  assert.equal(bulkDocumentSchema.safeParse(document).success, true);
  assert.equal(bulkDocumentSchema.safeParse({ ...document, date: "2026-02-30" }).success, false);
  assert.equal(bulkDocumentSchema.safeParse({ ...document, filePath: "/objects/foreign" }).success, false);
  assert.equal(bulkActivitySchema.safeParse({ ...activity, authorIds: [] }).success, false);
  assert.equal(bulkActivitySchema.safeParse({ ...activity, number: undefined }).success, false);
  assert.equal(bulkActivitySchema.safeParse({ ...activity, authorIds: ["councilor-1", "councilor-1"] }).success, false);
});
test("recognition respects configured types and avoids ambiguous or invalid dates", () => {
  assert.deepEqual(recognizeFields("PROJETO DE LEI No. 12\nEspinosa, 07 de outubro de 2026",
    ["Lei", "Projeto de Lei"], ["2026"]), { type: "Projeto de Lei", date: "2026-10-07", number: 12, exercicio: "2026" });
  assert.equal(recognizeFields("Lei de 01/03/2025.\nEspinosa, 07/10/2026", ["Lei"], ["2026"]).date, "2026-10-07");
  assert.equal(recognizeFields("Ofício\n01/03/2025\n02/03/2025", ["Ofício"], []).date, undefined);
  assert.equal(recognizeFields("Ofício\n31/02/2026", ["Ofício"], []).date, undefined);
  assert.equal(recognizeFields("Ofício\n07/10/2026", ["Lei"], []).type, undefined);
  assert.equal(recognizeFields("OFÍCIO Nº 12\nEncaminha Projeto de Lei", ["Ofício", "Projeto de Lei"], []).type, "Ofício");
  assert.equal(recognizeFields("Ofício\nData: 2026-10-07", ["Ofício"], []).date, "2026-10-07");
});
test("documents save together with independent metadata, optional numbering and retry protection", async () => {
  const { pg, store } = await fixture();
  try {
    const rows = [
      { ...document, category: "Concurso", number: 17, ...attachment(0) },
      { ...document, description: "Descrição do segundo", ...attachment(1) },
      { ...document, description: "Descrição do terceiro", ...attachment(2) },
    ];
    await store.validate("document", rows);
    await assert.rejects(store.validate("document", [{ ...document, category: "Categoria inexistente" }]));
    const saved = await store.save("document", rows, "/objects/test/");
    assert.deepEqual(saved.map((row) => row.number), [17, 18, 19]);
    const replay = await store.save("document", rows.map((row) => ({ ...row, filePath: row.filePath.replace("attempt", "retry") })), "/objects/test/");
    assert.deepEqual(replay, saved);
    assert.equal((await pg.query<{ count: number }>("SELECT count(*)::int AS count FROM documents")).rows[0].count, 3);
    assert.equal((await pg.query<{ description: string }>("SELECT description FROM documents WHERE document_number=18")).rows[0].description, "Descrição do segundo");
    assert.equal((await pg.query<{ category: string }>("SELECT category FROM documents WHERE document_number=17")).rows[0].category, "Concurso");
    assert.throws(() => store.match(saved, ["different"]), /outras informações/);
  } finally { await pg.close(); }
});
test("activity batch persists all authors and rolls back every record on a relational failure", async () => {
  const { pg, store } = await fixture();
  try {
    const rows = [{ ...activity, ...attachment(0) }, { ...activity, number: 22, ...attachment(1) }];
    await pg.exec("ALTER TABLE legislative_activities_authors ADD CHECK(user_id <> 'councilor-2')");
    await assert.rejects(store.save("activity", rows, "/objects/test/"));
    assert.equal((await pg.query<{ count: number }>("SELECT count(*)::int AS count FROM legislative_activities")).rows[0].count, 0);
    await pg.exec("ALTER TABLE legislative_activities_authors DROP CONSTRAINT legislative_activities_authors_user_id_check");
    await store.save("activity", rows, "/objects/test/");
    assert.equal((await pg.query<{ count: number }>("SELECT count(*)::int AS count FROM legislative_activities_authors")).rows[0].count, 4);
  } finally { await pg.close(); }
});
test("configuration and references are validated again at the write boundary", async () => {
  const { pg, store } = await fixture();
  try {
    await assert.rejects(store.validate("activity", [{ ...activity, authorIds: ["staff"] }]));
    const executive = { ...activity, authorIds: ["executive-1"], ...attachment(5), filePath: "/objects/executive/attempt/05-fingerprint" };
    await store.validate("activity", [executive]);
    await store.save("activity", [executive], "/objects/executive/");
    await assert.rejects(store.validate("document", [{ ...document, eventId: 999 }]));
    await store.validate("document", [document, document]);
    await pg.exec("DELETE FROM activity_document_settings WHERE setting_type='type' AND module='document'");
    await assert.rejects(store.save("document", [{ ...document, ...attachment(0) }, { ...document, ...attachment(1) }], "/objects/test/"), /configurações/);
    assert.equal((await pg.query<{ count: number }>("SELECT count(*)::int AS count FROM documents")).rows[0].count, 0);
  } finally { await pg.close(); }
});
test("authenticated multipart API saves once, isolates failed files and recovers an ambiguous commit", async () => {
  const { pg, store } = await fixture();
  const blobs = new Set<string>();
  const app = express();
  app.use("/api/bulk-records", createBulkRouter(store, {
    prefix: (_module, _actor, batchId) => `/objects/test/${batchId}/`,
    async put(_file, key) { blobs.add(key); },
    async remove(key) { blobs.delete(key); },
  }, (req, res, next) => {
    if (req.headers.authorization !== "Bearer fixture") { res.sendStatus(401); return; }
    (req as any).userId = "staff";
    next();
  }, async () => ({ suggestions: { type: "Ofício", date: "2026-10-07" }, method: "text", warnings: [], excerpt: "Ofício" })));
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.on("listening", resolve));
  const root = `http://127.0.0.1:${(server.address() as any).port}/api/bulk-records`;
  const batchId = randomUUID();
  async function send(items: unknown[], id = batchId, fileCount = items.length) {
    const data = new FormData();
    data.set("batchId", id); data.set("records", JSON.stringify(items));
    for (let index = 0; index < fileCount; index++) data.append("files", new Blob(["%PDF-1.4\nfixture"], { type: "application/pdf" }), `oficio${index}.pdf`);
    return fetch(`${root}/document`, { method: "POST", headers: { Authorization: "Bearer fixture" }, body: data });
  }
  try {
    assert.equal((await fetch(`${root}/document`, { method: "POST" })).status, 401);
    assert.equal((await send([document, { ...document, description: "" }], randomUUID())).status, 400);
    assert.equal(blobs.size, 0);
    assert.equal((await send([document, document], randomUUID(), 1)).status, 400);
    const first = await send([document, document]);
    assert.equal(first.status, 201, JSON.stringify(await first.clone().json()));
    const receipt = await first.json() as any;
    assert.equal(receipt.created.length, 2);
    const second = await send([document, document]);
    assert.equal((await second.json() as any).reused, true);
    assert.equal(blobs.size, 2);
    assert.equal((await send([document, { ...document, description: "Modificado" }])).status, 409);
    const originalSave = store.save.bind(store);
    store.save = async (...args) => { await originalSave(...args); throw new Error("Proxy response lost"); };
    const recovered = await send([document], randomUUID());
    assert.equal(recovered.status, 200);
    assert.equal((await recovered.json() as any).reused, true);
    assert.equal(blobs.size, 3);
    const data = new FormData();
    data.append("file", new Blob(["%PDF-1.4\nfixture"], { type: "application/pdf" }), "oficio.pdf");
    const analysis = await fetch(`${root}/document/analyze`, { method: "POST", headers: { Authorization: "Bearer fixture" }, body: data });
    assert.equal(analysis.status, 200);
    assert.equal((await analysis.json() as any).suggestions.type, "Ofício");
  } finally { server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); await pg.close(); }
});
