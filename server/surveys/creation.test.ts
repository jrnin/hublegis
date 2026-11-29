import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { createSurveyHandler, surveyCreationSchema } from "./creation";
import { SurveyManagementStore, surveyStatusHandler } from "./management";
import { PublicFormsStore } from "../publicForms/store";

export const sample = {
  title: "Consulta sobre a cidade", description: "Participe da consulta.", isActive: true,
  surveyJson: { locale: "pt-br", pages: [{ name: "page1", elements: [
    { type: "text", name: "question1", title: "Seu nome", isRequired: true },
    { type: "radiogroup", name: "question2", title: "Sua prioridade",
      choices: [{ value: "saude", text: "Saúde" }, { value: "educacao", text: "Educação" }] },
  ] }] },
};

test("visual form input accepts supported types and rejects invalid questions and configuration", () => {
  assert.equal(surveyCreationSchema.safeParse(sample).success, true);
  for (const type of ["text", "comment", "radiogroup", "checkbox", "dropdown", "boolean", "rating"]) {
    const body = structuredClone(sample);
    body.surveyJson.pages[0].elements[1].type = type;
    assert.equal(surveyCreationSchema.safeParse(body).success, true, type);
  }
  for (const body of [
    { ...sample, title: "" },
    { ...sample, surveyJson: { pages: [] } },
    { ...sample, surveyJson: { pages: [{ name: "page1", elements: [] }] } },
    { ...sample, surveyJson: { pages: [{ name: "page1", elements: [
      { type: "text", name: "question1", title: "" },
    ] }] } },
    { ...sample, surveyJson: { pages: [{ name: "page1", elements: [
      { type: "radiogroup", name: "question1", title: "Escolha", choices: [] },
    ] }] } },
    { ...sample, surveyJson: { pages: [{ name: "page1", elements: [
      ...sample.surveyJson.pages[0].elements, sample.surveyJson.pages[0].elements[0],
    ] }] } },
    { ...sample, surveyJson: { pages: [{ name: "page1", elements: [
      { type: "html", name: "question1", title: "HTML", html: "<script>test</script>" },
    ] }] } },
    { ...sample, createdBy: "spoofed" },
  ]) assert.equal(surveyCreationSchema.safeParse(body).success, false);
});

test("authenticated creation, dates, empty responses and activation use the canonical form records", async () => {
  const pg = new PGlite();
  await pg.exec(`
    CREATE TABLE users(id varchar PRIMARY KEY, name varchar);
    INSERT INTO users VALUES('fixture-staff','Equipe de teste');
    CREATE TABLE surveys(id serial PRIMARY KEY,title varchar NOT NULL,description text,survey_json jsonb NOT NULL,
      is_active boolean DEFAULT true,created_by varchar REFERENCES users(id),
      created_at timestamp DEFAULT now(),updated_at timestamp DEFAULT now());
    CREATE TABLE survey_responses(id serial PRIMARY KEY,survey_id integer REFERENCES surveys(id),respostas jsonb,
      ip_address varchar,user_agent text,data_submissao timestamp DEFAULT now());
  `);
  const sql = async (text: string, params: unknown[] = []) => (await pg.query(text, params)).rows;
  const manager = new SurveyManagementStore(sql);
  const publicForms = new PublicFormsStore(sql);
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    if (req.get("X-Fixture-Auth") !== "yes") { res.status(401).json({ message: "Unauthorized" }); return; }
    Object.assign(req, { authenticatedUser: { id: "fixture-staff" } }); next();
  });
  app.post("/api/surveys", createSurveyHandler(sql));
  app.patch("/api/surveys/:id/status", surveyStatusHandler(manager));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const send = (path: string, body: unknown, method = "POST", auth = true) => fetch(`${base}${path}`, {
    method, headers: { "Content-Type": "application/json", ...(auth ? { "X-Fixture-Auth": "yes" } : {}) },
    body: JSON.stringify(body),
  });
  try {
    assert.equal((await send("/api/surveys", sample, "POST", false)).status, 401);
    assert.equal((await send("/api/surveys", { ...sample, title: "" })).status, 400);
    const response = await send("/api/surveys", sample);
    assert.equal(response.status, 201);
    const id = (await response.json()).survey.id;
    assert.ok(Number.isInteger(id));
    const listed = await manager.list() as Array<{ id: number; isActive: boolean; createdAt: string; responseCount: number }>;
    assert.equal(listed[0].id, id);
    assert.equal(listed[0].isActive, true);
    assert.equal(listed[0].responseCount, 0);
    assert.ok(new Date(listed[0].createdAt).getFullYear() > 2020);
    assert.deepEqual(await manager.responses(id), []);
    assert.equal(await manager.firstResponseDate(id), null);
    assert.equal((await publicForms.list())[0].id, id);
    assert.equal((await send(`/api/surveys/${id}/status`, { isActive: false }, "PATCH")).status, 200);
    assert.deepEqual(await publicForms.list(), []);
    assert.equal(await publicForms.detail(id), null);
    assert.equal((await send(`/api/surveys/${id}/status`, { isActive: true }, "PATCH")).status, 200);
    assert.equal(await publicForms.saveResponse(id, { question1: "Teste" }, "127.0.0.1", "fixture"), true);
    assert.equal((await manager.responses(id)).length, 1);
    assert.ok(await manager.firstResponseDate(id));
    const draftResponse = await send("/api/surveys", { ...sample, title: "Rascunho", isActive: false });
    assert.equal(draftResponse.status, 201);
    assert.equal((await manager.list()).length, 2);
    assert.equal((await publicForms.list()).length, 1);
    assert.equal((await send("/api/surveys/999/status", { isActive: true }, "PATCH")).status, 404);
    assert.equal((await send("/api/surveys/1/status", { isActive: "yes" }, "PATCH")).status, 400);
    assert.equal((await send("/api/surveys/1/status", { isActive: false }, "PATCH", false)).status, 401);
    assert.equal(await manager.detail(999), null);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pg.close();
  }
});