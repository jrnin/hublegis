// Production UI and legislature storage, with isolated data and fixture auth only.
import assert from "node:assert/strict";
import path from "node:path";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { chromium } from "playwright-core";
import { DatabaseStorage } from "../server/storage";

const pg = new PGlite();
await pg.exec(`CREATE TABLE legislatures (
  id serial PRIMARY KEY, number integer UNIQUE NOT NULL,
  start_date timestamp NOT NULL, end_date timestamp NOT NULL,
  created_at timestamp DEFAULT now(), updated_at timestamp DEFAULT now()
)`);
const store = new DatabaseStorage(drizzle(pg) as unknown as ConstructorParameters<typeof DatabaseStorage>[0]);
await store.createLegislature({ number: 1, startDate: new Date("2026-01-01"), endDate: new Date("2026-12-31") });
const app = express();
app.use(express.json());
app.get("/api/auth/user", (_req, res) => res.json({ id: "fixture-admin", name: "Administrador de teste", role: "admin" }));
app.get("/api/legislatures", async (_req, res) => res.json(await store.getAllLegislatures()));
app.get("/api/legislatures/:id", async (req, res) => res.json(await store.getLegislature(Number(req.params.id))));
app.post("/api/legislatures", async (req, res) => res.status(201).json(await store.createLegislature({
  number: req.body.number, startDate: new Date(req.body.startDate), endDate: new Date(req.body.endDate),
})));
app.put("/api/legislatures/:id", async (req, res) => res.json(await store.updateLegislature(Number(req.params.id), {
  number: req.body.number, startDate: new Date(req.body.startDate), endDate: new Date(req.body.endDate),
})));
app.use("/api", (_req, res) => res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise<void>(resolve => server.once("listening", resolve));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? "/repl/tools/bin/chromium", headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage({ timezoneId: "America/Sao_Paulo", viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(12000);
const errors: string[] = [];
page.on("pageerror", error => errors.push(error.message));
try {
  await page.goto(`${base}/legislatures`);
  await page.getByRole("cell", { name: "01/01/2026", exact: true }).waitFor();
  await page.getByRole("cell", { name: "31/12/2026", exact: true }).waitFor();
  assert.equal(await page.getByRole("cell", { name: "31/12/1969", exact: true }).count(), 0);
  await page.goto(`${base}/legislatures/new`);
  await page.locator('input[type="number"]').fill("2");
  await page.locator('input[type="date"]').nth(0).fill("2026-02-01");
  await page.locator('input[type="date"]').nth(1).fill("2026-11-30");
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL(`${base}/legislatures`);
  await page.getByRole("cell", { name: "01/02/2026", exact: true }).waitFor();
  await page.getByRole("cell", { name: "30/11/2026", exact: true }).waitFor();
  const created = (await store.getAllLegislatures()).find(item => item.number === 2)!;
  await page.goto(`${base}/legislatures/${created.id}`);
  await page.waitForFunction(() => Array.from(document.querySelectorAll<HTMLInputElement>('input[type="date"]')).some(input => input.value === "2026-02-01"));
  assert.equal(await page.locator('input[type="date"]').nth(1).inputValue(), "2026-11-30");
  await page.locator('input[type="date"]').nth(1).fill("2026-12-31");
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL(`${base}/legislatures`);
  assert.equal((await store.getLegislature(created.id))!.endDate.toISOString().slice(0, 10), "2026-12-31");
  assert.deepEqual(errors, []);
  console.log("OK: listagem, cadastro e reabertura/edição mostram 2026 no fuso de São Paulo.");
} finally {
  await browser.close();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  await pg.close();
}
