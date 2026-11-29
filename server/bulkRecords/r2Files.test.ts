import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CloudflareR2BulkFiles, BulkR2Error } from "./r2Files";
import { bulkLimits } from "@shared/bulkRecords";

const config = () => ({ accountId: "a".repeat(32), bucket: "camara-teste" });
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const batchId = "11111111-1111-4111-8111-111111111111";
const attemptId = "22222222-2222-4222-8222-222222222222";

test("cadastro em massa permite arquivo individual de até 300 MB e limita o lote a 300 MB", () => {
  assert.equal(bulkLimits.fileBytes, 300 * 1024 * 1024);
  assert.equal(bulkLimits.totalBytes, 300 * 1024 * 1024);
});

test("lotes gravam e recuperam arquivos no namespace privado do R2", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "bulk-r2-test-"));
  const filePath = path.join(directory, "fixture.pdf");
  const contents = Buffer.from("%PDF-1.7\narquivo de teste");
  await writeFile(filePath, contents);
  const calls: Array<{ path: string; method: string }> = [];
  const files = new CloudflareR2BulkFiles(config, async (requestPath, options) => {
    calls.push({ path: requestPath, method: options.method });
    assert.ok(requestPath.startsWith(`/v4/accounts/${config().accountId}/r2/buckets/${config().bucket}/objects/bulk-records/activity/`));
    assert.ok(!requestPath.includes("%2F"));
    assert.equal(options.headers?.Authorization, undefined);
    if (options.method === "PUT") {
      assert.deepEqual(options.body, contents);
      assert.equal(options.headers?.["Content-Type"], "application/pdf");
      const key = requestPath.split("/objects/")[1];
      return json({ success: true, result: { key, size: contents.length } });
    }
    if (options.method === "DELETE") return json({ success: true });
    return new Response(contents);
  });
  try {
    const prefix = files.prefix("activity", "staff", batchId);
    const objectPath = `${prefix}${attemptId}/00-${"b".repeat(64)}`;
    await files.put({ path: filePath, name: "fixture.pdf", mime: "application/pdf" }, objectPath, "staff", "activity");
    assert.deepEqual(await files.open(objectPath), contents);
    await files.remove(objectPath);
    assert.deepEqual(calls.map(({ method }) => method), ["PUT", "GET", "DELETE"]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("lotes rejeitam caminhos, módulos e proprietários fora do lote", async () => {
  let requests = 0;
  const files = new CloudflareR2BulkFiles(config, async () => { requests++; return json({}); });
  const prefix = files.prefix("document", "staff", batchId);
  const objectPath = `${prefix}${attemptId}/00-${"b".repeat(64)}`;
  await assert.rejects(
    files.put({ path: "/tmp/not-read.pdf", name: "x.pdf", mime: "application/pdf" }, objectPath, "other", "document"),
    BulkR2Error,
  );
  await assert.rejects(files.open(objectPath.replace("camara-teste", "outro-bucket")), BulkR2Error);
  await assert.rejects(files.open(objectPath.replace(`00-${"b".repeat(64)}`, "invalid-fingerprint")), BulkR2Error);
  assert.equal(requests, 0);
});

test("erros de permissão do R2 são reportados como falha temporária", async () => {
  const files = new CloudflareR2BulkFiles(config, async () => json({}, 403));
  const objectPath = `${files.prefix("activity", "staff", batchId)}${attemptId}/00-${"b".repeat(64)}`;
  await assert.rejects(files.open(objectPath), /recusou o acesso/);
});
