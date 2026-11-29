import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runtimeMode, assertMaintenance, assertDatabaseConnection, assertDevelopmentDatabase } from "./policy";
import { memoryR2Configuration, memoryR2Request, memoryFile } from "./memoryStorage";
import { CloudflareR2NewsFiles } from "../news/r2Files";
import { CloudflareR2ProcurementFiles } from "../procurement/r2Files";
import { ResendContractDelivery, startContractNotices } from "../procurement/notices";
import { sendEmail } from "../sendgrid";
import { objectStorageClient, ObjectStorageService } from "../objectStorage";
import { randomUUID } from "node:crypto";

test("safe default, invalid and contradictory configurations fail closed", () => {
  assert.equal(runtimeMode({}), "development");
  assert.throws(() => runtimeMode({ APP_RUNTIME_MODE: "invalid" }));
  assert.throws(() => runtimeMode({ NODE_ENV: "production" }));
  assert.throws(() => runtimeMode({ APP_RUNTIME_MODE: "production", NODE_ENV: "production" }));
  assert.throws(() => runtimeMode({ REPLIT_DEPLOYMENT: "1" }));
  assert.equal(runtimeMode({ APP_RUNTIME_MODE: "production", NODE_ENV: "production", REPLIT_DEPLOYMENT: "1" }), "production");
});

test("database and maintenance require explicit target and authorization", () => {
  const env = { DEV_DATABASE_HOST: "synthetic.invalid", DEV_DATABASE_NAME: "synthetic" };
  assert.throws(() => assertDatabaseConnection("postgres://synthetic.invalid/synthetic", {}));
  assert.throws(() => assertDatabaseConnection("postgres://other.invalid/synthetic", env));
  assert.throws(() => assertDatabaseConnection("postgres://synthetic.invalid/other", env));
  assert.doesNotThrow(() => assertDatabaseConnection("postgres://synthetic.invalid/synthetic", env));
  assert.doesNotThrow(() => assertDatabaseConnection("postgres://runtime.invalid/synthetic", { PGHOST: "runtime.invalid", DEV_DATABASE_NAME: "synthetic" }));
  assert.throws(() => assertDatabaseConnection("postgres://unexpected.invalid/synthetic", { PGHOST: "runtime.invalid", DEV_DATABASE_NAME: "synthetic" }));
  assert.throws(() => assertDevelopmentDatabase("other", env));
  assert.doesNotThrow(() => assertDevelopmentDatabase("synthetic", env));
  assert.throws(() => assertMaintenance(env));
  assert.doesNotThrow(() => assertMaintenance({ ...env, ALLOW_DEV_SCHEMA_CHANGES: "explicit" }));
});

test("R2 simulation round trips only synthetic paths, no remote fallback", async () => {
  const { accountId, bucket } = memoryR2Configuration();
  const path = `/v4/accounts/${accountId}/r2/buckets/${bucket}/objects/test`;
  assert.equal((await memoryR2Request(path, { method: "PUT", body: Buffer.from("synthetic") })).status, 200);
  assert.equal(await (await memoryR2Request(path, { method: "GET" })).text(), "synthetic");
  await assert.rejects(memoryR2Request(path.replace(bucket, "camaraurania"), { method: "PUT" }));
  await memoryR2Request(path, { method: "DELETE" });
  assert.equal((await memoryR2Request(path, { method: "GET" })).status, 404);
});

test("memory file supports ACL metadata and bounded writes", async () => {
  const file = memoryFile("synthetic-test");
  await file.save(Buffer.from("test"), { metadata: { contentType: "text/plain" } });
  await file.setMetadata({ metadata: { acl: "synthetic" } });
  assert.equal((await file.getMetadata())[0].contentType, "text/plain");
  assert.equal((await file.download())[0].toString(), "test");
  await assert.rejects(file.save(Buffer.alloc(101 * 1024 * 1024)), /100 MB/);
  await file.delete();
});

test("default storage and email adapters operate without credentials or network", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("NETWORK_FORBIDDEN"); };
  try {
    const news = new CloudflareR2NewsFiles();
    const saved = await news.save(Buffer.from("synthetic"), "image/png");
    assert.ok(saved);
    const files = new CloudflareR2ProcurementFiles();
    const path = await files.save(randomUUID(), Buffer.from("synthetic"), "application/pdf", { year: 2026, administrativeProcess: "TEST" });
    assert.ok(path.includes("development-simulated"));
    const chunks: Uint8Array[] = [];
    for await (const chunk of await files.open(path)) chunks.push(chunk);
    assert.equal(Buffer.concat(chunks).toString(), "synthetic");
    await files.remove(path);
    await assert.rejects(files.open(path.replace("development-simulated", "camaraurania")));
    assert.throws(() => objectStorageClient.bucket("camaraurania"));
    const appFile = objectStorageClient.bucket("development-simulated").file("synthetic");
    await appFile.save(Buffer.from("test"));
    assert.equal((await appFile.download())[0].toString(), "test");
    await appFile.delete();
    const objects = new ObjectStorageService();
    const upload = await objects.getObjectEntityUploadURL();
    assert.ok(upload.startsWith("/api/development-storage/"));
    assert.ok(objects.normalizeObjectEntityPath(upload).startsWith("/objects/uploads/"));
    const delivery = new ResendContractDelivery();
    const id = await delivery.send({ from: "test@example.invalid", to: ["test@example.invalid"], subject: "synthetic", text: "synthetic" }, "test");
    assert.equal(id, "simulated-test");
    assert.equal(await delivery.status(id), "sent");
    await assert.rejects(delivery.status("real-id"));
    assert.equal(await sendEmail({ to: "test@example.invalid", subject: "synthetic" }), true);
    const stop = startContractNotices({ run() { throw new Error("Scheduler must not run"); } } as any);
    stop();
  } finally { globalThis.fetch = originalFetch; }
});

test("startup no longer calls legacy mutation routines; only one session owner", async () => {
  const index = await readFile("server/index.ts", "utf8");
  const startup = index.slice(index.indexOf("(async () => {"));
  for (const name of ["setupRootUser", "importSurveyFromCode", "fixNullDocumentDates", "fixSequences"])
    assert.ok(!startup.includes(`await ${name}(`), name);
  const routes = await readFile("server/routes.ts", "utf8");
  assert.ok(!routes.includes("app.use(session("));
  assert.ok(!routes.includes("await initializeActivityDocumentSettings("));
  for (const path of ["news", "siteMenus", "sitePopups", "procurement"]) {
    const source = await readFile(`server/${path}/routes.ts`, "utf8");
    const registration = source.slice(source.indexOf("export async function register"));
    assert.ok(!registration.includes('readFile("migrations/'), path);
    assert.ok(!registration.includes("await repository.initialize("), path);
    assert.ok(!registration.includes("await ensure"), path);
  }
});
