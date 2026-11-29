import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const routes = readFileSync("server/routes.ts", "utf8");
const middleware = readFileSync("server/middlewares.ts", "utf8");
const replitAuth = readFileSync("server/replitAuth.ts", "utf8");

test("Replit Auth only accepts an existing local identity and does not create users", () => {
  assert.match(replitAuth, /resolveProvisionedReplitUser\(/);
  assert.doesNotMatch(replitAuth, /storage\.(?:upsertUser|createUser)\s*\(/);
});

test("public registration is disabled instead of assigning a default role", () => {
  const start = routes.indexOf("app.post('/api/register'");
  const end = routes.indexOf("\n  });", start);
  assert.ok(start >= 0 && end > start);
  const registrationRoute = routes.slice(start, end);
  assert.match(registrationRoute, /status\(403\)/);
  assert.doesNotMatch(registrationRoute, /storage\.createUser\s*\(/);
  assert.doesNotMatch(registrationRoute, /role:\s*["']councilor["']/);
});

test("protected routes load an active local account and survey management is admin-only", () => {
  assert.match(middleware, /loadActiveLocalUser\(/);
  assert.match(middleware, /canManageAdministeredResources\(user\)/);
  assert.match(routes, /const checkAuth = requireAdmin/);
});
