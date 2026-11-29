import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { accessModules, allAccessModules, allowedModules, configurableModules, defaultModuleAccess, moduleAccessSchema, moduleForPage, modulesForApi, normalizeModuleAccess, sessionAccessModules } from "../../shared/moduleAccess";
import { adminUserCreateSchema, adminUserUpdateSchema } from "../../shared/adminUserValidation";
import { ModuleAccessRepository } from "./repository";
import { createModuleAccessGuard, registerModuleAccessRoutes } from "./http";

test("profiles validate Restrito, preserve Prefeitura identity, and keep administrator total access", () => {
  assert.equal(adminUserCreateSchema.safeParse({ name: "Conta restrita", role: "restricted", password: "apenas-fixture" }).success, true);
  assert.equal(adminUserUpdateSchema.safeParse({ role: "restricted" }).success, true);
  assert.equal(adminUserUpdateSchema.safeParse({ role: "root" }).success, false);
  assert.deepEqual(allowedModules("restricted", defaultModuleAccess), []);
  assert.deepEqual(allowedModules("unknown", defaultModuleAccess), []);
  assert.equal(allowedModules("admin", { restricted: [], councilor: [], executive: [] }).length, allAccessModules.length);
  assert.equal(defaultModuleAccess.councilor.length, configurableModules.length);
  assert.equal(defaultModuleAccess.councilor.includes("sessions"), false);
  assert.equal(moduleAccessSchema.safeParse({ ...defaultModuleAccess, admin: [] }).success, false);
  assert.equal(moduleAccessSchema.safeParse({ ...defaultModuleAccess, restricted: ["unknown"] }).success, false);
  assert.equal(moduleAccessSchema.safeParse({ ...defaultModuleAccess, restricted: ["documents", "documents"] }).success, false);
});

test("pages, API aliases, public paths and module boundaries are mapped consistently", () => {
  for (const item of accessModules) {
    assert.equal(moduleForPage(item.path), item.id);
    if (item.id !== "sessions") {
      assert.equal(moduleForPage(`${item.path}/123/edit?tab=test`), item.id);
      assert.notEqual(moduleForPage(`${item.path}-other`), item.id);
    }
  }
  assert.equal(moduleForPage("/gestao-sessoes/votacao-eletronica"), "session-voting");
  assert.equal(moduleForPage("/gestao-sessoes"), "sessions");
  for (const module of sessionAccessModules) assert.equal(moduleForPage(module.path), module.id);
  assert.equal(moduleForPage("/gestao-sessoes/unknown"), undefined);
  assert.equal(moduleForPage("/cloud-migration"), "backup");
  assert.deepEqual(modulesForApi("/api/admin/images/12"), ["images"]);
  assert.deepEqual(modulesForApi("/api/admin/emendas/config"), ["emendas"]);
  assert.deepEqual(modulesForApi("/api/admin/ouvidoria-esic/cases"), ["ombudsman"]);
  assert.deepEqual(modulesForApi("/api/councilor-panel/events/1/votes"), ["session-councilor-panel"]);
  assert.deepEqual(modulesForApi("/api/councilor-panel/control/events/1/commands"), ["session-command-center", "session-speakers", "session-voting"]);
  assert.deepEqual(modulesForApi("/api/session-agendas/1"), ["session-agendas", "session-command-center"]);
  assert.deepEqual(modulesForApi("/api/session-attendance/events/1/calls", "POST"), ["session-attendance", "session-command-center"]);
  assert.deepEqual(modulesForApi("/api/session-attendance/events/1/confirm", "POST"), ["session-attendance", "session-councilor-panel", "session-command-center"]);
  assert.deepEqual(modulesForApi("/api/files/documents/1"), ["documents"]);
  assert.equal(modulesForApi("/api/public/documents"), undefined);
});

