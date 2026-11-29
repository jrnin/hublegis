import assert from "node:assert/strict";
import path from "node:path";
import express from "express";
import { chromium } from "playwright-core";

const actor = { id: "board-e2e-admin", email: "admin@example.invalid", name: "Admin de teste", role: "admin" };
const councilor = { id: "board-e2e-councilor", name: "Vereador de teste", role: "councilor" };
let savedBoard: any;
let postCount = 0;
const app = express();
app.use(express.json());
app.get("/api/auth/user", (_req, res) => res.json(actor));
app.get("/api/boards", (_req, res) => res.json([]));
app.get("/api/legislatures", (_req, res) => res.json([{
  id: 1, number: 1, startDate: "2025-01-01", endDate: "2028-12-31",
}]));
app.get("/api/councilors", (_req, res) => res.json([councilor]));
app.post("/api/boards", (req, res) => {
  postCount++;
  savedBoard = req.body;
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
  await page.goto(`${base}/boards`);
  await page.getByRole("button", { name: "Nova Mesa Diretora" }).click();
  await page.getByLabel("Nome da Mesa *").fill("Mesa de teste");
  await page.getByRole("combobox").nth(0).click();
  await page.getByRole("option", { name: "1ª Legislatura" }).click();
  await page.getByLabel("Data de Início *").fill("2025-01-01");
  await page.getByLabel("Data de Fim *").fill("2028-12-31");

  await page.getByRole("combobox").nth(1).click();
  await page.getByRole("option", { name: councilor.name }).click();
  await page.getByRole("combobox").nth(2).click();
  await page.getByRole("option", { name: "Presidente", exact: true }).click();
  await page.getByRole("button", { name: "Adicionar" }).click();
  await page.getByText("Nenhum membro selecionado", { exact: true }).waitFor({ state: "detached" });
  assert.equal(postCount, 0, "Adicionar membro não deve enviar o formulário");
  await page.locator("p.font-medium").filter({ hasText: councilor.name }).waitFor();

  await page.getByRole("button", { name: "Criar" }).click();
  await page.waitForFunction(() => document.querySelector('[role="dialog"]') === null);
  assert.equal(postCount, 1);
  assert.deepEqual(savedBoard.members, [{ userId: councilor.id, role: "Presidente" }]);
  assert.deepEqual(errors, []);
  console.log("OK: adicionar membro não envia o formulário antes da hora; cadastro envia e salva a composição selecionada.");
} finally {
  await browser.close();
  await new Promise<void>(resolve => server.close(() => resolve()));
}
