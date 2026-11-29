import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import express from "express";
import bcrypt from "bcryptjs";
import { PGlite } from "@electric-sql/pglite";
import type { User } from "../../shared/schema";
import { adminUserCreateSchema, adminUserUpdateSchema, normalizeAdminUserData } from "../../shared/adminUserValidation";
import { createAdminUserHandler } from "./createAdminUser";

const minimal = { name: "Usuário de teste", role: "executive", password: "senha-apenas-do-teste" };

test("somente nome, perfil e senha são obrigatórios no cadastro", () => {
  assert.ok(adminUserCreateSchema.safeParse(minimal).success);
  assert.ok(adminUserCreateSchema.safeParse({ ...minimal, email: "", cpf: "", birthDate: "", zipCode: "", address: "", neighborhood: "", number: "", city: "", state: "", confirmPassword: "" }).success);
  for (const field of ["name", "role", "password"]) {
    const input = { ...minimal } as Record<string, unknown>;
    delete input[field];
    assert.equal(adminUserCreateSchema.safeParse(input).success, false, field);
  }
  assert.equal(adminUserCreateSchema.safeParse({ ...minimal, name: "   " }).success, false);
  assert.equal(adminUserCreateSchema.safeParse({ ...minimal, password: "12345" }).success, false);
  assert.equal(adminUserCreateSchema.safeParse({ ...minimal, confirmPassword: "diferente" }).success, false);
});

test("campos opcionais continuam validados quando preenchidos", () => {
  for (const invalid of [{ email: "inválido" }, { cpf: "123" }, { birthDate: "2026-02-31" }, { zipCode: "123" }, { state: "ABC" }])
    assert.equal(adminUserCreateSchema.safeParse({ ...minimal, ...invalid }).success, false);
  const result = adminUserCreateSchema.parse({ ...minimal, email: "teste@example.invalid", birthDate: "2000-02-29", state: "sp", legislatureId: "" });
  assert.equal(result.state, "SP");
  assert.equal(result.legislatureId, null);
});

test("edição de cadastro incompleto permite acrescentar email sem trocar senha", () => {
  const input = adminUserUpdateSchema.parse({ name: minimal.name, role: "executive", email: "teste@example.invalid", password: "", confirmPassword: "", birthDate: "", cpf: "", partido: "Partido de teste" });
  const data = normalizeAdminUserData(input);
  assert.equal(data.email, "teste@example.invalid");
  assert.equal(data.cpf, null);
  assert.equal(data.birthDate, null);
  assert.equal(data.partido, "Partido de teste");
  assert.ok(!("password" in data));
  assert.ok(!("confirmPassword" in data));
  assert.deepEqual(normalizeAdminUserData({ name: "Outro usuário" }), { name: "Outro usuário" });
});

test("API aceita dois usuários sem email ou CPF, protege a senha e não tenta enviar email", async () => {
  const records: User[] = [];
  let emailCalls = 0;
  const app = express();
  app.use(express.json());
  app.post("/api/users", (req, res, next) => req.get("X-Test-Role") === "admin" ? next() : res.sendStatus(403),
    createAdminUserHandler({
      storage: {
        async getUserByEmail(email) { return records.find(user => user.email === email); },
        async getAllUsers() { return records; },
        async createUser(data) { const user = data as User; records.push(user); return user; },
      },
      async sendAccountCreatedEmail() { emailCalls++; return true; },
    }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/users`;
  const post = (input: unknown, role = "admin") => fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json", "X-Test-Role": role }, body: JSON.stringify(input),
  });
  try {
    assert.equal((await post(minimal, "executive")).status, 403);
    for (let index = 0; index < 2; index++) {
      const response = await post({ ...minimal, name: `Usuário ${index}`, email: "", cpf: "" });
      assert.equal(response.status, 201);
      const body = await response.json();
      assert.equal(body.email, null);
      assert.equal(body.cpf, null);
      assert.ok(!("password" in body));
      assert.ok(!("verificationToken" in body));
    }
    assert.equal(emailCalls, 0);
    assert.notEqual(records[0].id, records[1].id);
    assert.ok(await bcrypt.compare(minimal.password, records[0].password!));
    assert.equal((await post({ ...minimal, email: "inválido" })).status, 400);
    assert.equal((await post({ ...minimal, email: "teste@example.invalid" })).status, 201);
    assert.equal(emailCalls, 1);
    assert.equal((await post({ ...minimal, email: "teste@example.invalid" })).status, 400);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test("migração permite múltiplos NULL sem remover unicidade dos emails informados", async () => {
  const pg = new PGlite();
  try {
    await pg.exec("CREATE TABLE users(id text PRIMARY KEY, email text UNIQUE NOT NULL, cpf text UNIQUE)");
    await pg.exec(await readFile("migrations/0010_optional_user_email.sql", "utf8"));
    await pg.exec("INSERT INTO users VALUES('a',NULL,NULL),('b',NULL,NULL)");
    await pg.exec("UPDATE users SET email='teste@example.invalid' WHERE id='a'");
    await assert.rejects(pg.exec("UPDATE users SET email='teste@example.invalid' WHERE id='b'"), /unique constraint/);
    assert.equal((await pg.query("SELECT id FROM users WHERE email='teste@example.invalid'")).rows.length, 1);
  } finally { await pg.close(); }
});