test("permissions persist atomically, reject stale revisions, and support revocation without losing admin access", async () => {
  const pg = new PGlite();
  try {
    await pg.exec("CREATE TABLE users(id varchar PRIMARY KEY); INSERT INTO users VALUES ('administrator')");
    await pg.exec(await readFile("migrations/0027_profile_module_access.sql", "utf8"));
    const repo = new ModuleAccessRepository(async (text, params = []) => (await pg.query(text, params)).rows);
    const initial = await repo.read();
    assert.equal(initial.revision, 0);
    assert.deepEqual(initial.permissions, defaultModuleAccess);
    initial.permissions.councilor.length = 0;
    assert.equal((await repo.read()).permissions.councilor.length, configurableModules.length);
    const config = { restricted: ["documents" as const], councilor: ["sessions" as const], executive: [] };
    const normalizedConfig = normalizeModuleAccess(config);
    assert.equal(await repo.write(config, 0, "administrator"), true);
    assert.deepEqual(await repo.read(), { revision: 1, permissions: normalizedConfig });
    assert.equal(await repo.write(defaultModuleAccess, 0, "administrator"), false);
    assert.equal(await repo.write({ ...config, restricted: [] }, 1, "administrator"), true);
    assert.equal(await repo.write(defaultModuleAccess, 1, "administrator"), false);
    const after = await repo.read();
    assert.equal(after.revision, 2);
    assert.deepEqual(allowedModules("restricted", after.permissions), []);
    assert.equal(allowedModules("admin", after.permissions).length, allAccessModules.length);
    await assert.rejects(() => repo.write({ ...config, restricted: ["invalid"] } as any, 2, "administrator"));
    assert.equal((await repo.read()).revision, 2);
  } finally { await pg.close(); }
});

