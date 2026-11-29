import assert from "node:assert/strict";
import path from "node:path";
import { readFile } from "node:fs/promises";
import express from "express";
import sharp from "sharp";
import { PGlite } from "@electric-sql/pglite";
import { chromium } from "playwright-core";
import { createSitePopupRouter } from "../server/sitePopups/http";
import { POPUP_WRITE_LOCK, SitePopupStore } from "../server/sitePopups/store";

// Actual built UI and actual popup APIs, but isolated database and session
// fixtures. No application authentication or citizen records are modified.
const pg = new PGlite();
await pg.exec(await readFile("migrations/0004_site_popups.sql", "utf8"));
const store = new SitePopupStore({
  async query(text, params = []) { return (await pg.query(text, params)).rows; },
  async lockedWrite(text, params) {
    return pg.transaction(async (tx) => {
      await tx.query(POPUP_WRITE_LOCK);
      return (await tx.query(text, params)).rows;
    });
  },
});
const app = express();
app.use(express.json());
app.get("/api/auth/user", (_req, res) => res.json({ id: "fixture-staff", name: "Equipe de teste", role: "admin", isActive: true }));
let releaseSave: (() => void) | undefined;
let notifySave: (() => void) | undefined;
let holdSave = false;
let brokenImages = false;
let failedList = false;
app.get("/api/admin/site-popups", (_req, res, next) => {
  if (failedList) return res.status(500).json({ message: "Falha isolada de teste." });
  next();
});
app.get("/api/public/site-popups/:id/image", (_req, res, next) => {
  if (brokenImages) return res.status(404).send();
  next();
});
app.use("/api/admin/site-popups", async (req, _res, next) => {
  if (holdSave && req.method === "PUT") {
    await new Promise<void>((resolve) => { releaseSave = resolve; notifySave?.(); });
  }
  next();
});
app.use(createSitePopupRouter(store, (_req, _res, next) => next()));
app.get("/api/public/news", (_req, res) => res.json({ articles: [], pagination: { page: 1, totalPages: 0 } }));
app.get("/api/public/documents", (_req, res) => res.json({ documents: [], total: 0 }));
app.get("/api/public/legislative-activities", (_req, res) => res.json({ activities: [], total: 0 }));
app.get("/api/public/latest-activities-by-type", (_req, res) => res.json({ indicacoes: [], projetos: [], requerimentos: [], mocoes: [] }));
app.get("/api/weather/current", (_req, res) => res.json({ icon: "01d", temperature: 25, weatherDescription: "Dados de teste", timestamp: new Date().toISOString() }));
app.get("/api/public/youtube/videos", (_req, res) => res.json([]));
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
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
const errors: string[] = [];
page.on("pageerror", (error) => errors.push(error.message));
// The static HTML initializes this external plugin synchronously.
await page.addInitScript({ content: "window.VLibras = { Widget: function () {} };" });
await page.route(/youtube\.com|vlibras\.gov\.br/, (route) => route.abort());
const png = await sharp(Buffer.from(`<svg width="900" height="550" xmlns="http://www.w3.org/2000/svg">
  <rect width="900" height="550" fill="#16563b"/><rect x="35" y="35" width="830" height="480" rx="12" fill="#f3f7f4"/>
  <text x="450" y="220" text-anchor="middle" font-size="44" fill="#16563b" font-family="sans-serif">COMUNICADO DE TESTE</text>
  <text x="450" y="300" text-anchor="middle" font-size="25" fill="#244938" font-family="sans-serif">Imagem isolada para verificar o pop-up</text>
</svg>`)).png().toBuffer();
const upload = { name: "comunicado.png", mimeType: "image/png", buffer: png };
const card = (title: string) => page.locator("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
const publicDialog = () => page.getByRole("dialog", { name: "Comunicado atualizado", exact: true });
let stage = "open images";
try {
  await page.goto(`${base}/images`, { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: "Galeria de Eventos" }).waitFor();
  await page.getByRole("tab", { name: "Pop-up do Site" }).click();
  await page.getByText("Nenhum pop-up cadastrado", { exact: true }).waitFor();
  stage = "create active popup";
  await page.getByRole("button", { name: "Novo Pop-up", exact: true }).click();
  await page.getByLabel("Título", { exact: false }).fill("Comunicado de teste");
  await page.locator("#popup-image").setInputFiles(upload);
  await page.locator("#popup-link").fill("https://example.com/informacoes");
  await page.getByRole("button", { name: /Ativar imediatamente/ }).click();
  await page.getByRole("button", { name: "Salvar Pop-up", exact: true }).click();
  await card("Comunicado de teste").waitFor();
  await card("Comunicado de teste").getByText("Ativo", { exact: true }).waitFor();
  stage = "create and switch active popup";
  await page.getByRole("button", { name: "Novo Pop-up", exact: true }).click();
  assert.equal(await page.locator("#popup-title").inputValue(), "");
  await page.locator("#popup-title").fill("Outro comunicado");
  await page.locator("#popup-image").setInputFiles(upload);
  await page.getByRole("button", { name: "Salvar Pop-up", exact: true }).click();
  await card("Outro comunicado").getByText("Inativo", { exact: true }).waitFor();
  await card("Outro comunicado").getByRole("button", { name: "Ativar", exact: true }).click();
  await card("Outro comunicado").getByText("Ativo", { exact: true }).waitFor();
  await card("Comunicado de teste").getByText("Inativo", { exact: true }).waitFor();
  assert.equal((await store.list()).filter((row) => row.isActive).length, 1);
  stage = "edit and block dismissal while saving";
  await card("Outro comunicado").getByRole("button", { name: "Editar pop-up" }).click();
  await page.locator("#popup-title").fill("Comunicado atualizado");
  await page.locator("#popup-link").fill("https://example.com/novo");
  holdSave = true;
  const saveStarted = new Promise<void>((resolve) => { notifySave = resolve; });
  await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await saveStarted;
  await page.getByRole("button", { name: "Salvando…" }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await page.getByRole("dialog", { name: "Editar Pop-up" }).isVisible(), true);
  holdSave = false; releaseSave?.();
  await card("Comunicado atualizado").waitFor();
  await page.getByRole("dialog", { name: "Editar Pop-up" }).waitFor({ state: "hidden" });
  await page.screenshot({ path: "/tmp/site-popup-admin-desktop.png", animations: "disabled" });
  stage = "delete confirmation and mobile admin";
  await card("Comunicado de teste").getByRole("button", { name: "Excluir pop-up" }).click();
  await page.getByRole("dialog", { name: "Excluir este pop-up?" }).getByRole("button", { name: "Cancelar" }).click();
  assert.equal((await store.list()).length, 2);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/tmp/site-popup-admin-mobile.png", animations: "disabled" });
  stage = "public homepage popup and link";
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  await publicDialog().waitFor();
  const link = publicDialog().getByRole("link");
  assert.equal(await link.getAttribute("href"), "https://example.com/novo");
  assert.equal(await link.getAttribute("rel"), "noopener noreferrer");
  assert.equal(await link.getAttribute("target"), "_blank");
  const bounds = await publicDialog().boundingBox();
  assert.ok(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= 391 && bounds.y + bounds.height <= 845);
  assert.equal(await publicDialog().locator("img").evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth === 900), true);
  await page.screenshot({ path: "/tmp/site-popup-home-mobile.png", animations: "disabled" });
  await page.keyboard.press("Tab");
  assert.equal(await publicDialog().evaluate((element) => element.contains(document.activeElement)), true);
  await page.keyboard.press("Escape");
  await publicDialog().waitFor({ state: "hidden" });
  assert.notEqual(await page.evaluate(() => document.body.style.overflow), "hidden");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  assert.equal(await publicDialog().count(), 0);
  stage = "fresh visit and no popup outside homepage";
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  await publicDialog().waitFor();
  await page.screenshot({ path: "/tmp/site-popup-home-desktop.png", animations: "disabled" });
  await publicDialog().locator("..").click({ position: { x: 2, y: 2 } });
  await publicDialog().waitFor({ state: "hidden" });
  await page.goto(`${base}/contato`, { waitUntil: "networkidle" });
  assert.equal(await publicDialog().count(), 0);
  stage = "failed image does not block homepage";
  brokenImages = true;
  const failedImage = page.waitForResponse((response) => response.url().includes("/site-popups/") && response.url().includes("/image"));
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  assert.equal((await failedImage).status(), 404);
  assert.equal(await publicDialog().count(), 0);
  assert.notEqual(await page.evaluate(() => document.body.style.overflow), "hidden");
  brokenImages = false;
  stage = "clear optional link, deactivate and delete";
  await page.goto(`${base}/images`, { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: "Pop-up do Site" }).click();
  await card("Comunicado atualizado").getByRole("button", { name: "Editar pop-up" }).click();
  await page.locator("#popup-link").fill("");
  await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await page.getByRole("dialog", { name: "Editar Pop-up" }).waitFor({ state: "hidden" });
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  await publicDialog().waitFor();
  assert.equal(await publicDialog().getByRole("link").count(), 0);
  await publicDialog().getByRole("button", { name: "Fechar pop-up" }).click();
  await page.goto(`${base}/images`, { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: "Pop-up do Site" }).click();
  await card("Comunicado atualizado").getByRole("button", { name: "Desativar", exact: true }).click();
  await card("Comunicado atualizado").getByText("Inativo", { exact: true }).waitFor();
  assert.equal(await store.active(), null);
  await card("Comunicado atualizado").getByRole("button", { name: "Excluir pop-up" }).click();
  await page.getByRole("dialog", { name: "Excluir este pop-up?" }).getByRole("button", { name: "Excluir", exact: true }).click();
  await card("Comunicado atualizado").waitFor({ state: "hidden" });
  assert.equal((await store.list()).length, 1);
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  assert.equal(await publicDialog().count(), 0);
  stage = "list error and retry";
  failedList = true;
  await page.goto(`${base}/images`, { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: "Pop-up do Site" }).click();
  await page.getByRole("alert").filter({ hasText: "Não foi possível carregar os pop-ups." }).waitFor();
  failedList = false;
  await page.getByRole("button", { name: "Tentar novamente", exact: true }).click();
  await card("Comunicado de teste").waitFor();
  assert.deepEqual(errors, []);
  console.log("Popup browser checks passed: tabs, create/edit/clear link, activation exclusivity, draft reset, pending protection, delete/cancel, list retry, public link, failed image fallback, dismissal/focus, homepage scope and mobile/desktop bounds.");
} catch (error) {
  console.error(`Popup browser check failed at: ${stage}`);
  await page.screenshot({ path: "/tmp/site-popup-failure.png", animations: "disabled" });
  throw error;
} finally {
  releaseSave?.();
  await browser.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pg.close();
}