import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { CloudflareR2ProcurementFiles } from "./r2Files";
import { CloudProcurementFiles, type ProcurementFiles } from "./files";
import { MAX_PROCUREMENT_FILE_BYTES } from "../../shared/procurement";

const config = () => ({ accountId: "a".repeat(32), bucket: "camara-teste" });
const id = randomUUID();
const context = { year: 2026, administrativeProcess: "01/2026" };
const objectPath = `r2/${config().accountId}/${config().bucket}/procurement-attachments/${id}`;
const organizedPath = `r2/${config().accountId}/${config().bucket}/procurement-attachments/2026/01/${id}`;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
async function bytes(stream: AsyncIterable<Uint8Array>) {
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

test("R2 preserva bytes binários, namespace e tipo do arquivo sem expor credenciais", async () => {
  const original = Buffer.from([0, 128, 255, 10, 13]);
  const calls: { path: string; method: string }[] = [];
  const files = new CloudflareR2ProcurementFiles(config, async (path, options) => {
    calls.push({ path, method: options.method });
    assert.ok(path.endsWith(`objects/procurement-attachments/2026/01/${id}`));
    assert.ok(!path.includes("%2F"));
    if (options.method === "PUT") {
      assert.deepEqual(options.body, original);
      assert.equal(options.headers?.["Content-Type"], "application/pdf");
      assert.ok(!options.headers?.Authorization);
      return json({ success: true, result: { key: `procurement-attachments/2026/01/${id}`, size: String(original.length) } });
    }
    if (options.method === "GET") return new Response(Uint8Array.from(original));
    return json({ success: true });
  });
  assert.equal(await files.save(id, original, "application/pdf", context), organizedPath);
  assert.deepEqual(await bytes(await files.open(organizedPath)), original);
  await files.remove(organizedPath);
  assert.deepEqual(calls.map(c => c.method), ["PUT", "GET", "DELETE"]);
});

test("R2 rejeita caminhos externos, outros buckets e identificadores inválidos", async () => {
  let requests = 0;
  const files = new CloudflareR2ProcurementFiles(config, async () => { requests++; return json({}); });
  for (const path of ["../../arquivo", objectPath.replace("camara-teste", "outro-bucket"), `${objectPath}/../segredo`, objectPath.replace("procurement-attachments/", "outro-modulo/")]) {
    await assert.rejects(files.open(path), /Caminho de documento/);
    await assert.rejects(files.remove(path), /Caminho de documento/);
  }
  await assert.rejects(files.save("../arquivo", Buffer.from("x"), "application/pdf", context), /Identificador/);
  await assert.rejects(files.save(id, Buffer.alloc(0), "application/pdf", context), /20 MB/);
  assert.equal(requests, 0);
});

test("R2 não confirma upload truncado e limpa somente o novo objeto", async () => {
  const methods: string[] = [];
  const files = new CloudflareR2ProcurementFiles(config, async (_path, { method }) => {
    methods.push(method);
    return method === "PUT"
      ? json({ success: true, result: { key: `procurement-attachments/2026/01/${id}`, size: "1" } })
      : json({ success: true });
  });
  await assert.rejects(files.save(id, Buffer.from("arquivo"), "application/pdf", context), /gravação integral/);
  assert.deepEqual(methods, ["PUT", "DELETE"]);
});

test("R2 retorna erros claros para acesso recusado, limite e arquivo inexistente", async () => {
  for (const [status, expected] of [[403, /verificar a conexão/], [429, /temporariamente ocupado/], [404, /Arquivo não encontrado/], [500, /operação no Cloudflare/]] as const) {
    const files = new CloudflareR2ProcurementFiles(config, async () => json({ error: "detalhe interno não publicado" }, status));
    await assert.rejects(files.open(objectPath), expected);
  }
  const disconnected = new CloudflareR2ProcurementFiles(config, async () => { throw new Error("internal transport detail"); });
  await assert.rejects(disconnected.open(objectPath), /Não foi possível conectar/);
});

test("R2 limita downloads e cancela a leitura ao desconectar o cliente", async () => {
  let cancelled = false;
  const early = new CloudflareR2ProcurementFiles(config, async () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array([1, 2, 3])); },
    cancel() { cancelled = true; },
  })));
  const iterator = (await early.open(objectPath))[Symbol.asyncIterator]();
  await iterator.next();
  await iterator.return?.();
  assert.equal(cancelled, true);
  const tooLarge = new CloudflareR2ProcurementFiles(config, async () => new Response("x", {
    headers: { "Content-Length": String(MAX_PROCUREMENT_FILE_BYTES + 1) },
  }));
  await assert.rejects(tooLarge.open(objectPath), /tamanho permitido/);
  const unannouncedSize = new CloudflareR2ProcurementFiles(config, async () =>
    new Response(new Uint8Array(MAX_PROCUREMENT_FILE_BYTES + 1)));
  await assert.rejects(bytes(await unannouncedSize.open(objectPath)), /tamanho permitido/);
});

test("R2 permite limpeza idempotente e exige confirmação de exclusão", async () => {
  const absent = new CloudflareR2ProcurementFiles(config, async () => json({}, 404));
  await absent.remove(objectPath);
  const denied = new CloudflareR2ProcurementFiles(config, async () => json({ success: false }));
  await assert.rejects(denied.remove(objectPath), /não confirmou a limpeza/);
});

test("Seleção explícita de storage preserva arquivos antigos e não faz fallback silencioso", async () => {
  const operations: string[] = [];
  const provider = (name: string): ProcurementFiles => ({
    async save() { operations.push(`${name}:save`); return `${name}/arquivo`; },
    async open() { operations.push(`${name}:open`); return (async function* () { yield new Uint8Array([1]); })(); },
    async remove() { operations.push(`${name}:remove`); },
  });
  const files = new CloudProcurementFiles(provider("r2"), provider("app"), () => "r2");
  await files.save(id, Buffer.from("x"), "application/pdf", context);
  await files.open(objectPath);
  await files.open("bucket/legacy/procurement-attachments/arquivo");
  await files.remove(objectPath);
  assert.deepEqual(operations, ["r2:save", "r2:open", "app:open", "r2:remove"]);
  const invalid = new CloudProcurementFiles(provider("r2"), provider("app"), () => "invalid");
  assert.throws(() => invalid.save(id, Buffer.from("x"), "application/pdf", context), /provedor/);
});
