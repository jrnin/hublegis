import assert from "node:assert/strict";
import path from "node:path";
import express from "express";
import { chromium } from "playwright-core";

// Real built homepage with isolated API fixtures. Never modifies chamber records.
const year = new Date().getFullYear();
const people = Array.from({ length: 9 }, (_, index) => ({
  id: `fixture-${index}`, name: `Parlamentar de teste ${index + 1}`, slug: `teste-${index}`,
  partido: "PARTIDO DE TESTE", occupation: "Ocupação cadastrada", education: "Instrução cadastrada",
  profileImageUrl: index === 0 ? "/missing-portrait.png" : null,
}));
let mode = "normal";
const app = express();
app.get("/api/public/councilors-metrics", (req, res) => {
  if (mode === "metrics-error") return res.status(500).json({ message: "Falha isolada" });
  if (mode === "empty") return res.json([]);
  const selectedYear = Number(req.query.year);
  return res.json(people.map(person => ({
    ...person, metricsAvailable: mode !== "unavailable",
    activities: { indicacoes: 4, requerimentos: 3, oficios: 2, emendas: 1, projetosLei: 2, mocoes: 1, total: selectedYear === year ? 13 : 26 },
    presence: mode === "no-attendance" ? { presente: 0, ausente: 0, total: 0, percentage: 0 } : { presente: 9, ausente: 1, total: 10, percentage: 90 },
  })));
});
app.get("/api/public/boards", (_req, res) => {
  if (mode === "board-error") return res.status(500).json({ message: "Falha isolada" });
  if (mode === "empty") return res.json([]);
  res.json([
    { id: 1, name: "Mesa cadastrada", startDate: `${year}-01-01`, endDate: `${year}-12-31`, legislature: { name: "Legislatura cadastrada" },
      members: people.slice(0, 4).map((person, index) => ({ userId: person.id, role: ["Presidente", "1º Vice-Presidente", "1º Secretário(a)", "2º Secretário(a)"][index] })) },
    { id: 2, name: "Mesa anterior", startDate: `${year - 1}-01-01`, endDate: `${year - 1}-12-31`, members: [{ userId: people[4].id, role: "Presidente" }] },
  ]);
});
app.get("/api/auth/user", (_req, res) => res.status(401).json({ message: "Not signed in" }));
app.get("/api/public/news", (_req, res) => res.json({ articles: [], pagination: { page: 1, totalPages: 0 } }));
app.get("/api/public/documents", (_req, res) => res.json({ documents: [], pagination: { total: 0 } }));
app.get("/api/public/latest-activities-by-type", (_req, res) => res.json({ indicacoes: [], projetosLei: [], mocoes: [] }));
app.get("/api/weather/current", (_req, res) => res.json({ icon: "01d", temperature: 25, weatherDescription: "Dados isolados", timestamp: new Date().toISOString() }));
app.use("/api", (_req, res) => res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise<void>(resolve => server.once("listening", resolve));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const browser = await chromium.launch({ executablePath: "/repl/tools/bin/chromium", headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
const errors: string[] = [];
page.on("pageerror", error => errors.push(error.message));
const section = page.locator("#vereadores");
const card = () => section.locator('[data-testid="mesa-card-fixture-0"]');
const dialog = () => page.getByRole("dialog");
async function reload(nextMode = "normal") {
  mode = nextMode;
  await page.goto(base);
  await section.scrollIntoViewIfNeeded();
}
try {
  await reload();
  await section.locator(".mesa-board-grid").waitFor();
  assert.equal(await section.locator(".mesa-board-grid button").count(), 4);
  assert.equal(await section.locator(".mesa-other-grid button").count(), 5);
  assert.equal(await section.locator(".mesa-initials").count(), 9);
  await card().click();
  await dialog().waitFor();
  assert.match(await dialog().innerText(), /90%/);
  assert.match(await dialog().innerText(), /Legislatura cadastrada/);
  assert.match(await dialog().innerText(), /Ocupação cadastrada/);
  assert.equal(await dialog().locator(".mesa-activity-row").count(), 6);
  const profileLink = dialog().getByRole("link", { name: "Ver perfil completo" });
  assert.equal(await profileLink.getAttribute("href"), "/vereadores/teste-0");
  assert.equal(await dialog().getByRole("link", { name: "Entre em contato com a Câmara" }).getAttribute("href"), "/contato");
  await profileLink.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Fechar detalhes");
  await page.keyboard.press("Escape");
  await dialog().waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.activeElement?.getAttribute("data-testid") === "mesa-card-fixture-0");
  assert.equal(await card().evaluate(element => element === document.activeElement), true);
  await card().click();
  await page.locator(".mesa-overlay").click({ position: { x: 10, y: 10 } });
  await dialog().waitFor({ state: "hidden" });
  await section.getByLabel("Selecionar exercício").selectOption(String(year - 1));
  await section.locator('.mesa-board-grid [data-testid="mesa-card-fixture-4"]').waitFor();
  assert.equal(await section.locator(".mesa-board-grid button").count(), 1);
  await section.locator('.mesa-board-grid [data-testid="mesa-card-fixture-4"]').click();
  assert.match(await dialog().innerText(), /26 no total/);
  await page.getByRole("button", { name: "Fechar detalhes" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await reload();
  await card().click();
  await dialog().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  assert.equal(await dialog().evaluate(element => element.clientWidth <= window.innerWidth), true);
  await page.getByRole("button", { name: "Fechar detalhes" }).click();
  await reload("no-attendance");
  await card().click();
  assert.match(await dialog().innerText(), /Sem sessões registradas/);
  await reload("unavailable");
  await card().click();
  assert.match(await dialog().innerText(), /Métricas não disponíveis/);
  await reload("empty");
  await section.getByText("Nenhum vereador cadastrado no momento.").waitFor();
  await section.getByText("Nenhuma Mesa Diretora cadastrada para este exercício.").waitFor();
  await reload("board-error");
  await section.getByText("Não foi possível carregar a Mesa Diretora.", { exact: false }).waitFor({ timeout: 20000 });
  mode = "normal";
  await section.getByRole("button", { name: "Tentar novamente" }).click();
  await section.locator(".mesa-board-grid").waitFor();
  await reload("metrics-error");
  await section.getByText("Não foi possível carregar os vereadores.", { exact: false }).waitFor({ timeout: 20000 });
  mode = "normal";
  await section.getByRole("button", { name: "Tentar novamente" }).click();
  await section.locator(".mesa-board-grid").waitFor();
  assert.deepEqual(errors, []);
  console.log("Councilor section: desktop/mobile, membership/year, focus, Escape/backdrop, profile/contact links, image fallback, empty/error/retry/unavailable states passed.");
} finally {
  await browser.close();
  await new Promise<void>(resolve => server.close(() => resolve()));
}
