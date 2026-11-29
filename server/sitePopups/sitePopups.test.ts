import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import express from "express";
import sharp from "sharp";
import { PGlite } from "@electric-sql/pglite";
import { createSitePopupRouter } from "./http";
import { POPUP_WRITE_LOCK, SitePopupStore, popupRecords } from "./store";
import { MAX_POPUP_BYTES, popupFields, validatePopupImage } from "./validation";

async function fixture(nullBindsAsEmpty = false) {
  const pg = new PGlite();
  await pg.exec(await readFile("migrations/0004_site_popups.sql", "utf8"));
  await pg.exec(await readFile("migrations/0016_site_popup_display_size.sql", "utf8"));
  const store = new SitePopupStore({
    async query(text, params = []) {
      return (await pg.query(text, nullBindsAsEmpty ? params.map((value) => value === null ? "" : value) : params)).rows;
    },
    async lockedWrite(text, params) {
      return pg.transaction(async (tx) => {
        await tx.query(POPUP_WRITE_LOCK);
        return (await tx.query(text, nullBindsAsEmpty ? params.map((value) => value === null ? "" : value) : params)).rows;
      });
    },
  });
  return { pg, store };
}
async function image() {
  return sharp({ create: { width: 4, height: 3, channels: 3, background: "#126b38" } }).png().toBuffer();
}

test("display-size migration assigns medium to existing pop-ups", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(await readFile("migrations/0004_site_popups.sql", "utf8"));
    await pg.query(
      `INSERT INTO site_popups(id,title,image_data,mime_type,file_name,file_size,is_active)
       VALUES ($1,'Aviso','aW1hZ2U=','image/png','aviso.png',10,false)`,
      [randomUUID()],
    );
    await pg.exec(await readFile("migrations/0016_site_popup_display_size.sql", "utf8"));
    const result = await pg.query("SELECT display_size FROM site_popups");
    assert.equal(result.rows[0]?.display_size, "medium");
  } finally { await pg.close(); }
});

test("popup fields permit clearing optional fields and only safe full web links", () => {
  const result = popupFields.parse({ title: "  ", redirectUrl: "", isActive: "false" });
  assert.deepEqual(result, { title: null, redirectUrl: null, displaySize: "medium", isActive: false });
  assert.equal(popupFields.parse({ displaySize: "large" }).displaySize, "large");
  assert.equal(popupFields.safeParse({ displaySize: "extra-large" }).success, false);
  for (const redirectUrl of ["javascript:alert(1)", "data:text/html,invalid", "//example.com", "https://user:password@example.com"]) {
    assert.equal(popupFields.safeParse({ redirectUrl }).success, false);
  }
  assert.equal(popupFields.parse({ redirectUrl: "https://example.com/informacoes", isActive: "true" }).isActive, true);
  assert.equal(popupFields.safeParse({ isActive: "anything" }).success, false);
  assert.equal(popupFields.safeParse({ title: "x".repeat(181) }).success, false);
});

test("raster upload validation decodes contents and enforces type and size", async () => {
  const png = await image();
  assert.equal((await validatePopupImage({ buffer: png, originalname: "test.png", mimetype: "image/png" })).mimeType, "image/png");
  for (const format of ["jpeg", "gif", "webp"] as const) {
    const bytes = await sharp(png).toFormat(format).toBuffer();
    assert.equal((await validatePopupImage({ buffer: bytes, originalname: `test.${format}`, mimetype: `image/${format}` })).mimeType, `image/${format}`);
  }
  await assert.rejects(validatePopupImage({ buffer: Buffer.from("<svg></svg>"), originalname: "fake.png", mimetype: "image/png" }), /imagem válida/);
  await assert.rejects(validatePopupImage({ buffer: Buffer.alloc(MAX_POPUP_BYTES + 1), originalname: "big.png", mimetype: "image/png" }), /5MB/);
  await assert.rejects(validatePopupImage({ buffer: png.subarray(0, 25), originalname: "broken.png", mimetype: "image/png" }), /imagem válida/);
});

