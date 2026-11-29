import assert from "node:assert/strict";
import { test } from "node:test";
import { CloudflareR2DocumentFiles, DocumentR2Error, validateDocumentUpload } from "./r2Files";
import { MAX_LEGISLATIVE_FILE_BYTES } from "@shared/legislativeFileLimits";

const config = () => ({ accountId: "a".repeat(32), bucket: "camara-teste" });
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

test("Cloudflare R2 armazena e recupera documentos no namespace mensal sem expor credenciais", async () => {
  const contents = Buffer.from("%PDF-1.7\narquivo de teste");
  const calls: Array<{ path: string; method: string }> = [];
  const files = new CloudflareR2DocumentFiles(config, async (path, options) => {
    calls.push({ path, method: options.method });
    assert.ok(path.startsWith(`/v4/accounts/${config().accountId}/r2/buckets/${config().bucket}/objects/documents/2026/10/`));
    assert.ok(!path.includes("%2F"));
    if (options.method === "PUT") {
      assert.deepEqual(options.body, contents);
      assert.equal(options.headers?.["Content-Type"], "application/pdf");
      assert.equal(options.headers?.Authorization, undefined);
      const key = path.split("/objects/")[1];
      return json({ success: true, result: { key, size: contents.length } });
    }
    return new Response(contents);
  });

  const objectPath = await files.save(contents, "application/pdf", new Date("2026-10-25T12:00:00Z"));
  assert.match(objectPath, new RegExp(`^r2/${config().accountId}/${config().bucket}/documents/2026/10/[0-9a-f-]{36}$`));
  assert.equal(files.validatePath(objectPath), objectPath);
  assert.deepEqual(await files.open(objectPath), contents);
  assert.deepEqual(calls.map(({ method }) => method), ["PUT", "GET"]);
});

test("Cloudflare R2 rejeita caminhos de outros buckets e arquivos incompatíveis", async () => {
  const files = new CloudflareR2DocumentFiles(config, async () => json({}));
  await assert.rejects(files.open("r2/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/other/documents/2026/10/00000000-0000-0000-0000-000000000000"), DocumentR2Error);
  assert.throws(() => validateDocumentUpload({ originalname: "arquivo.pdf", buffer: Buffer.from("não é PDF") } as Express.Multer.File), /não corresponde/);
  assert.throws(() => validateDocumentUpload({ originalname: "arquivo.exe", buffer: Buffer.from("x") } as Express.Multer.File), /Envie um arquivo PDF/);
});

test("documentos e atividades legislativas aceitam limite de 300 MB sem ampliar o padrão de outros módulos", async () => {
  assert.equal(MAX_LEGISLATIVE_FILE_BYTES, 300 * 1024 * 1024);
  const contents = Buffer.from("%PDF-1.7\narquivo de teste");
  assert.doesNotThrow(() => validateDocumentUpload(
    { originalname: "anexo.pdf", buffer: contents }, MAX_LEGISLATIVE_FILE_BYTES,
  ));
  assert.throws(() => validateDocumentUpload(
    { originalname: "anexo.pdf", buffer: contents }, contents.length - 1,
  ), /MB/);

  const files = new CloudflareR2DocumentFiles(config, async (_path, options) => {
    if (options.method === "GET") return new Response(contents);
    throw new Error("A gravação acima do limite informado não deve acessar o R2.");
  });
  await assert.rejects(
    files.save(contents, "application/pdf", new Date("2026-10-25T12:00:00Z"), contents.length - 1),
    /MB/,
  );
});

test("Cloudflare R2 devolve erros claros e limita o tamanho dos arquivos", async () => {
  const denied = new CloudflareR2DocumentFiles(config, async () => json({}, 403));
  const path = `r2/${config().accountId}/${config().bucket}/documents/2026/10/00000000-0000-0000-0000-000000000000`;
  await assert.rejects(denied.open(path), /recusou o acesso/);

  const oversized = new CloudflareR2DocumentFiles(config, async () => new Response("x", {
    headers: { "Content-Length": String(20 * 1024 * 1024 + 1) },
  }));
  await assert.rejects(oversized.open(path), /ultrapassa o tamanho permitido/);
});
