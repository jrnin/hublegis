// Temporary, inactive records only. No email delivery and no existing user edits.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { storage } from "../server/storage";
import { neonSql } from "../server/db";
import { adminUserCreateSchema, normalizeAdminUserData } from "../shared/adminUserValidation";
import bcrypt from "bcryptjs";
import { request } from "playwright-core";

if (process.env.NODE_ENV === "production") throw new Error("Verificação permitida somente no desenvolvimento.");
const ids = [randomUUID(), randomUUID()];
const testEmail = `optional-user-probe-${randomUUID()}@example.invalid`;
const client = await request.newContext({ baseURL: `https://${process.env.REPLIT_DEV_DOMAIN}` });
let stage = "gravação dos cadastros mínimos";
try {
  const input = adminUserCreateSchema.parse({ name: "Verificação isolada de cadastro", role: "executive", password: randomUUID() });
  const hash = await bcrypt.hash(input.password, 10);
  for (const id of ids) {
    const user = await storage.createUser({ ...normalizeAdminUserData(input), id, email: null, cpf: null, password: hash, isActive: false });
    assert.equal(user.id, id);
  }
  const counts = await neonSql(`SELECT count(*)::integer AS total FROM users WHERE id IN($1,$2) AND email IS NULL AND cpf IS NULL`, ids);
  assert.equal(Number(counts[0].total), 2);
  assert.equal(await storage.getUserByEmail(""), undefined);
  const unavailable = await client.post("/api/login/email", { data: { email: testEmail, password: input.password } });
  assert.equal(unavailable.status(), 401);
  const updated = await storage.updateUser(ids[0], { email: testEmail, isActive: true });
  assert.equal(updated?.email, testEmail);
  assert.equal((await storage.getUserByEmail(testEmail))?.id, ids[0]);
  assert.ok(await bcrypt.compare(input.password, updated!.password!));
  stage = "login após informar email";
  const login = await client.post("/api/login/email", { data: { email: testEmail, password: input.password } });
  assert.equal(login.status(), 200);
  assert.equal((await login.json()).user.id, ids[0]);
  stage = "edição autenticada sem nova senha";
  const edit = await client.put(`/api/users/${ids[0]}`, { data: { email: "", cpf: "", birthDate: "", password: "" } });
  assert.equal(edit.status(), 200);
  const edited = await edit.json();
  assert.equal(edited.email, null);
  assert.ok(!("password" in edited));
  stage = "bloqueio de novo login sem email";
  const blocked = await client.post("/api/login/email", { data: { email: testEmail, password: input.password } });
  assert.equal(blocked.status(), 401);
  const cleared = await neonSql(`SELECT count(*)::integer AS total FROM users WHERE id=$1 AND email IS NULL AND cpf IS NULL AND birth_date IS NULL`, [ids[0]]);
  assert.equal(Number(cleared[0].total), 1);
  console.log("OK: cadastros mínimos com NULL reais; login somente após email; edição autenticada sem nova senha.");
} catch {
  throw new Error(`Falha na verificação isolada: ${stage}.`);
} finally {
  try {
    await neonSql("DELETE FROM users WHERE id IN($1,$2)", ids);
    console.log("Registros temporários removidos; usuários existentes não foram alterados.");
  } finally { await client.dispose(); }
}
