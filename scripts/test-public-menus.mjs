import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import express from "express";
import ts from "typescript";
import { chromium } from "playwright-core";

// Real built public UI, with unrelated read-only API fixtures. No application
// database, authentication state, or connected service is changed by this test.
const source = ts.createSourceFile("PublicLayout.tsx",
  await readFile("client/src/public/PublicLayout.tsx", "utf8"),
  ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const property = (object, name) => object.properties.find((item) =>
  ts.isPropertyAssignment(item) && item.name.getText(source).replace(/['"]/g, "") === name)?.initializer;
const text = (object, name) => property(object, name)?.text;
let navigation;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === "mainMenuLinks" &&
      node.initializer && ts.isArrayLiteralExpression(node.initializer)) {
    navigation = node.initializer.elements.map((menu) => ({
      name: text(menu, "name"), href: text(menu, "href"),
      groups: property(menu, "megaMenu")?.elements.map((group) => ({
        name: text(group, "category"),
        items: property(group, "items").elements.map((item) => ({
          name: text(item, "name"), href: text(item, "href"),
          external: property(item, "external")?.kind === ts.SyntaxKind.TrueKeyword,
        })),
      })),
      submenu: property(menu, "submenu")?.elements.map((item) => ({
        name: text(item, "name"), href: text(item, "href"),
        external: property(item, "external")?.kind === ts.SyntaxKind.TrueKeyword,
      })),
    }));
  }
  ts.forEachChild(node, visit);
}
visit(source);
assert.ok(navigation, "Public navigation data must be available for regression checks.");
assert.equal(createHash("sha256").update(JSON.stringify(navigation)).digest("hex"),
  "53c6801092040b87d48e044f296a5c10d882cfec042092f3452fd84238a5ea4d",
  "Menu names, categories, item lists, destinations or external flags changed unexpectedly.");

const app = express();
app.get("/api/weather/current", (_req, res) => res.json(null));
app.use("/api", (_req, res) => res.status(401).json({ message: "Isolated navigation test" }));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const address = server.address();
assert.ok(address && typeof address !== "string");
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? "/repl/tools/bin/chromium",
  headless: true, args: ["--no-sandbox"],
});
let stage = "loading";
const runtimeErrors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on("pageerror", (error) => runtimeErrors.push(error.message));
const base = `http://127.0.0.1:${address.port}`;
const overlay = () => page.getByTestId("public-submenu-overlay");
const trigger = (name) => page.locator("header").getByRole("button", { name, exact: true });
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function panelFor(menu) {
  return page.locator("[data-radix-popper-content-wrapper]").filter({
    has: page.getByText(menu.name, { exact: true }),
  });
}
async function verifyOverlay() {
  await overlay().waitFor({ state: "visible" });
  assert.equal(await overlay().count(), 1, "Use a single visible public backdrop.");
  const style = await overlay().evaluate((element) => {
    const value = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return { color: value.backgroundColor, position: value.position, width: rect.width, height: rect.height };
  });
  assert.equal(style.position, "fixed");
  const alpha = Number(style.color.match(/rgba\([^)]*,\s*([\d.]+)\)/)?.[1] ?? 1);
  assert.ok(alpha > 0 && alpha <= 0.35, `Expected a soft translucent overlay, got ${style.color}`);
  assert.ok(style.width >= page.viewportSize().width - 1);
  assert.ok(style.height >= page.viewportSize().height - 1);
}
async function selectCategory(panel, group) {
  const name = new RegExp(`^${escapeRegex(group.name)}(?:\\s|$)`);
  let control = panel.getByRole("tab", { name });
  if (await control.count() === 0) control = panel.getByRole("button", { name });
  if (await control.count() === 0) control = panel.getByRole("menuitem", { name });
  await control.click();
  await panel.locator("a").filter({ hasText: group.items[0].name }).first().waitFor({ state: "visible" });
  assert.match(await control.innerText(), new RegExp(`\\b${group.items.length}\\b`),
    "Category counts must reflect actual destinations, not the reference image's sample counts.");
  const links = await panel.locator("a[href]").evaluateAll((elements) => elements
    .filter((element) => element.getBoundingClientRect().width > 0)
    .map((element) => ({
      name: element.textContent.trim(), href: element.getAttribute("href"),
      target: element.getAttribute("target"), rel: element.getAttribute("rel"),
    })));
  assert.equal(links.length, group.items.length, "Only the selected category's items should be visible.");
  for (const item of group.items) {
    const actual = links.find((link) => link.href === item.href);
    assert.ok(actual, `Missing destination: ${item.name}`);
    assert.equal(actual.name, item.name);
    if (item.external) {
      assert.equal(actual.target, "_blank");
      assert.ok(actual.rel?.includes("noopener") && actual.rel?.includes("noreferrer"));
    }
  }
  assert.equal(await panel.getByRole("tabpanel").evaluate((element) =>
    document.getElementById(element.getAttribute("aria-labelledby"))?.getAttribute("aria-selected")), "true",
    "Each panel must be associated with its selected category using valid, unique ARIA IDs.");
  await verifyOverlay();
}
async function assertFits(locator) {
  await locator.evaluate(async (element) => {
    await Promise.all(element.getAnimations({ subtree: true }).map((animation) =>
      animation.finished.catch(() => {})));
  });
  const rect = await locator.boundingBox();
  assert.ok(rect);
  assert.ok(rect.x >= -1 && rect.y >= -1, "Menu must stay within the viewport.");
  assert.ok(rect.x + rect.width <= page.viewportSize().width + 1, "Menu overflowed horizontally.");
  assert.ok(rect.y + rect.height <= page.viewportSize().height + 1, "Menu overflowed vertically.");
}

