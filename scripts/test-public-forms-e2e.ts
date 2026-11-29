import assert from "node:assert/strict";
import path from "node:path";
import express from "express";
import { chromium } from "playwright-core";
import { createPublicFormsRouter, installPublicFormsBodyGuard } from "../server/publicForms/http";
import { formsFixture } from "../server/publicForms/testFixture";

// Actual built app and actual public API logic, isolated PostgreSQL data.
// No real session, survey, response or authentication is modified.
const { pg, store } = await formsFixture();
const app = express();
installPublicFormsBodyGuard(app);
let failList = false;
let failSend = true;
let holdSend = false;
let attempts = 0;
let authCalls = 0;
let releaseSend: (() => void) | undefined;
let notifySend: (() => void) | undefined;
app.get("/api/auth/user", (_req, res) => {
  authCalls++;
  res.status(401).json({ message: "Unauthorized" });
});
app.get("/api/public/formularios", (_req, res, next) => {
  if (failList) return res.status(500).json({ message: "Falha isolada de teste." });
  next();
});
app.post("/api/public/formularios/:id/respostas", async (_req, res, next) => {
  attempts++;
  if (failSend) return res.status(500).json({ message: "Falha temporária de teste." });
  if (holdSend) await new Promise<void>((resolve) => { releaseSend = resolve; notifySend?.(); });
  next();
});
app.use(createPublicFormsRouter(store));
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
const page = await browser.newPage({ viewport: { width: 1366, height: 950 } });
const errors: string[] = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.addInitScript({ content: "window.VLibras = { Widget: function () {} };" });
await page.route(/vlibras\.gov\.br/, (route) => route.abort());
const visit = (suffix = "") => page.goto(`${base}/public/formularios${suffix}`, { waitUntil: "domcontentloaded" });
const question = () => page.getByRole("textbox", { name: /Sua contribuição/ });
const complete = () => page.getByRole("button", { name: /Concluir|Completar|Enviar|Complete/ });
const count = async () => (await pg.query<{ count: number }>("SELECT count(*)::integer AS count FROM survey_responses")).rows[0].count;
let stage = "public listing";
try {
  await visit();
  await page.getByRole("heading", { name: "Formulários", exact: true }).waitFor();
  await page.getByRole("link", { name: "Acessar formulário" }).first().waitFor();
  assert.equal(await page.getByRole("link", { name: "Acessar formulário" }).count(), 2);
  assert.equal(await page.getByText("Consulta encerrada", { exact: true }).count(), 0);
  assert.equal(authCalls, 0);
  await page.screenshot({ path: "/tmp/public-forms-desktop.png", animations: "disabled" });
  stage = "public desktop navigation";
  await page.getByRole("button", { name: "Menu Secundário", exact: true }).click();
  const navigation = page.getByRole("link", { name: "Formulários", exact: true });
  assert.equal(await navigation.getAttribute("href"), "/public/formularios");
  await navigation.click();
  stage = "correct form and required fields";
  await page.locator("article").filter({ has: page.getByRole("heading", { name: "Audiência Pública", exact: true }) })
    .getByRole("link", { name: "Acessar formulário" }).click();
  await page.getByRole("heading", { name: "Audiência Pública", exact: true }).waitFor();
  await question().waitFor();
  await complete().click();
  await page.locator(".sd-question__erbox").waitFor();
  assert.equal(attempts, 0, "Client required-field validation must block an empty submission");
  stage = "failed send preserves answers";
  await question().fill("Contribuição isolada de teste");
  await complete().click();
  await page.getByRole("alert").filter({ hasText: "Não foi possível enviar suas respostas." }).waitFor();
  assert.equal(await question().inputValue(), "Contribuição isolada de teste");
  assert.equal(await count(), 0);
  assert.equal(await page.getByRole("heading", { name: "Resposta enviada", exact: true }).count(), 0);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  assert.equal(await question().inputValue(), "Contribuição isolada de teste");
  stage = "pending and confirmed retry";
  failSend = false;
  holdSend = true;
  const sending = new Promise<void>((resolve) => { notifySend = resolve; });
  await page.getByRole("button", { name: "Tentar enviar novamente", exact: true }).click();
  await sending;
  await page.getByRole("status").filter({ hasText: "Enviando suas respostas." }).waitFor();
  assert.equal(await page.locator(".public-survey").evaluate((element) => getComputedStyle(element).pointerEvents), "none");
  assert.equal(await page.getByRole("heading", { name: "Resposta enviada", exact: true }).count(), 0);
  assert.equal(await count(), 0);
  holdSend = false; releaseSend?.();
  await page.getByRole("heading", { name: "Resposta enviada", exact: true }).waitFor();
  assert.equal(await count(), 1);
  const saved = (await pg.query<{ survey_id: number; respostas: unknown }>("SELECT survey_id, respostas FROM survey_responses")).rows[0];
  assert.equal(saved.survey_id, 2);
  assert.deepEqual(saved.respostas, { contribuicao: "Contribuição isolada de teste" });
  assert.equal(attempts, 2);
  stage = "mobile listing and navigation";
  await page.setViewportSize({ width: 390, height: 844 });
  await visit();
  await page.getByRole("link", { name: "Acessar formulário" }).first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.screenshot({ path: "/tmp/public-forms-mobile.png", animations: "disabled" });
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("link", { name: "Formulários", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  stage = "direct closed link and deactivation during response";
  await visit("/3");
  await page.getByRole("heading", { name: "Formulário indisponível", exact: true }).waitFor();
  assert.equal(await question().count(), 0);
  await visit("/1");
  await question().fill("Contribuição antes do fechamento");
  await pg.query("UPDATE surveys SET is_active = false WHERE id = 1");
  await complete().click();
  await page.getByRole("alert").filter({ hasText: "Este formulário não está disponível." }).waitFor();
  assert.equal(await count(), 1);
  assert.equal(await question().inputValue(), "Contribuição antes do fechamento");
  stage = "list retry and empty state";
  failList = true;
  await visit();
  await page.getByRole("alert").filter({ hasText: "Não foi possível carregar os formulários." }).waitFor();
  failList = false;
  await page.getByRole("button", { name: "Tentar novamente", exact: true }).click();
  await page.getByRole("heading", { name: "Audiência Pública", exact: true }).waitFor();
  await pg.query("UPDATE surveys SET is_active = false");
  await visit();
  await page.getByRole("heading", { name: "Nenhuma consulta disponível no momento", exact: true }).waitFor();
  assert.equal(authCalls, 0);
  stage = "admin route stays private";
  await page.goto(`${base}/formularios`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Entrar", exact: true }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/login");
  assert.ok(authCalls > 0);
  assert.deepEqual(errors, []);
  console.log("Public forms browser checks passed: anonymous list/detail, active-only access, desktop/mobile navigation, required validation, failed/pending/success states, answer preservation, correct survey association, closure during response, retry/empty state and private admin routes.");
} catch (error) {
  console.error(`Public forms browser check failed at: ${stage}`);
  await page.screenshot({ path: "/tmp/public-forms-failure.png", animations: "disabled" });
  throw error;
} finally {
  releaseSend?.();
  await browser.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pg.close();
}