import assert from "node:assert/strict";
import path from "node:path";
import express from "express";
import bcrypt from "bcryptjs";
import { chromium } from "playwright-core";
import type { User } from "../shared/schema";
import { adminUserUpdateSchema, normalizeAdminUserData } from "../shared/adminUserValidation";
import { createAdminUserHandler } from "../server/users/createAdminUser";

const records: User[] = [];
const actor = { id: "fixture-admin", name: "Administrador de teste", email: "fixture@example.invalid", role: "admin" };
const app = express();
app.use(express.json());
app.get("/api/auth/user", (_req, res) => res.json(actor));
app.get("/api/legislatures", (_req, res) => res.json([]));
app.get("/api/users", (_req, res) => res.json(records.map(({ password, ...user }) => user)));
app.get("/api/users/:id", (req, res) => {
  const record = records.find(user => user.id === req.params.id);
  if (!record) return res.sendStatus(404);
  const { password, ...safe } = record;
  res.json(safe);
});
app.post("/api/users", createAdminUserHandler({
  storage: {
    async getUserByEmail(email) { return records.find(user => user.email === email); },
    async getAllUsers() { return records; },
    async createUser(input) { const user = input as User; records.push(user); return user; },
  },
  async sendAccountCreatedEmail() { throw new Error("Não deve enviar email em cadastro sem destinatário."); },
}));
app.put("/api/users/:id", (req, res) => {
  const record = records.find(user => user.id === req.params.id);
  if (!record) return res.sendStatus(404);
  const input = adminUserUpdateSchema.parse(req.body);
  assert.ok(!input.password, "A edição não pode exigir nova senha.");
  Object.assign(record, normalizeAdminUserData(input));
  const { password, ...safe } = record;
  res.json(safe);
});
app.use("/api", (_req, res) => res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise<void>(resolve => server.once("listening", resolve));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? "/repl/tools/bin/chromium", headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.setDefaultTimeout(12000);
const errors: string[] = [];
page.on("pageerror", error => errors.push(error.message));
try {
  await page.goto(`${base}/users/new`);
  await page.getByLabel(/Nome Completo/).waitFor();
  await page.locator("main form button[type=submit]").click();
  await page.getByText(/Nome deve ter/).waitFor();
  assert.equal(await page.getByText("Email inválido", { exact: true }).count(), 0);
  const required = await page.locator("main form label").filter({ has: page.locator(".text-red-500") }).allTextContents();
  assert.equal(required.length, 3, "Apenas nome, perfil e senha devem estar marcados como obrigatórios.");
  await page.getByLabel(/Nome Completo/).fill("Cadastro mínimo pela interface");
  await page.getByLabel(/^Perfil/).click();
  await page.getByRole("option", { name: "Executivo", exact: true }).click();
  await page.getByLabel(/^Senha/).fill("somente-no-teste-e2e");
  await page.locator("main form button[type=submit]").click();
  await page.waitForURL(`${base}/users`);
  assert.equal(records.length, 1);
  assert.equal(records[0].email, null);
  assert.equal(records[0].cpf, null);
  assert.equal(records[0].role, "executive");
  assert.ok(await bcrypt.compare("somente-no-teste-e2e", records[0].password!));
  await page.getByText("Sem e-mail — sem acesso ao sistema", { exact: true }).waitFor();
  console.log("OK: cadastro apenas com nome, perfil e senha; demais campos vazios e confirmação opcional.");
  await page.goto(`${base}/users/${records[0].id}`);
  await page.getByLabel(/Nome Completo/).waitFor();
  await page.waitForFunction(() => Array.from(document.querySelectorAll("input")).some(input => input.value === "Cadastro mínimo pela interface"));
  assert.match(await page.getByLabel(/^Perfil/).innerText(), /Executivo/);
  await page.getByLabel("Email", { exact: true }).fill("acesso-e2e@example.invalid");
  await page.locator("main form button[type=submit]").click();
  await page.waitForURL(`${base}/users`);
  assert.equal(records[0].email, "acesso-e2e@example.invalid");
  assert.ok(await bcrypt.compare("somente-no-teste-e2e", records[0].password!));
  assert.deepEqual(errors, []);
  console.log("OK: inclusão posterior do email, perfil correto e senha preservada; nenhum erro de renderização.");
} catch (error) {
  console.error("Tela no momento da falha:", (await page.locator("body").innerText()).slice(-5000));
  throw error;
} finally {
  await browser.close();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