test("administrator settings route returns default profiles before the first save", async () => {
  const pg = new PGlite();
  await pg.exec("CREATE TABLE users(id varchar PRIMARY KEY); INSERT INTO users VALUES ('administrator')");
  await pg.exec(await readFile("migrations/0027_profile_module_access.sql", "utf8"));
  const repository = new ModuleAccessRepository(async (text, params = []) => (await pg.query(text, params)).rows);
  const app = express();
  app.use((req: any, _res, next) => {
    req.authorizedUser = { id: "administrator", role: "admin", isActive: true };
    next();
  });
  const pass: express.RequestHandler = (_req, _res, next) => next();
  registerModuleAccessRoutes(app, pass, pass, repository);
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.on("listening", resolve));
  const address = server.address() as any;
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/module-access/settings`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { revision: 0, permissions: defaultModuleAccess });
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await pg.close();
  }
});

test("HTTP boundary denies direct access, honors live revocation and preserves public and self-service routes", async () => {
  let permissions = structuredClone(defaultModuleAccess);
  permissions.restricted = ["documents"];
  let reads = 0;
  let fail = false;
  const users = [
    { id: "admin", role: "admin", isActive: true },
    { id: "restricted", role: "restricted", isActive: true },
    { id: "councilor", role: "councilor", isActive: true },
    { id: "executive", role: "executive", isActive: true },
    { id: "inactive", role: "admin", isActive: false },
    { id: "unknown", role: "unrecognized", isActive: true },
  ];
  const app = express();
  app.use(express.json());
  app.use((req: any, _res, next) => { req.session = { userId: req.get("X-Test-User") }; next(); });
  const repo = {
    read: async () => { reads++; if (fail) throw new Error("offline"); return { revision: 1, permissions }; },
    write: async () => { throw new Error("must not write"); },
  };
  app.use(createModuleAccessGuard(async id => users.find(u => u.id === id), repo));
  const authenticate: express.RequestHandler = (req: any, _res, next) => { req.authorizedUser = req.moduleAccessUser; next(); };
  const administrator: express.RequestHandler = (req: any, res, next) =>
    req.moduleAccessUser?.role === "admin" ? (req.authorizedUser = req.moduleAccessUser, next()) : res.sendStatus(403);
  registerModuleAccessRoutes(app, authenticate, administrator, repo as any);
  app.use((_req, res) => res.json({ accepted: true }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.on("listening", resolve));
  const address = server.address() as any;
  const request = (path: string, user?: string, method = "GET", body?: unknown) =>
    fetch(`http://127.0.0.1:${address.port}${path}`, {
      method, headers: { ...(user ? { "X-Test-User": user } : {}), "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  try {
    assert.equal((await request("/api/documents")).status, 401);
    assert.equal((await request("/api/documents", "inactive")).status, 401);
    assert.equal((await request("/api/documents", "restricted")).status, 200);
    assert.equal((await request("/api/documents/1", "restricted", "PUT")).status, 200); // Domain middleware still decides edit authority.
    assert.equal((await request("/api/activities", "restricted")).status, 403);
    assert.equal((await request("/api/session-voting/events/1", "restricted", "POST")).status, 403);
    permissions.restricted = ["session-voting"];
    assert.equal((await request("/api/session-voting/sessions", "restricted")).status, 200);
    assert.equal((await request("/api/session-agendas", "restricted")).status, 403);
    assert.equal((await request("/api/session-agenda-notifications", "restricted")).status, 200);
    permissions.restricted = ["session-councilor-panel"];
    assert.equal((await request("/api/session-attendance/events/1/confirm", "restricted", "POST")).status, 200);
    assert.equal((await request("/api/session-attendance/justifications", "restricted", "POST")).status, 200);
    assert.equal((await request("/api/session-attendance/events/1/calls", "restricted", "POST")).status, 403);
    permissions.restricted = ["documents"];
    assert.equal((await request("/api/admin/emendas/items", "restricted")).status, 403);
    assert.equal((await request("/api/users", "restricted")).status, 403);
    assert.equal((await request("/api/users/restricted", "restricted", "PUT", { name: "Nome" })).status, 200);
    assert.equal((await request("/api/users/admin", "restricted", "PUT")).status, 403);
    assert.equal((await request("/api/users/restricted", "restricted", "DELETE")).status, 403);
    assert.equal((await request("/api/module-access/settings", "restricted")).status, 403);
    assert.equal((await request("/api/module-access/settings", "executive", "PUT", {})).status, 403);
    assert.equal((await request("/api/module-access/settings", "admin")).status, 200);
    assert.equal((await request("/api/module-access/settings", "admin", "PUT", { revision: 1, permissions: { ...permissions, admin: [] } })).status, 400);
    assert.deepEqual(await (await request("/api/module-access/mine", "restricted")).json(), { role: "restricted", modules: ["documents"] });
    assert.equal((await request("/api/new-unknown-module", "restricted")).status, 403);
    assert.equal((await request("/api/search", "restricted")).status, 403);
    assert.equal((await request("/api/documents", "unknown")).status, 403);
    for (const user of ["councilor", "executive"]) {
      assert.equal((await request("/api/documents", user)).status, 200);
      assert.equal((await request("/api/session-voting/sessions", user)).status, 200);
    }
    permissions.restricted = [];
    assert.equal((await request("/api/documents", "restricted")).status, 403);
    for (const role of ["restricted", "councilor", "executive"] as const) permissions[role] = [];
    assert.equal((await request("/api/documents", "councilor")).status, 403);
    assert.equal((await request("/api/documents", "executive")).status, 403);
    assert.equal((await request("/api/documents", "admin")).status, 200);
    fail = true;
    assert.equal((await request("/api/documents", "restricted")).status, 503);
    assert.equal((await request("/api/documents", "admin")).status, 200);
    const beforePublic = reads;
    assert.equal((await request("/api/public/documents")).status, 200);
    assert.equal((await request("/api/public/documents", "restricted")).status, 200);
    assert.equal((await request("/api/service-ratings", undefined, "POST")).status, 200);
    assert.equal((await request("/api/weather/current")).status, 200);
    assert.equal((await request("/api/auth/user")).status, 200);
    assert.equal(reads, beforePublic);
    assert.equal((await request("/api/public-other", "restricted")).status, 503);
  } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});
