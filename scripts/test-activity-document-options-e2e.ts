import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { db, selectRows, timestampAsUtcDate } from "../server/db";
import { activityDocumentSettings } from "../shared/schema";
import { getTableColumns } from "drizzle-orm";

// Real development options; authenticated browser responses are simulated, not an auth bypass.
const settings = await selectRows(db.select({
  ...getTableColumns(activityDocumentSettings),
  createdAt: timestampAsUtcDate(activityDocumentSettings.createdAt),
  updatedAt: timestampAsUtcDate(activityDocumentSettings.updatedAt),
}).from(activityDocumentSettings));
for (const module of ["activity", "document"]) {
  settings.push({ id: module === "activity" ? -1 : -2, module, settingType: "type",
    value: "Tipo personalizado de teste", sortOrder: 100, createdAt: new Date(), updatedAt: new Date() });
}
const browser = await chromium.launch({ headless: true, executablePath: "/repl/tools/bin/chromium", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors: string[] = [];
page.on("pageerror", error => errors.push(error.message));
await page.route("**/api/**", route => {
  const path = new URL(route.request().url()).pathname;
  const body = path === "/api/auth/user" ? { id: "fixture-admin", name: "Administrador", role: "admin", isActive: true }
    : path === "/api/activity-document-settings" ? settings : [];
  return route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
});
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
async function options(label: RegExp, expected: number, values: string[]) {
  await page.getByRole("combobox", { name: label }).click();
  assert.equal(await page.getByRole("option").count(), expected);
  for (const value of values) assert.equal(await page.getByRole("option", { name: value, exact: true }).count(), 1);
  await page.keyboard.press("Escape");
}
try {
  await page.goto(`${base}/activities/new`, { waitUntil: "domcontentloaded" });
  await options(/Tipo da Atividade/, 15, ["Pauta", "Projeto de Lei Complementar", "Tipo personalizado de teste"]);
  await options(/^Situação$/, 11, ["Arquivado", "Pronta para Pauta", "Vetado"]);
  await page.goto(`${base}/documents/new`, { waitUntil: "domcontentloaded" });
  await options(/Tipo do Documento/, 20, ["Portaria", "Lei Orgânica", "Regimento Interno", "Tipo personalizado de teste"]);
  await options(/Situação do Documento/, 4, ["Vigente", "Revogada", "Alterada", "Suspenso"]);
  await page.goto(`${base}/settings/activity-documents`, { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: "Tipos de Documento", exact: true }).click();
  await page.getByText("Regimento Interno", { exact: true }).waitFor();
  await page.screenshot({ path: "/tmp/activity-document-options.png" });
  assert.deepEqual(errors, []);
  console.log("PASS: original and custom types, activity/document situations and administrative settings (browser API fixtures).");
} finally { await browser.close(); }
