import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { storage } from "../server/storage";
import { neonSql } from "../server/db";
import { getNewsLinkOptions, getPublicNewsLinks, getCouncilorNews, validateNewsLinks } from "../server/news/links";
import { registerNewsEditorRoutes } from "../server/news/routes";
import { ObjectStorageService, objectStorageClient } from "../server/objectStorage";

if (process.env.NODE_ENV === "production") throw new Error("Development-only verification.");
const slug = `verification-news-${randomUUID()}`;
const app = express();
await registerNewsEditorRoutes(app, (req, res, next) => {
  if (req.headers["x-fixture-auth"] !== "allowed") { res.sendStatus(401); return; }
  next();
});
const server = app.listen(0, "127.0.0.1");
await new Promise<void>(resolve => server.on("listening", resolve));
const address = server.address();
if (!address || typeof address === "string") throw new Error("Test server failed.");
const base = `http://127.0.0.1:${address.port}`;
const createdMedia: string[] = [];
try {
  const options = await getNewsLinkOptions();
  const people = options.councilors as Array<{ id: string }>;
  const events = options.events as Array<{ id: number }>;
  assert.ok(Array.isArray(await storage.getAllNewsCategories()));
  await validateNewsLinks({ councilorIds: people.slice(0, 2).map(p => p.id), eventId: events[0]?.id ?? null });
  const [author] = await neonSql("SELECT id FROM users ORDER BY id LIMIT 1");
  assert.ok(author?.id, "A development author is required");
  const article = await storage.createNewsArticle({
    title: "Verificação temporária de vínculos", slug, excerpt: "Registro de teste removido ao final.",
    content: "<p>Corpo da notícia</p>", authorId: author.id, status: "draft", featured: true,
    councilorIds: people.slice(0, 2).map(p => p.id), eventId: events[0]?.id ?? null,
  });
  assert.ok(article?.id, "Creation must return the persisted article");
  const read = await storage.getNewsArticle(article.id);
  assert.deepEqual(read?.councilorIds, people.slice(0, 2).map(p => p.id));
  assert.ok(read?.createdAt instanceof Date && Number.isFinite(read.createdAt.getTime()));
  assert.equal(Object.keys(read?.author || {}).some(key => /password|token|email/i.test(key)), false);
  assert.equal((await getPublicNewsLinks(article.id)).available, false);
  await storage.updateNewsArticle(article.id, { status: "published" });
  assert.equal((await getPublicNewsLinks(article.id)).available, true);
  if (people[0]) assert.ok((await getCouncilorNews(people[0].id)).some((row: any) => row.id === article.id));
  await storage.updateNewsArticle(article.id, { councilorIds: [], eventId: null });
  const cleared = await storage.getNewsArticle(article.id);
  assert.deepEqual(cleared?.councilorIds, []);
  assert.equal(cleared?.eventId, null);

  assert.equal((await fetch(`${base}/api/news-link-options`)).status, 401);
  for (const kind of ["document", "gallery"] as const) {
    const form = new FormData();
    form.append("kind", kind);
    const contents = kind === "document" ? Buffer.from("%PDF-1.4\n%%EOF\n") :
      Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=", "base64");
    form.append("files", new Blob([contents]), kind === "document" ? "teste.pdf" : "teste.png");
    const response = await fetch(`${base}/api/news/media`, {
      method: "POST", headers: { "x-fixture-auth": "allowed" }, body: form,
    });
    assert.equal(response.status, 201, await response.text().then(text => {
      if (response.status !== 201) return text;
      const result = JSON.parse(text);
      createdMedia.push(...result.files.map((file: any) => file.url));
      return "Media uploaded";
    }));
  }
  for (const url of createdMedia) {
    const response = await fetch(`https://${process.env.REPLIT_DEV_DOMAIN}${url}`);
    assert.equal(response.status, 200, "Public media must be retrievable");
  }
  console.log("PASS: real development create/read/update/clear, publication isolation, auth and document/gallery storage.");
} finally {
  await neonSql(`WITH removed AS (DELETE FROM news_articles WHERE slug=$1 RETURNING id)
    SELECT count(*)::text AS removed FROM removed`, [slug]);
  const publicPath = new ObjectStorageService().getPublicObjectSearchPaths()[0];
  const [bucket, ...prefix] = publicPath.replace(/^\/+/, "").split("/");
  await Promise.all(createdMedia.map(url => objectStorageClient.bucket(bucket)
    .file([...prefix, url.replace("/public-objects/", "")].join("/")).delete()));
  await new Promise<void>(resolve => server.close(() => resolve()));
}
