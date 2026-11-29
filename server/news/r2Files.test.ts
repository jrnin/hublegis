import assert from "node:assert/strict";
import { test } from "node:test";
import { CloudflareR2NewsFiles, NewsR2Error } from "./r2Files";

const config = () => ({ accountId: "a".repeat(32), bucket: "camara-teste" });
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

test("mídias de notícia são enviadas e servidas por uma URL pública controlada", async () => {
  const contents = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2]);
  const calls: Array<{ path: string; method: string }> = [];
  const files = new CloudflareR2NewsFiles(config, async (path, options) => {
    calls.push({ path, method: options.method });
    assert.ok(path.startsWith(`/v4/accounts/${config().accountId}/r2/buckets/${config().bucket}/objects/news-media/2026/10/`));
    assert.ok(!path.includes("%2F"));
    assert.equal(options.headers?.Authorization, undefined);
    if (options.method === "PUT") {
      assert.deepEqual(options.body, contents);
      assert.equal(options.headers?.["Content-Type"], "image/png");
      const key = path.split("/objects/")[1];
      return json({ success: true, result: { key, size: contents.length } });
    }
    return new Response(contents, { headers: { "Content-Type": "image/png" } });
  });

  const url = await files.save(contents, "image/png", new Date("2026-10-25T12:00:00Z"));
  assert.match(url, /^\/api\/public\/news-media\/2026\/10\/[0-9a-f-]{36}$/);
  assert.equal(files.validatePublicUrl(url), url);
  assert.deepEqual(await files.open(url), { data: contents, mimeType: "image/png" });
  assert.deepEqual(calls.map(({ method }) => method), ["PUT", "GET"]);
});

test("mídias de notícia rejeitam caminhos, tipos e tamanhos inválidos", async () => {
  let requests = 0;
  const files = new CloudflareR2NewsFiles(config, async () => { requests++; return json({}); });
  assert.throws(() => files.validatePublicUrl("/api/public/news-media/2026/13/00000000-0000-4000-8000-000000000000"), NewsR2Error);
  assert.throws(() => files.validatePublicUrl("https://example.com/image.png"), NewsR2Error);
  await assert.rejects(files.save(Buffer.from("x"), "text/html"), /não permitido/);
  assert.equal(requests, 0);
});

test("mídias de notícia expõem falhas temporárias de permissão de forma segura", async () => {
  const files = new CloudflareR2NewsFiles(config, async () => json({}, 403));
  await assert.rejects(
    files.open("/api/public/news-media/2026/10/00000000-0000-4000-8000-000000000000"),
    /recusou o acesso/,
  );
});
