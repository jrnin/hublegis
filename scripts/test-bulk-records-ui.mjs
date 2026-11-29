import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";

// Browser-only fixtures: every API request is intercepted. No real session,
// database record, upload, or user account is created or changed.
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const browser = await chromium.launch({ executablePath: "/repl/tools/bin/chromium", headless: true, args: ["--no-sandbox"] });
let role = "admin", sends = [], fail = true, release;
const errors = [];
const context = await browser.newContext({ viewport: { width: 1366, height: 950 } });
await context.addInitScript({ content: "window.VLibras = { Widget: function () {} };" });
await context.route("**/api/**", async (route) => {
  const request = route.request(), url = new URL(request.url()), method = request.method();
  let body = [];
  if (url.pathname === "/api/auth/user") body = { id: "fixture", role, name: "Servidor Teste", isActive: true };
  if (url.pathname === "/api/activity-document-settings") body = [
    ...["document", "activity"].flatMap((module) => [
      { module, settingType: "type", value: module === "document" ? "Ofício" : "Requerimento" },
      { module, settingType: "status", value: module === "document" ? "Vigente" : "Em análise" },
      { module, settingType: "exercise", value: "2026" },
    ]).map((item, index) => ({ ...item, id: index + 1, sortOrder: index })),
  ];
  if (url.pathname === "/api/users") body = [
    { id: "author-1", name: "Autor Teste", role: "councilor" },
    { id: "executive-1", name: "Executivo Teste", role: "executive" },
  ];
  if (url.pathname.includes("/api/bulk-records/") && method === "POST") {
    if (url.pathname.endsWith("/analyze")) body = { suggestions: { type: url.pathname.includes("/document/") ? "Ofício" : "Requerimento", date: "2026-10-07", exercicio: "2026", number: 42 }, method: "ocr", warnings: ["Revise as sugestões."], excerpt: "Texto sintético" };
    else {
      const raw = request.postDataBuffer().toString();
      const records = JSON.parse(raw.match(/name="records"\r\n\r\n([\s\S]*?)\r\n--/)[1]);
      const batchId = raw.match(/name="batchId"\r\n\r\n([\s\S]*?)\r\n--/)[1];
      const files = Array.from(raw.matchAll(/name="files"; filename="([^"]+)"/g)).map((match) => match[1]);
      assert.equal(records.length, files.length);
      sends.push({ batchId, records, files });
      if (fail) { fail = false; await route.fulfill({ status: 503, json: { message: "Envio não confirmado. Tente novamente." } }); return; }
      if (release === "hold") await new Promise((resolve) => { release = resolve; });
      body = { created: records.map((record, index) => ({ id: index + 1, number: record.number || 50 + index, fileName: files[index] })), reused: false };
    }
  }
  await route.fulfill({ json: body });
});
const page = await context.newPage();
page.on("pageerror", (error) => errors.push(error.message));
const files = [
  { name: "primeiro.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\nsintetico") },
  { name: "segundo.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\nsintetico") },
];
async function select(label, value, index = 0) {
  await page.getByRole("combobox", { name: label, exact: true }).nth(index).click();
  await page.getByRole("option", { name: value, exact: true }).click();
}
async function waitUntil(check) {
  for (let index = 0; index < 80; index++) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 100)); }
  throw new Error("Condition not reached");
}
try {
  await page.goto(`${base}/documents/bulk`);
  await page.getByLabel("Selecionar arquivos legislativos").setInputFiles(files);
  await page.getByRole("button", { name: "Remover segundo.pdf", exact: true }).click();
  await page.getByLabel("Selecionar arquivos legislativos").setInputFiles([files[1]]);
  await page.getByRole("button", { name: /Revisar e salvar/ }).click();
  assert.equal(sends.length, 0);
  await page.locator('input[aria-label="Data"]').nth(0).fill("2026-09-01");
  await page.getByRole("button", { name: /Analisar arquivos/ }).click();
  await waitUntil(async () => await page.locator('input[aria-label="Data"]').nth(1).inputValue() === "2026-10-07");
  assert.equal(await page.locator('input[aria-label="Data"]').nth(0).inputValue(), "2026-09-01");
  await select("Situação comum", "Vigente");
  await page.getByRole("checkbox", { name: "Situação", exact: true }).check();
  await page.getByRole("button", { name: "Aplicar campos selecionados", exact: true }).click();
  await page.getByLabel("Número", { exact: true }).nth(1).fill("");
  for (let index = 0; index < 2; index++) {
    await page.getByRole("textbox", { name: "Descrição", exact: true }).nth(index).fill(`Descrição específica ${index + 1}`);
    await select("Autoria", "Legislativo", index);
  }
  await mkdir("screenshots/bulk-records", { recursive: true });
  await page.screenshot({ path: "screenshots/bulk-records/documents-desktop.jpg" });
  await page.getByRole("button", { name: /Revisar e salvar/ }).click();
  await page.getByRole("button", { name: "Confirmar cadastro", exact: true }).click();
  await page.getByText("Envio não confirmado", { exact: true }).waitFor();
  assert.equal(await page.locator('input[aria-label="Data"]').nth(0).isDisabled(), true);
  release = "hold";
  await page.getByRole("button", { name: "Reenviar o mesmo lote", exact: true }).click();
  await waitUntil(async () => typeof release === "function");
  assert.equal(await page.locator('input[aria-label="Data"]').nth(0).isDisabled(), true);
  assert.equal(sends[0].batchId, sends[1].batchId);
  assert.deepEqual(sends[0].records, sends[1].records);
  release();
  await page.getByText("Lote cadastrado", { exact: true }).waitFor();
  assert.equal(sends[1].records[0].description, "Descrição específica 1");
  assert.equal(sends[1].records[1].description, "Descrição específica 2");
  await page.goto(`${base}/activities/bulk`);
  await page.getByLabel("Selecionar arquivos legislativos").setInputFiles(files);
  await page.getByRole("button", { name: /Analisar arquivos/ }).click();
  await waitUntil(async () => await page.locator('input[aria-label="Data"]').nth(1).inputValue() === "2026-10-07");
  for (let index = 0; index < 2; index++) {
    await page.getByRole("textbox", { name: "Descrição", exact: true }).nth(index).fill(`Atividade ${index + 1}`);
    await select("Situação", "Em análise", index);
    await select("Regime de tramitação", "Ordinária", index);
  }
  await page.getByRole("button", { name: /Revisar e salvar/ }).click();
  assert.equal(sends.length, 2, "author validation must prevent requests");
  const authors = await page.getByRole("checkbox", { name: "Autor Teste", exact: true }).all();
  assert.equal(authors.length, 2, "both files must expose their author control");
  for (const checkbox of authors) await checkbox.check();
  await authors[1].uncheck();
  await page.getByRole("checkbox", { name: "Executivo Teste", exact: true }).nth(1).check();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, "mobile layout overflow");
  await page.screenshot({ path: "screenshots/bulk-records/activities-mobile.jpg" });
  await page.getByRole("button", { name: /Revisar e salvar/ }).click();
  await page.getByRole("button", { name: "Confirmar cadastro", exact: true }).click();
  await page.getByText("Lote cadastrado", { exact: true }).waitFor();
  assert.equal(sends[2].records.length, 2);
  assert.deepEqual(sends[2].records[0].authorIds, ["author-1"]);
  assert.deepEqual(sends[2].records[1].authorIds, ["executive-1"]);
  role = "councilor";
  await page.goto(`${base}/documents/bulk`);
  await page.getByText("Acesso restrito", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log("UI isolada: dois módulos, obrigatórios, sugestões sem sobrescrever, metadados individuais, salvamento conjunto, retry idempotente, bloqueio e celular passaram.");
} finally { await browser.close(); }
