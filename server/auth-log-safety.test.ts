import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("authentication-related logs never serialize user, request, session, token, or personal identifiers", () => {
  const routes = readFileSync("server/routes.ts", "utf8");
  const middleware = readFileSync("server/middlewares.ts", "utf8");
  const authStart = routes.indexOf("// AUTH ROUTES");
  const authEnd = routes.indexOf("// USER ROUTES", authStart);
  const checkAuthStart = routes.indexOf("const checkAuth = requireAdmin");
  const checkAuthEnd = routes.indexOf("const surveyManagement", checkAuthStart);
  const requireAuthStart = middleware.indexOf("export async function requireAuth");
  const requireAuthEnd = middleware.indexOf("export async function requireAdmin", requireAuthStart);
  assert.ok(authStart >= 0 && authEnd > authStart);
  assert.ok(checkAuthStart >= 0 && checkAuthEnd > checkAuthStart);
  assert.ok(requireAuthStart >= 0 && requireAuthEnd > requireAuthStart);
  const sources = [
    routes.slice(authStart, authEnd),
    routes.slice(checkAuthStart, checkAuthEnd),
    middleware.slice(requireAuthStart, requireAuthEnd),
  ];
  const logLines = sources.flatMap(source => source.split("\n"))
    .filter(line => /console\.(?:log|info|warn|error)\s*\(/.test(line));
  const unsafeValue = /req\.(?:user|body|session)\b|verificationToken|\buserId\b|user\.email|user\.id|\$\{\s*token\b|,\s*(?:token|error)\s*[,)]/;
  for (const line of logLines) assert.doesNotMatch(line, unsafeValue, line.trim());
});

test("verification tokens are not written to logs or verification URLs", () => {
  const routes = readFileSync("server/routes.ts", "utf8");
  const logCalls = routes.split("\n")
    .filter(line => /console\.(?:log|info|warn|error)\s*\(/.test(line))
    .join("\n");
  assert.doesNotMatch(logCalls, /verificationToken|token\s*[,)]|token=\$\{/i);
});

test("production email logout route shares the tested session destroy and cookie helper", () => {
  const routes = readFileSync("server/routes.ts", "utf8");
  const oidc = readFileSync("server/replitAuth.ts", "utf8");
  assert.match(routes, /destroyEmailSession\(req\.session,\s*res,\s*simulated\(\)/);
  assert.match(oidc, /getSessionCookieConfig\(development\)/);
});
