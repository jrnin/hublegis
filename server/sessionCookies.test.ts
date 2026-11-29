import assert from "node:assert/strict";
import { createServer } from "node:http";
import express from "express";
import session from "express-session";
import test from "node:test";
import {
  destroyEmailSession,
  getEmailLogoutCookieConfig,
  getSessionCookieConfig,
} from "./sessionCookies";

test("Development email logout clears the actual development cookie and invalidates its memory session", async () => {
  const app = express();
  const store = new session.MemoryStore();
  const cookie = getSessionCookieConfig(true);
  app.use(session({
    name: cookie.name,
    secret: "synthetic-test-only-secret",
    store,
    resave: false,
    saveUninitialized: false,
    cookie: { ...cookie.options, maxAge: 60_000 },
  }));
  app.get("/synthetic-login", (req, res) => {
    (req.session as session.Session & { userId?: string }).userId = "synthetic-user";
    res.json({ ok: true });
  });
  app.get("/synthetic-session", (req, res) => {
    const userId = (req.session as session.Session & { userId?: string }).userId;
    if (!userId) return res.sendStatus(401);
    res.json({ authenticated: true });
  });
  app.post("/synthetic-logout", (req, res) => {
    destroyEmailSession(req.session, res, true, error => {
      res.status(error ? 500 : 200).json({ ok: !error });
    });
  });

  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = `http://127.0.0.1:${address.port}`;
  try {
    const login = await fetch(`${base}/synthetic-login`);
    const setCookie = login.headers.get("set-cookie");
    assert.ok(setCookie?.startsWith("urania.dev.sid="));
    const cookieHeader = setCookie!.split(";")[0];
    assert.match(setCookie!, /HttpOnly/i);
    assert.match(setCookie!, /SameSite=Lax/i);
    assert.doesNotMatch(setCookie!, /;\s*Secure(?:;|$)/i);

    assert.equal((await fetch(`${base}/synthetic-session`, { headers: { cookie: cookieHeader } })).status, 200);
    const logout = await fetch(`${base}/synthetic-logout`, { method: "POST", headers: { cookie: cookieHeader } });
    assert.equal(logout.status, 200);
    const cleared = logout.headers.get("set-cookie") ?? "";
    assert.match(cleared, /^urania\.dev\.sid=;/);
    assert.match(cleared, /Path=\//i);
    assert.match(cleared, /HttpOnly/i);
    assert.match(cleared, /SameSite=Lax/i);
    assert.equal((await fetch(`${base}/synthetic-session`, { headers: { cookie: cookieHeader } })).status, 401);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test("Production cookie name and clear attributes remain unchanged", () => {
  assert.deepEqual(getSessionCookieConfig(false), {
    name: "connect.sid",
    options: { httpOnly: true, secure: true, sameSite: "lax" },
  });
  assert.deepEqual(getEmailLogoutCookieConfig(false), {
    name: "connect.sid",
    options: { path: "/", httpOnly: true, secure: false },
  });
});

test("Development cookie selection matches session setup and the email logout clearer", () => {
  const cookie = getSessionCookieConfig(true);
  const logout = getEmailLogoutCookieConfig(true);
  assert.equal(cookie.name, "urania.dev.sid");
  assert.equal(logout.name, cookie.name);
  assert.deepEqual(logout.options, {
    path: "/", httpOnly: true, secure: false, sameSite: "lax",
  });
});