test("store preserves image gallery independence and permits exactly one active popup", async () => {
  const { pg, store } = await fixture();
  try {
    assert.deepEqual(await store.list(), []);
    assert.equal(await store.active(), null);
    const raster = await validatePopupImage({ buffer: await image(), originalname: "test.png", mimetype: "image/png" });
    const first = await store.create({ title: "Primeiro", redirectUrl: null, displaySize: "small", isActive: true, image: raster });
    const second = await store.create({ title: "Segundo", redirectUrl: "https://example.com", displaySize: "large", isActive: false, image: raster });
    assert.equal((await store.active())?.id, first.id);
    assert.equal((await store.active())?.displaySize, "small");
    assert.ok(Number.isFinite(new Date(first.createdAt).getTime()));
    assert.equal((await store.activate(second.id, true))?.isActive, true);
    assert.equal((await store.active())?.id, second.id);
    assert.equal((await store.list()).filter((row) => row.isActive).length, 1);
    assert.equal(await store.activate(randomUUID(), true), null);
    assert.equal(await store.update(randomUUID(), { title: null, redirectUrl: null, displaySize: "medium", isActive: true }), null);
    assert.equal((await store.active())?.id, second.id, "Missing targets must not deactivate the current popup");
    await store.update(second.id, { title: null, redirectUrl: null, displaySize: "medium", isActive: true });
    assert.equal((await store.list()).find((row) => row.id === second.id)?.redirectUrl, null);
    assert.equal((await store.list()).find((row) => row.id === second.id)?.displaySize, "medium");
    assert.equal((await store.image(second.id))?.data, raster.data, "Editing text preserves the image");
    await assert.rejects(pg.query("UPDATE site_popups SET is_active = true WHERE id = $1", [first.id]), /unique/);
    await store.activate(second.id, false);
    assert.equal(await store.active(), null);
    const third = await store.create({ title: "Terceiro", redirectUrl: null, displaySize: "medium", isActive: true, image: raster });
    await Promise.all([store.activate(first.id, true), store.activate(second.id, true)]);
    assert.equal((await store.list()).filter((row) => row.isActive).length, 1);
    assert.equal((await store.list()).find((row) => row.id === third.id)?.isActive, false);
    assert.equal(await store.delete(randomUUID()), false);
    assert.equal(await store.delete(second.id), true);
    assert.equal(await store.image(second.id), null);
  } finally { await pg.close(); }
});

test("malformed database envelopes are errors, not silent empty lists", () => {
  assert.throws(() => popupRecords([]), /inválida/);
  assert.throws(() => popupRecords([{ records: null }]), /inválida/);
  assert.deepEqual(popupRecords([{ records: [] }]), []);
});

test("HTTP null-to-empty bindings preserve the image and correctly clear optional text", async () => {
  const { pg, store } = await fixture(true);
  try {
    const raster = await validatePopupImage({ buffer: await image(), originalname: "test.png", mimetype: "image/png" });
    const popup = await store.create({ title: null, redirectUrl: null, displaySize: "small", isActive: false, image: raster });
    assert.equal(popup.title, null);
    assert.equal(popup.redirectUrl, null);
    await store.update(popup.id, { title: "Aviso", redirectUrl: "https://example.com", displaySize: "large", isActive: false });
    const cleared = await store.update(popup.id, { title: null, redirectUrl: null, displaySize: "medium", isActive: false });
    assert.equal(cleared?.title, null);
    assert.equal(cleared?.redirectUrl, null);
    assert.equal(cleared?.displaySize, "medium");
    assert.equal((await store.image(popup.id))?.data, raster.data);
    assert.equal(await store.update(randomUUID(), { title: null, redirectUrl: null, displaySize: "medium", isActive: false }), null);
  } finally { await pg.close(); }
});

