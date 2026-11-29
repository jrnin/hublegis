import assert from "node:assert/strict";
import path from "node:path";
import express from "express";
import { chromium } from "playwright-core";

// Real built UI with isolated API/session fixtures. Never changes the
// application's authentication, actual settings or legislative records.
const groups = [
  ["activity", "type", "Tipos de Atividade", "Indicação"],
  ["activity", "status", "Situações de Atividade", "Em análise"],
  ["activity", "exercise", "Exercícios de Atividade", "2026"],
  ["document", "type", "Tipos de Documento", "Ofício"],
  ["document", "status", "Situações de Documento", "Publicado"],
  ["document", "exercise", "Exercícios de Documento", "2025"],
];
let items = groups.map(([module, settingType, , value], index) => ({
  id: index + 1, module, settingType, value, sortOrder: 1,
  createdAt: "2026-10-04T12:00:00Z", updatedAt: "2026-10-04T12:00:00Z",
}));
let nextId = 7;
let failList = false;
const writes = [];
const endpoint = "/api/activity-document-settings";
const app = express();
app.use(express.json());
app.get("/api/auth/user", (_req, res) => res.json({ id: "fixture-admin", name: "Equipe de teste", role: "admin", isActive: true }));
app.get(endpoint, (_req, res) => failList
  ? res.status(500).json({ message: "Falha isolada de teste." })
  : res.json(items));
app.post(endpoint, (req, res) => {
  writes.push({ method: "POST", body: req.body });
  const created = { ...req.body, id: nextId++ };
  items.push(created);
  res.status(201).json(created);
});
app.put(`${endpoint}/:id`, (req, res) => {
  writes.push({ method: "PUT", body: req.body });
  const item = items.find((row) => row.id === Number(req.params.id));
  if (!item) return res.sendStatus(404);
  Object.assign(item, req.body);
  res.json(item);
});
app.delete(`${endpoint}/:id`, (req, res) => {
  writes.push({ method: "DELETE", id: Number(req.params.id) });
  items = items.filter((row) => row.id !== Number(req.params.id));
  res.json({ success: true });
});
app.use("/api", (_req, res) => res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? "/repl/tools/bin/chromium",
  headless: true, args: ["--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.addInitScript({ content: "window.VLibras = { Widget: function () {} };" });
await page.route(/vlibras\.gov\.br/, (route) => route.abort());
const tab = (title) => page.getByRole("tab", { name: title, exact: true });
const panel = () => page.getByRole("tabpanel");
const visit = () => page.goto(`${base}/settings/activity-documents`, { waitUntil: "networkidle" });
let stage = "default tab";
try {
  await visit();
  assert.equal(await page.getByRole("tab").count(), 6);
  assert.equal(await tab(groups[0][2]).getAttribute("aria-selected"), "true");
  assert.equal(await panel().count(), 1);
  await panel().getByText(groups[0][3], { exact: true }).waitFor();
  await page.screenshot({ path: "/tmp/settings-tabs-desktop.png", animations: "disabled" });
  stage = "CRUD in every module/type tab";
  for (const [index, [module, settingType, title, initialValue]] of groups.entries()) {
    await tab(title).click();
    await panel().getByText(initialValue, { exact: true }).waitFor();
    assert.equal(await panel().count(), 1);
    await panel().getByRole("button", { name: "Novo Item", exact: true }).click();
    const input = panel().getByRole("textbox");
    await input.fill(`Item de teste ${index}`);
    await panel().getByRole("button", { name: "Adicionar", exact: true }).click();
    await panel().getByText(`Item de teste ${index}`, { exact: true }).waitFor();
    assert.deepEqual(writes.at(-1), {
      method: "POST", body: { module, settingType, value: `Item de teste ${index}`, sortOrder: 2 },
    });
    await panel().getByRole("button", { name: `Editar Item de teste ${index}`, exact: true }).click();
    await panel().getByRole("textbox").fill(`Item alterado ${index}`);
    await panel().getByRole("button", { name: "Salvar alteração", exact: true }).click();
    await panel().getByText(`Item alterado ${index}`, { exact: true }).waitFor();
    assert.deepEqual(writes.at(-1), {
      method: "PUT", body: { module, settingType, value: `Item alterado ${index}`, sortOrder: 2 },
    });
    if (index === 0) {
      const count = writes.length;
      page.once("dialog", (dialog) => dialog.dismiss());
      await panel().getByRole("button", { name: `Excluir Item alterado ${index}`, exact: true }).click();
      assert.equal(writes.length, count);
      assert.equal(await panel().getByText(`Item alterado ${index}`, { exact: true }).count(), 1);
    }
    page.once("dialog", (dialog) => dialog.accept());
    await panel().getByRole("button", { name: `Excluir Item alterado ${index}`, exact: true }).click();
    await panel().getByText(`Item alterado ${index}`, { exact: true }).waitFor({ state: "hidden" });
    assert.equal(items.filter((item) => item.module === module && item.settingType === settingType).length, 1);
  }
  stage = "keyboard navigation";
  await tab(groups[0][2]).click();
  await tab(groups[0][2]).focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction((element) => element.getAttribute("aria-selected") === "true",
    await tab(groups[1][2]).elementHandle());
  assert.equal(await tab(groups[1][2]).getAttribute("aria-selected"), "true");
  await panel().getByText(groups[1][3], { exact: true }).waitFor();
  stage = "mobile scroll and form cancellation";
  await page.setViewportSize({ width: 390, height: 844 });
  await tab(groups[5][2]).click();
  await panel().getByText(groups[5][3], { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  const scroll = page.getByRole("tablist").locator("..");
  assert.equal(await scroll.evaluate((element) => element.scrollWidth > element.clientWidth), true);
  await page.screenshot({ path: "/tmp/settings-tabs-mobile.png", animations: "disabled" });
  await panel().getByRole("button", { name: "Novo Item", exact: true }).click();
  await panel().getByRole("textbox").fill("Rascunho");
  await panel().getByRole("button", { name: "Cancelar", exact: true }).click();
  await panel().getByRole("button", { name: "Novo Item", exact: true }).click();
  assert.equal(await panel().getByRole("textbox").inputValue(), "");
  await panel().getByRole("button", { name: "Cancelar", exact: true }).click();
  stage = "empty and error states";
  items = items.filter((item) => !(item.module === "activity" && item.settingType === "exercise"));
  await visit();
  await tab(groups[2][2]).click();
  await panel().getByText("Nenhum valor cadastrado", { exact: true }).waitFor();
  failList = true;
  await visit();
  await page.getByRole("alert").filter({ hasText: "Não foi possível carregar as configurações." }).waitFor();
  failList = false;
  await page.getByRole("button", { name: "Tentar novamente", exact: true }).click();
  await tab(groups[0][2]).waitFor();
  assert.equal(await tab(groups[0][2]).getAttribute("aria-selected"), "true");
  assert.deepEqual(errors, []);
  console.log("Settings tabs passed: six isolated groups, default/single panel, CRUD payloads, cancel confirmation, keyboard navigation, mobile overflow/scroll, draft reset, empty state and error retry.");
} catch (error) {
  console.error(`Settings tabs check failed at: ${stage}`);
  await page.screenshot({ path: "/tmp/settings-tabs-failure.png", animations: "disabled" });
  throw error;
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}