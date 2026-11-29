import assert from "node:assert/strict";
import path from "node:path";
import express from "express";
import sharp from "sharp";
import { chromium } from "playwright-core";
import type { User } from "../shared/schema";
import { AvatarFiles, registerAvatarRoutes } from "../server/users/avatars";

const actor = { id: "avatar-test", name: "Teste de avatar", role: "admin", email: "teste@example.invalid" } as User;
const objects = new Map<string, Buffer>();
const files = new AvatarFiles(async (endpoint, options) => {
  const key = endpoint.split("/objects/")[1];
  if (options.method === "PUT") {
    objects.set(key, options.body!);
    return Response.json({ success: true, result: { key, size: options.body!.length } });
  }
  if (options.method === "DELETE") {
    objects.delete(key); return Response.json({ success: true });
  }
  return new Response(objects.get(key)!);
}, () => ({ account: "a".repeat(32), bucket: "avatar-test" }));
const app = express();
app.get("/api/auth/user", (_req, res) => res.json(actor));
app.get("/api/users/:id", (_req, res) => res.json(actor));
registerAvatarRoutes(app, {
  files,
  requireAuth: (req: any, _res, next) => { req.userId = actor.id; next(); },
  storage: {
    async getUser(id) { return id === actor.id ? actor : undefined; },
    async updateUser(_id, data) { Object.assign(actor, data); return actor; },
  },
});
app.use("/api", (_req, res) => res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise<void>(resolve => server.once("listening", resolve));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const browser = await chromium.launch({ executablePath: "/repl/tools/bin/chromium", headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
const errors: string[] = [];
page.on("pageerror", error => errors.push(error.message));
try {
  await page.goto(`${base}/users/${actor.id}`);
  const bytes = await sharp({ create: { width: 20, height: 20, channels: 3, background: "green" } }).png().toBuffer();
  await page.locator("#avatar-upload").setInputFiles({ name: "avatar.png", mimeType: "image/png", buffer: bytes });
  await page.getByText("Sua foto de perfil foi atualizada com sucesso.", { exact: true }).waitFor();
  await page.waitForFunction(() => Array.from(document.images).some(image =>
    image.src.includes("/api/avatars/") && image.complete && image.naturalWidth > 0));
  assert.equal(objects.size, 1);
  assert.match(actor.profileImageUrl!, /^\/api\/avatars\//);
  await page.reload();
  await page.waitForFunction(() => Array.from(document.images).some(image =>
    image.src.includes("/api/avatars/") && image.complete && image.naturalWidth > 0));
  assert.deepEqual(errors, []);
  console.log("OK: formulário real envia e exibe avatar; imagem permanece após recarregar.");
} finally {
  await browser.close();
  await new Promise<void>(resolve => server.close(() => resolve()));
}