test("HTTP popup CRUD, public display, image response, validation and authentication", async () => {
  const { pg, store } = await fixture();
  const app = express();
  app.use(express.json());
  app.use(createSitePopupRouter(store, (req, res, next) => {
    if (req.headers["x-fixture-auth"] !== "yes") return res.status(401).json({ message: "Autenticação necessária" });
    next();
  }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}`;
  const auth = { "x-fixture-auth": "yes" };
  const request = (path: string, options?: RequestInit) => fetch(`${base}${path}`, options);
  const form = async (active = false, url = "") => {
    const data = new FormData();
    data.set("title", "Aviso");
    data.set("isActive", String(active));
    data.set("redirectUrl", url);
    data.set("displaySize", "large");
    data.set("image", new Blob([await image()], { type: "image/png" }), "test.png");
    return data;
  };
  try {
    assert.equal((await request("/api/admin/site-popups")).status, 401);
    assert.equal((await request("/api/admin/site-popups", { method: "POST", body: await form() })).status, 401);
    assert.deepEqual(await (await request("/api/admin/site-popups", { headers: auth })).json(), []);
    assert.equal(await (await request("/api/public/site-popup")).json(), null);
    const invalid = await request("/api/admin/site-popups", { method: "POST", headers: auth, body: await form(true, "javascript:alert(1)") });
    assert.equal(invalid.status, 400);
    assert.equal((await store.list()).length, 0);
    const created = await request("/api/admin/site-popups", { method: "POST", headers: auth, body: await form(true, "https://example.com") });
    assert.equal(created.status, 201, await created.clone().text());
    const row = await created.json();
    const active = await (await request("/api/public/site-popup")).json();
    assert.equal(active.id, row.id);
    assert.equal(active.redirectUrl, "https://example.com");
    assert.equal(active.displaySize, "large");
    assert.equal(active.imageData, undefined);
    const asset = await request(active.imageUrl);
    assert.equal(asset.headers.get("content-type"), "image/png");
    assert.equal(asset.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(Buffer.from(await asset.arrayBuffer()), await image());
    for (const method of ["PUT", "PATCH", "DELETE"]) {
      const path = `/api/admin/site-popups/${row.id}${method === "PATCH" ? "/activation" : ""}`;
      assert.equal((await request(path, { method })).status, 401);
    }
    const edit = new FormData();
    edit.set("title", "Atualizado"); edit.set("redirectUrl", ""); edit.set("displaySize", "small"); edit.set("isActive", "true");
    const edited = await request(`/api/admin/site-popups/${row.id}`, { method: "PUT", headers: auth, body: edit });
    assert.equal(edited.status, 200);
    const editedRow = await edited.json();
    assert.equal(editedRow.redirectUrl, null);
    assert.equal(editedRow.displaySize, "small");
    const replacement = await form(true);
    replacement.set("image", new Blob([await sharp(await image()).webp().toBuffer()], { type: "image/webp" }), "updated.webp");
    assert.equal((await request(`/api/admin/site-popups/${row.id}`, { method: "PUT", headers: auth, body: replacement })).status, 200);
    assert.equal((await request(`/api/public/site-popups/${row.id}/image`)).headers.get("content-type"), "image/webp");
    assert.equal((await request(`/api/admin/site-popups/${row.id}/activation`, {
      method: "PATCH", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ isActive: false }),
    })).status, 200);
    assert.equal(await (await request("/api/public/site-popup")).json(), null);
    assert.equal((await request(`/api/admin/site-popups/${row.id}`, { method: "DELETE", headers: auth })).status, 204);
    assert.equal((await request(`/api/admin/site-popups/${row.id}`, { method: "DELETE", headers: auth })).status, 404);
    assert.equal((await request(`/api/public/site-popups/${row.id}/image`)).status, 404);
    assert.equal((await request("/api/public/site-popups/not-an-id/image")).status, 400);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pg.close();
  }
});