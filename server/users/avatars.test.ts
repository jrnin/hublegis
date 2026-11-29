import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import sharp from "sharp";
import type { User } from "../../shared/schema";
import { AvatarFiles, registerAvatarRoutes } from "./avatars";

test("avatar: envio, leitura pública, autorização, validação e recuperação de falhas", async () => {
  const objects = new Map<string, Buffer>();
  const removed: string[] = [];
  let failStorage = false;
  let failDatabase = false;
  let writes = 0;
  const files = new AvatarFiles(async (endpoint, options) => {
    if (failStorage && options.method === "PUT") return new Response("", { status: 403 });
    const key = endpoint.split("/objects/")[1];
    if (options.method === "PUT") {
      objects.set(key, options.body!);
      return Response.json({ success: true, result: { key, size: options.body!.length } });
    }
    if (options.method === "DELETE") {
      objects.delete(key); removed.push(key);
      return Response.json({ success: true });
    }
    return objects.has(key) ? new Response(objects.get(key)!) : new Response("", { status: 404 });
  }, () => ({ account: "a".repeat(32), bucket: "test-avatar" }));
  const records = [
    { id: "admin", role: "admin" }, { id: "target", role: "executive", profileImageUrl: "/legacy.png" },
    { id: "other", role: "executive" },
  ] as User[];
  const app = express();
  registerAvatarRoutes(app, {
    files,
    requireAuth: (req: any, res, next) => {
      req.userId = req.get("X-Test-Actor");
      if (!req.userId) { res.sendStatus(401); return; }
      next();
    },
    storage: {
      async getUser(id) { return records.find(user => user.id === id); },
      async updateUser(id, data) {
        if (failDatabase) throw new Error("test failure");
        writes++;
        const user = records.find(user => user.id === id);
        if (user) Object.assign(user, data);
        return user;
      },
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}`;
  const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "green" } }).png().toBuffer();
  const send = (actor: string | null, bytes: Buffer = png, type = "image/png", id = "target") => {
    const body = new FormData();
    body.set("file", new Blob([Uint8Array.from(bytes)], { type }), "avatar.png");
    return fetch(`${base}/api/users/${id}/avatar`, {
      method: "POST", body, headers: actor ? { "X-Test-Actor": actor } : {},
    });
  };
  try {
    assert.equal((await send(null)).status, 401);
    assert.equal((await send("other")).status, 403);
    assert.equal((await send("admin", png, "image/png", "missing")).status, 404);
    assert.equal((await send("admin", Buffer.from("not an image"))).status, 400);
    assert.equal((await send("admin", png, "image/svg+xml")).status, 400);
    assert.equal((await send("admin", Buffer.alloc(5 * 1024 * 1024 + 1))).status, 400);
    assert.equal(writes, 0);
    const result = await send("admin");
    assert.equal(result.status, 200);
    const json = await result.json();
    assert.match(json.profileImageUrl, /^\/api\/avatars\/[0-9a-f-]+\.webp$/);
    assert.equal(Object.hasOwn(json, "user"), false);
    const download = await fetch(base + json.profileImageUrl);
    assert.equal(download.status, 200);
    assert.equal(download.headers.get("content-type"), "image/webp");
    assert.equal((await sharp(Buffer.from(await download.arrayBuffer())).metadata()).format, "webp");
    assert.equal((await send("target")).status, 200);
    const previous = records[1].profileImageUrl;
    failStorage = true;
    assert.equal((await send("admin")).status, 503);
    assert.equal(records[1].profileImageUrl, previous);
    failStorage = false; failDatabase = true;
    const count = objects.size;
    assert.equal((await send("admin")).status, 500);
    assert.equal(objects.size, count);
    assert.ok(removed.length >= 2);
    assert.equal(records[1].profileImageUrl, previous);
    assert.equal((await fetch(`${base}/api/avatars/invalid`)).status, 404);
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});