try {
  await page.goto(`${base}/ouvidoria`, { waitUntil: "networkidle" });
  const megaMenus = navigation.filter((menu) => menu.groups);
  for (const menu of megaMenus) {
    stage = `desktop ${menu.name}`;
    await trigger(menu.name).click();
    const panel = panelFor(menu);
    await panel.waitFor({ state: "visible" });
    for (const group of menu.groups) await selectCategory(panel, group);
    await selectCategory(panel, menu.groups[0]);
    await panel.getByRole("tab", { selected: true }).focus();
    await page.keyboard.press("End");
    await panel.getByRole("tab", { selected: true,
      name: new RegExp(`^${escapeRegex(menu.groups.at(-1).name)}`) }).waitFor({ state: "visible" });
    await page.keyboard.press("Home");
    await panel.getByRole("tab", { selected: true,
      name: new RegExp(`^${escapeRegex(menu.groups[0].name)}`) }).waitFor({ state: "visible" });
    await assertFits(panel);
    await page.screenshot({ path: menu.name === "Transparência"
      ? "/tmp/public-menu-transparencia.png" : "/tmp/public-menu-atividades.png" });
    await page.keyboard.press("Escape");
    await overlay().waitFor({ state: "hidden" });
    await page.waitForFunction((name) => [...document.querySelectorAll("header button")]
      .some((element) => element.textContent.trim() === name && element === document.activeElement), menu.name);
    assert.equal(await trigger(menu.name).evaluate((element) => element === document.activeElement), true,
      "Escape must return focus to the trigger.");
  }

  stage = "ordinary submenu and switching";
  await trigger("Vereadores").click();
  await verifyOverlay();
  await page.locator("[role=menu]").getByRole("menuitem", { name: "Comissões", exact: true }).waitFor({ state: "visible" });
  await trigger("Atividades Legislativas").click();
  await panelFor(megaMenus[0]).waitFor({ state: "visible" });
  await verifyOverlay();
  assert.equal(await trigger("Vereadores").getAttribute("aria-expanded"), "false");
  await trigger("Transparência").click();
  await panelFor(megaMenus[1]).waitFor({ state: "visible" });
  assert.equal(await trigger("Atividades Legislativas").getAttribute("aria-expanded"), "false");
  await page.mouse.click(10, 950);
  await overlay().waitFor({ state: "hidden" });

  stage = "desktop quick menu shares the soft overlay";
  await trigger("Vereadores").click();
  await page.locator("header").getByRole("button", { name: "Menu Secundário", exact: true }).click();
  await page.getByRole("dialog", { name: "Menu Rápido", exact: true }).waitFor({ state: "visible" });
  await verifyOverlay();
  await page.keyboard.press("Escape");
  await overlay().waitFor({ state: "hidden" });

  stage = "dark theme";
  await trigger("Atividades Legislativas").click();
  const section = panelFor(megaMenus[0]).getByRole("region");
  const lightBackground = await section.evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page.waitForFunction((previous) =>
    getComputedStyle(document.querySelector(".public-mega-menu")).backgroundColor !== previous, lightBackground);
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
  await page.keyboard.press("Escape");
  await overlay().waitFor({ state: "hidden" });

  stage = "internal navigation dismisses backdrop";
  await trigger("Atividades Legislativas").click();
  await selectCategory(panelFor(megaMenus[0]), megaMenus[0].groups[0]);
  const first = megaMenus[0].groups[0].items[0];
  await panelFor(megaMenus[0]).locator("a").filter({ hasText: first.name }).click();
  await page.waitForURL((url) => url.pathname === "/atividades" && url.searchParams.get("tipo") === "Indicação");
  await overlay().waitFor({ state: "hidden" });

  stage = "short desktop";
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto(`${base}/ouvidoria`, { waitUntil: "networkidle" });
  await trigger("Atividades Legislativas").click();
  await panelFor(megaMenus[0]).waitFor({ state: "visible" });
  await assertFits(panelFor(megaMenus[0]));
  await page.keyboard.press("Escape");
  await overlay().waitFor({ state: "hidden" });

  stage = "mobile hamburger";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/ouvidoria`, { waitUntil: "networkidle" });
  await page.locator('header button[aria-haspopup="dialog"]:visible').last().click();
  const sheet = page.getByRole("dialog", { name: "Menu", exact: true });
  await sheet.waitFor({ state: "visible" });
  await verifyOverlay();
  await assertFits(sheet);
  for (const menu of megaMenus) {
    stage = `mobile ${menu.name}`;
    await sheet.getByRole("button", { name: `Abrir submenu ${menu.name}`, exact: true }).click();
    const regionName = `${menu.name} — navegação por categoria`;
    const mobilePanel = sheet.getByRole("region", { name: regionName, exact: true });
    await mobilePanel.waitFor({ state: "visible" });
    assert.equal(await page.getByRole("region", { name: regionName, exact: true }).count(), 1,
      "An open mobile submenu must not also mount the desktop portal hidden behind responsive trigger CSS.");
    for (const group of menu.groups) await selectCategory(mobilePanel, group);
    await selectCategory(mobilePanel, menu.groups[0]);
    await page.screenshot({ path: menu.name === "Transparência"
      ? "/tmp/public-menu-mobile-transparencia.png" : "/tmp/public-menu-mobile.png" });
    await page.keyboard.press("Escape");
    await mobilePanel.waitFor({ state: "hidden" });
    await verifyOverlay();
  }
  stage = "mobile ordinary submenu and outside dismissal";
  await sheet.getByRole("button", { name: "Abrir submenu Vereadores", exact: true }).click();
  await sheet.getByRole("link", { name: "Comissões", exact: true }).waitFor({ state: "visible" });
  await verifyOverlay();
  await page.keyboard.press("Escape");
  await sheet.getByRole("link", { name: "Comissões", exact: true }).waitFor({ state: "hidden" });
  await page.mouse.click(10, 800);
  await overlay().waitFor({ state: "hidden" });

  assert.deepEqual(runtimeErrors, [], "Navigation should not produce browser runtime errors.");
  console.log("Public menu checks passed: navigation integrity, both mega menus and every category, valid ARIA relationships and keyboard selection, ordinary and quick-menu overlays, switching, backdrop/Escape dismissal, dark theme, internal navigation, short desktop and mobile.");
} catch (error) {
  console.error(`Public menu check failed at: ${stage}`);
  await page.screenshot({ path: "/tmp/public-menu-failure.png" });
  throw error;
} finally {
  await page.close();
  await browser.close();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}