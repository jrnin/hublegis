import assert from "node:assert/strict";
import path from "node:path";
import { mkdir } from "node:fs/promises";
import express from "express";
import { chromium } from "playwright-core";
import { accessModules } from "../shared/moduleAccess";

// Isolated UI fixture: never bypasses authentication on the running application.
const app = express();
app.get("/api/auth/user", (_req, res) => res.json({
  id: "sidebar-fixture", name: "Administrador de teste", role: "admin", isActive: true,
}));
app.get("/api/module-access/mine", (_req, res) => res.json({
  role: "admin", modules: accessModules.map(module => module.id),
}));
app.get("/api/dashboard/stats", (_req, res) => res.json({
  legislatureCount: 0, activeEventCount: 0, pendingActivityCount: 0, documentCount: 0,
}));
app.use("/api", (_req, res) => res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise<void>(resolve => server.once("listening", resolve));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? "/repl/tools/bin/chromium",
  headless: true, args: ["--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(12000);
const errors: string[] = [];
page.on("pageerror", error => errors.push(error.message));
try {
  await mkdir("generated-artifacts", { recursive: true });
  await page.goto(`${base}/gestao-sessoes/atas-relatorios`);
  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  await nav.getByRole("link", { name: "Atas e Relatórios", exact: true }).waitFor();
  assert.equal(await nav.getByRole("link", { name: "Atas e Relatórios", exact: true }).getAttribute("aria-current"), "page");
  for (const name of ["Processo legislativo", "Atendimento ao cidadão", "Conteúdo do portal", "Gestão institucional", "Administração"]) {
    const group = nav.getByRole("button", { name, exact: true });
    assert.ok(await group.count(), `Missing group ${name}`);
  }
  const group = nav.getByRole("button", { name: "Processo legislativo", exact: true });
  await group.click();
  assert.equal(await group.getAttribute("aria-expanded"), "false");
  assert.equal(await nav.getByRole("link", { name: "Atas e Relatórios", exact: true }).isVisible(), false);
  await group.click();
  await nav.getByRole("button", { name: "Administração", exact: true }).click();
  await nav.getByRole("link", { name: "Configurações", exact: true }).click();
  await page.waitForURL("**/settings");
  assert.equal(await nav.getByRole("link", { name: "Configurações", exact: true }).getAttribute("aria-current"), "page");
  await page.screenshot({ path: "generated-artifacts/sidebar-desktop.jpg" });
  await page.setViewportSize({ width: 390, height: 844 });
  const trigger = page.getByRole("button", { name: "Abrir menu de navegação" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Menu principal", exact: true });
  await dialog.waitFor();
  const mobileNav = dialog.getByRole("navigation");
  await mobileNav.getByRole("button", { name: "Processo legislativo", exact: true }).click();
  await page.screenshot({ path: "generated-artifacts/sidebar-mobile.jpg" });
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Abrir menu de navegação");
  await trigger.click();
  await dialog.waitFor();
  await mobileNav.getByRole("button", { name: "Processo legislativo", exact: true }).click();
  await mobileNav.getByRole("link", { name: "Gestão de Sessões", exact: true }).click();
  await page.waitForURL("**/gestao-sessoes");
  await dialog.waitFor({ state: "hidden" });
  await trigger.click();
  await dialog.waitFor();
  assert.equal(await mobileNav.getByRole("button", { name: "Processo legislativo", exact: true }).getAttribute("aria-expanded"), "true");
  assert.equal(await mobileNav.getByRole("button", { name: /Recolher submódulos/ }).getAttribute("aria-expanded"), "true");
  // Modal must release its overlay/focus lock when moving to desktop.
  await page.setViewportSize({ width: 1024, height: 768 });
  await dialog.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await trigger.click();
  await dialog.waitFor();
  await page.mouse.click(380, 400);
  await dialog.waitFor({ state: "hidden" });

  const restricted = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  restricted.on("pageerror", error => errors.push(error.message));
  await restricted.route("**/api/module-access/mine", route => route.fulfill({
    json: { role: "restricted", modules: ["dashboard"] },
  }));
  await restricted.goto(`${base}/dashboard`);
  const restrictedNav = restricted.getByRole("navigation", { name: "Navegação principal" });
  await restrictedNav.getByRole("link", { name: "Dashboard", exact: true }).waitFor();
  await restricted.waitForFunction(() =>
    document.querySelectorAll('nav[aria-label="Navegação principal"] a').length === 1,
    undefined, { timeout: 5000 }).catch(async error => {
      console.error("Restricted fixture errors:", errors);
      console.error("Restricted fixture DOM:", (await restricted.locator("body").innerText()).slice(0, 2500));
      throw error;
    });
  assert.equal(await restrictedNav.getByRole("link").count(), 1, JSON.stringify(errors));
  assert.equal(await restrictedNav.getByRole("button").count(), 0);
  await restricted.close();
  assert.deepEqual(errors, []);
  console.log("PASS: groups, active links, route navigation, mobile Escape/backdrop/focus, desktop resize, restricted permissions, no overflow.");
} finally {
  await browser.close();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
