import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { formDefinition, formRecords } from "./store";
import { createPublicFormsRouter, installPublicFormsBodyGuard } from "./http";
import { definition, formsFixture } from "./testFixture";

test("public forms expose only active metadata and normalize legacy SurveyJS definitions", async () => {
  const { pg, store } = await formsFixture();
  try {
    assert.deepEqual((await store.list()).map((row) => row.id), [2, 1]);
    assert.deepEqual(Object.keys((await store.list())[0]).sort(), ["description", "id", "title"]);
    assert.deepEqual((await store.detail(1))?.surveyJson, definition);
    assert.deepEqual((await store.detail(2))?.surveyJson, definition);
    assert.equal(await store.detail(3), null);
    assert.equal(await store.detail(999), null);
    assert.equal(await store.saveResponse(1, { contribuicao: "Teste" }, "127.0.0.1", "fixture"), true);
    const rows = (await pg.query<{ survey_id: number; respostas: unknown }>("SELECT survey_id, respostas FROM survey_responses")).rows;
    assert.deepEqual(rows, [{ survey_id: 1, respostas: { contribuicao: "Teste" } }]);
    await pg.query("UPDATE surveys SET is_active = false WHERE id = 1");
    assert.equal(await store.saveResponse(1, { contribuicao: "Fechado" }, "127.0.0.1", "fixture"), false);
    assert.equal(await store.saveResponse(3, {}, "127.0.0.1", "fixture"), false);
    assert.equal(await store.saveResponse(999, {}, "127.0.0.1", "fixture"), false);
    assert.equal((await pg.query("SELECT id FROM survey_responses")).rows.length, 1);
    await pg.query("UPDATE surveys SET is_active = false");
    assert.deepEqual(await store.list(), []);
  } finally { await pg.close(); }
});

test("malformed definitions and database responses fail explicitly", () => {
  for (const raw of ["invalid json", "[]", { title: "No questions" }, null]) {
    assert.throws(() => formDefinition(raw));
  }
  assert.throws(() => formRecords([]), /inválida/);
  assert.throws(() => formRecords([{ records: null }]), /inválida/);
  assert.deepEqual(formRecords([{ records: [] }]), []);
});

test("public HTTP listing, access and validated submissions need no login and reject closed forms", async () => {
  const { pg, store } = await formsFixture();
  const app = express();
  installPublicFormsBodyGuard(app);
  app.use(express.json({ limit: "50mb" }));
  app.use(createPublicFormsRouter(store));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/public/formularios`;
  const post = (id: number, body: unknown) => fetch(`${base}/${id}/respostas`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  try {
    const listed = await fetch(base);
    assert.equal(listed.status, 200);
    assert.equal(listed.headers.get("cache-control"), "no-store");
    assert.equal((await listed.json()).length, 2);
    assert.equal((await fetch(`${base}/2`)).status, 200);
    assert.equal((await fetch(`${base}/3`)).status, 404);
    assert.equal((await fetch(`${base}/999`)).status, 404);
    for (const id of ["invalid", "-1", "1.5", "2147483648"]) {
      assert.equal((await fetch(`${base}/${id}`)).status, 400);
    }
    assert.equal((await post(1, { respostas: {} })).status, 400);
    assert.equal((await post(1, { respostas: [] })).status, 400);
    assert.equal((await post(1, { respostas: { contribuicao: "Teste" }, data_submissao: "spoof" })).status, 400);
    assert.equal((await post(3, { respostas: { contribuicao: "Teste" } })).status, 404);
    assert.equal((await fetch(`${base}/1/respostas`, { method: "POST", body: "text" })).status, 415);
    assert.equal((await fetch(`${base}/1/respostas`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{",
    })).status, 400);
    assert.equal((await fetch(`${base}/1/respostas`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: '{"respostas":{"__proto__":{"polluted":true},"contribuicao":"Teste"}}',
    })).status, 400);
    assert.equal((await post(1, { respostas: { contribuicao: "x".repeat(300_000) } })).status, 413);
    const submitted = await post(2, { respostas: { contribuicao: "Participação de teste" } });
    assert.equal(submitted.status, 201);
    assert.equal((await submitted.json()).success, true);
    assert.equal((await pg.query<{ survey_id: number }>("SELECT survey_id FROM survey_responses")).rows[0].survey_id, 2);
    const originalSave = store.saveResponse.bind(store);
    store.saveResponse = async (...args) => {
      await pg.query("UPDATE surveys SET is_active = false WHERE id = $1", [args[0]]);
      return originalSave(...args);
    };
    assert.equal((await post(1, { respostas: { contribuicao: "Fechou durante o envio" } })).status, 404);
    assert.equal((await pg.query("SELECT id FROM survey_responses")).rows.length, 1);
    assert.equal((await fetch(base)).status, 200, "Malformed requests must not break the app");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pg.close();
  }
});