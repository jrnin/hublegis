import assert from "node:assert/strict";
import path from "node:path";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { chromium } from "playwright-core";
import { createSurveyHandler } from "../server/surveys/creation";
import { SurveyManagementStore, surveyStatusHandler } from "../server/surveys/management";
import { PublicFormsStore } from "../server/publicForms/store";
import { createPublicFormsRouter } from "../server/publicForms/http";

// Actual built app, new admin API and public responder; isolated staff/data only.
const pg = new PGlite();
await pg.exec(`
  CREATE TABLE users(id varchar PRIMARY KEY,name varchar);
  INSERT INTO users VALUES('fixture-staff','Equipe de teste');
  CREATE TABLE surveys(id serial PRIMARY KEY,title varchar NOT NULL,description text,survey_json jsonb NOT NULL,
    is_active boolean DEFAULT true,created_by varchar REFERENCES users(id),
    created_at timestamp DEFAULT now(),updated_at timestamp DEFAULT now());
  CREATE TABLE survey_responses(id serial PRIMARY KEY,survey_id integer REFERENCES surveys(id),respostas jsonb,
    ip_address varchar,user_agent text,data_submissao timestamp DEFAULT now(),created_at timestamp DEFAULT now());
`);
const sql = async (text: string, params: unknown[] = []) => (await pg.query(text, params)).rows;
const manager = new SurveyManagementStore(sql);
const app = express();
app.use(express.json());
app.get("/api/auth/user", (_req, res) => res.json({ id: "fixture-staff", name: "Equipe de teste", role: "admin", isActive: true }));
app.use((req, _res, next) => { Object.assign(req, { authenticatedUser: { id: "fixture-staff" } }); next(); });
let failCreate = true;
let holdCreate = false;
let releaseCreate: (() => void) | undefined;
let notifyCreate: (() => void) | undefined;
let calls = 0;
app.post("/api/surveys", async (_req, res, next) => {
  calls++;
  if (failCreate) { res.status(500).json({ message: "Falha temporária de teste." }); return; }
  if (holdCreate) await new Promise<void>((resolve) => { releaseCreate = resolve; notifyCreate?.(); });
  next();
}, createSurveyHandler(sql));
app.patch("/api/surveys/:id/status", surveyStatusHandler(manager));
app.get("/api/surveys", async (_req, res) => res.json(await manager.list()));
app.get("/api/surveys/:id/responses", async (req, res) => res.json(await manager.responses(Number(req.params.id))));
app.get("/api/surveys/:id/stats", async (req, res) => {
  const count = (await manager.responses(Number(req.params.id))).length;
  res.json({ totalResponses: count, responsesToday: count, responsesThisWeek: count, responsesThisMonth: count, averagePerDay: count });
});
app.get("/api/surveys/:id", async (req, res) => res.json(await manager.detail(Number(req.params.id))));
app.post("/api/surveys/import-from-code", (_req, res) => res.json({ alreadyExists: true, message: "O formulário padrão já está cadastrado." }));
app.use(createPublicFormsRouter(new PublicFormsStore(sql)));
app.get("/api/weather/current", (_req, res) => res.json({
  icon: "01d", temperature: 25, weatherDescription: "Dados de teste", timestamp: new Date().toISOString(),
}));
app.use("/api", (_req, res) => res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise<void>((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? "/repl/tools/bin/chromium",
  headless: true, args: ["--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors: string[] = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.addInitScript({ content: "window.VLibras = { Widget: function () {} };" });
await page.route(/youtube\.com|vlibras\.gov\.br/, (route) => route.abort());
const go = (url: string) => page.goto(`${base}${url}`, { waitUntil: "domcontentloaded" });
const save = () => page.getByRole("button", { name: "Salvar pesquisa", exact: true });
let stage = "new form route and validation";
try {
  await go("/formularios");
  await page.getByRole("button", { name: "Novo formulário", exact: true }).click();
  await page.getByRole("heading", { name: "Criar pesquisa pública", exact: true }).waitFor();
  await save().click();
  await page.getByText("Adicione pelo menos uma pergunta.", { exact: true }).waitFor();
  assert.equal(calls, 0);
  await page.locator("#survey-title").fill("Consulta sobre as praças");
  await page.locator("#survey-description").fill("Queremos ouvir os moradores.");
  await page.getByRole("button", { name: "Adicionar pergunta", exact: true }).click();
  await page.locator("#question1").fill("Qual praça você frequenta?");
  await page.locator("#question1-required").click();
  await page.getByRole("button", { name: "Adicionar pergunta", exact: true }).click();
  await page.locator("#question2").fill("Qual melhoria é mais importante?");
  await page.locator("#question2-type").click();
  await page.getByRole("option", { name: "Escolha única", exact: true }).click();
  await page.locator("#question2-options").fill("Iluminação");
  await save().click();
  await page.getByText("Inclua pelo menos duas opções não vazias.", { exact: true }).waitFor();
  assert.equal(calls, 0);
  await page.locator("#question2-options").fill("Iluminação\nLimpeza");
  stage = "question reorder, remove and preview";
  await page.getByRole("button", { name: "Mover pergunta 2 para cima", exact: true }).click();
  await page.getByRole("button", { name: "Adicionar pergunta", exact: true }).click();
  await page.getByRole("button", { name: "Excluir pergunta 3", exact: true }).click();
  assert.equal(await page.locator("#question3").count(), 0);
  await page.locator("#survey-active").click();
  await page.screenshot({ path: "/tmp/survey-editor-desktop.png", animations: "disabled", fullPage: true });
  stage = "failed creation preserves draft";
  await save().click();
  await page.locator("main [role=alert]").filter({ hasText: "Falha temporária de teste." }).waitFor();
  assert.equal(await page.locator("#survey-title").inputValue(), "Consulta sobre as praças");
  assert.equal(await page.locator("#question2-options").inputValue(), "Iluminação\nLimpeza");
  assert.equal((await manager.list()).length, 0);
  stage = "pending creation and confirmed save";
  failCreate = false; holdCreate = true;
  const started = new Promise<void>((resolve) => { notifyCreate = resolve; });
  await save().click();
  await started;
  await page.getByRole("button", { name: "Salvando pesquisa…", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Salvando pesquisa…", exact: true }).isDisabled(), true);
  assert.equal(await page.locator("#survey-title").isDisabled(), true);
  assert.equal((await manager.list()).length, 0);
  holdCreate = false; releaseCreate?.();
  await page.getByRole("heading", { name: "Consulta sobre as praças", exact: true }).waitFor();
  assert.equal(calls, 2);
  const rows = await manager.list() as Array<{ id: number; isActive: boolean }>;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].isActive, false);
  const id = rows[0].id;
  const saved = await manager.detail(id) as { surveyJson: { pages: Array<{ elements: Array<{ name: string }> }> } };
  assert.equal(saved.surveyJson.pages[0].elements[0].name, "question2");
  assert.deepEqual(await manager.responses(id), []);
  await page.getByRole("tab", { name: "Acesso Público", exact: true }).click();
  assert.equal(await page.getByRole("link", { name: "Abrir formulário", exact: true }).getAttribute("href"), `/public/formularios/${id}`);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  await page.getByRole("button", { name: "Copiar", exact: true }).click();
  await page.getByText("Link copiado", { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${base}/public/formularios/${id}`);
  stage = "activate and public participation";
  await go("/formularios");
  await page.getByRole("button", { name: "Ativar Consulta sobre as praças", exact: true }).click();
  await page.getByRole("button", { name: "Desativar Consulta sobre as praças", exact: true }).waitFor();
  await go("/public/formularios");
  await page.getByRole("link", { name: "Acessar formulário" }).click();
  await page.getByRole("textbox", { name: /Qual praça você frequenta/ }).fill("Praça central");
  await page.getByText("Iluminação", { exact: true }).evaluate((element) => element.scrollIntoView({ block: "center" }));
  await page.getByText("Iluminação", { exact: true }).click();
  assert.equal(await page.getByRole("radio", { name: "Iluminação", exact: true }).isChecked(), true);
  await page.getByRole("button", { name: /Concluir|Completar|Enviar|Complete/ }).click();
  await page.getByRole("heading", { name: "Resposta enviada", exact: true }).waitFor();
  assert.equal((await manager.responses(id)).length, 1);
  stage = "deactivation and default import";
  await go("/formularios");
  await page.getByRole("button", { name: "Desativar Consulta sobre as praças", exact: true }).click();
  await page.getByRole("button", { name: "Ativar Consulta sobre as praças", exact: true }).waitFor();
  await page.getByRole("button", { name: "Importar padrão", exact: true }).click();
  await page.getByText("Formulário já cadastrado", { exact: true }).waitFor();
  assert.equal((await manager.list()).length, 1);
  stage = "mobile editor";
  await page.setViewportSize({ width: 390, height: 844 });
  await go("/formularios/novo");
  await page.getByRole("heading", { name: "Criar pesquisa pública", exact: true }).waitFor();
  await page.getByRole("button", { name: "Adicionar pergunta", exact: true }).click();
  await page.locator("#question1").fill("Pergunta de teste no celular");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.screenshot({ path: "/tmp/survey-editor-mobile.png", animations: "disabled" });
  assert.deepEqual(errors, []);
  console.log("Visual survey editor browser checks passed: new route, validations, add/reorder/remove, preview, failure preservation, pending guard, confirmed save, inactive/active lifecycle, public submission, import feedback and mobile bounds.");
} catch (error) {
  console.error(`Survey editor browser check failed at: ${stage}`);
  await page.screenshot({ path: "/tmp/survey-editor-failure.png", animations: "disabled" });
  throw error;
} finally {
  releaseCreate?.();
  await browser.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pg.close();
}