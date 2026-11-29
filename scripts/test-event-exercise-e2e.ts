import assert from "node:assert/strict";
import path from "node:path";
import express from "express";
import { chromium } from "playwright-core";

const actor = { id: "event-e2e-admin", email: "admin@example.invalid", name: "Admin de teste", role: "admin" };
let submitted: any;
const app = express();
app.use(express.json());
app.get("/api/auth/user", (_req, res) => res.json(actor));
app.get("/api/legislatures", (_req, res) => res.json([{
  id: 1, number: 1, startDate: "2025-01-01", endDate: "2028-12-31",
}]));
app.get("/api/committees", (_req, res) => res.json([]));
app.post("/api/events", (req, res) => {
  submitted = req.body;
  res.status(201).json({ id: 1, ...req.body });
});
app.use("/api", (_req, res) => res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));

const server = app.listen(0, "127.0.0.1");
await new Promise<void>(resolve => server.once("listening", resolve));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const browser = await chromium.launch({
  executablePath: "/repl/tools/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
const errors: string[] = [];
page.on("pageerror", error => errors.push(error.message));
try {
  await page.goto(`${base}/events/new`);
  const currentYear = new Date().getFullYear();
  // The Radix trigger is labelled by the visible form label.
  const exerciseField = page.getByText("Exercício", { exact: true }).locator("..").getByRole("combobox");
  await exerciseField.waitFor();
  assert.equal(await exerciseField.innerText(), String(currentYear));
  await exerciseField.click();
  await page.getByRole("option", { name: String(currentYear - 1), exact: true }).waitFor();
  await page.getByRole("option", { name: String(currentYear - 2), exact: true }).waitFor();
  await page.keyboard.press("Escape");

  await page.getByLabel("Número do Evento").fill("1");
  await page.getByLabel("Data do Evento").fill(`${currentYear}-06-10`);
  await page.getByLabel("Horário do Evento").fill("10:00");
  await page.getByLabel("Local").fill("Plenário da Câmara");
  await page.getByRole("combobox").nth(2).click();
  await page.getByRole("option", { name: "1ª Legislatura" }).click();
  await page.getByLabel("Descrição do Evento").fill("Evento de teste do exercício");
  await page.getByRole("button", { name: "Criar", exact: true }).click();
  await page.waitForFunction(() => window.location.pathname === "/events");
  assert.equal(submitted.exerciseYear, currentYear);
  assert.equal(submitted.eventNumber, 1);
  assert.deepEqual(errors, []);
  console.log("OK: exercício atual selecionado por padrão, dois anos anteriores disponíveis e valor enviado no cadastro.");
} finally {
  await browser.close();
  await new Promise<void>(resolve => server.close(() => resolve()));
}
