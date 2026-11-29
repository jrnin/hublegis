import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { readFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import express from "express";
import type { Server } from "node:http";
import type { PublicReceipt, PublicSubmission, PublicSubmissionInput } from "@shared/ouvidoriaPublic";
import { PublicRepository, type PublicSql } from "./publicRepository";
import { installPublicBodyGuard, createPublicRouter, lookupNotFound } from "./publicHttp";
import { parseSubmission, persistedDeadlineDisplay } from "./publicValidation";
import { generatePublicProtocol, hashAccessKey, calculateBaseDeadline } from "./domain";
import { blankForm, makeSubmission, escapeHtml, selectType } from "../../client/src/public/ouvidoria/types";
import { createPublicSqlAdapter } from "./publicSqlAdapter";
import type { PublicAttachmentStorage } from "./publicAttachmentStorage";

// Real PostgreSQL SQL/PLpgSQL in memory. Never connects to DATABASE_URL.
const pg = new PGlite();
const runner: PublicSql = {
  async query<T extends Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
    return (await pg.query<T>(text, params)).rows;
  },
};
const fakeAttachmentStorage: PublicAttachmentStorage = {
  isConfigured: () => true,
  async stageValidated(input) {
    const id = randomUUID();
    return {
      id, privateObjectKey: `test-bucket/.private/ouvidoria-attachments/${id}`,
      originalName: input.originalName, verifiedMimeType: input.declaredMimeType,
      byteLength: input.contents.byteLength,
      sha256: createHash("sha256").update(input.contents).digest("hex"),
      temporaryOwnerHash: input.temporaryOwnerHash,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    };
  },
  async openForManifestation() { return []; },
  async discardStaged() {},
};
const repository = new PublicRepository(runner, fakeAttachmentStorage);
let data: PublicSubmissionInput;
let esicTypeId: string;
let otherSubject: string;
let categoryId: string;
let receipt: PublicReceipt;
let server: Server;
let base: string;
const counts = async () => {
  const tables = ["manifestations", "manifestants", "access_keys", "priority_requests", "timeline_events", "audit_events"];
  return Promise.all(tables.map(async (name) =>
    (await pg.query<{ n: number }>(`SELECT count(*)::int AS n FROM ouvidoria_${name}`)).rows[0].n));
};
const post = async (path: string, payload: unknown) => {
  const response = await fetch(`${base}/api/public${path}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  return { response, body: await response.json() };
};
async function directCreate(payload: PublicSubmissionInput, protocol = generatePublicProtocol(payload.domain, 2026)) {
  const normalized = parseSubmission(payload);
  const opened = new Date("2026-10-02T18:00:00.000Z");
  const rule = (await pg.query<{ id: string; initial_days: number }>(
    "SELECT id,initial_days FROM ouvidoria_deadline_rules WHERE domain=$1 ORDER BY version DESC LIMIT 1", [payload.domain])).rows[0];
  const due = calculateBaseDeadline(opened, rule.initial_days).legalDueAt;
  return pg.query(`SELECT ouvidoria_register_manifestation($1::jsonb,$2::varchar,$3::varchar,$4::uuid,
    $5::timestamp,$6::timestamp,$7::uuid)`, [
    JSON.stringify(normalized), protocol, hashAccessKey("test-only-not-a-real-citizen-secret"), rule.id,
    opened.toISOString(), due.toISOString(), randomUUID(),
  ]);
}

before(async () => {
  await pg.exec("CREATE TABLE users(id varchar PRIMARY KEY); INSERT INTO users VALUES ('existing-legislative-user');");
  await pg.exec(await readFile("migrations/0001_ouvidoria_esic_foundation.sql", "utf8"));
  await pg.exec(await readFile("migrations/0002_ouvidoria_citizen_portal.sql", "utf8"));
  await pg.exec(await readFile("migrations/0003_ouvidoria_private_attachments.sql", "utf8"));
  await pg.exec(await readFile("migrations/0005_ouvidoria_attachment_association.sql", "utf8"));
  await pg.exec(await readFile("migrations/0006_ouvidoria_simplified_workflow.sql", "utf8"));
  const config = await repository.config();
  const typeId = config.types.find((t) => t.code === "DENUNCIA")!.id;
  esicTypeId = config.types.find((t) => t.domain === "ESIC")!.id;
  const unitId = randomUUID(), subjectId = randomUUID();
  otherSubject = randomUUID(); categoryId = randomUUID();
  await pg.query("INSERT INTO ouvidoria_administrative_units(id,code,name) VALUES($1,'TEST','Unidade de teste')", [unitId]);
  await pg.query("INSERT INTO ouvidoria_subjects(id,code,name) VALUES($1,'TEST','Assunto de teste'),($2,'OTHER','Outro assunto')", [subjectId, otherSubject]);
  await pg.query("INSERT INTO ouvidoria_unit_subjects(unit_id,subject_id) VALUES($1,$2)", [unitId, subjectId]);
  await pg.query("INSERT INTO ouvidoria_categories(id,code,name) VALUES($1,'TEST','Categoria de teste')", [categoryId]);
  await pg.query("INSERT INTO ouvidoria_subject_categories(subject_id,category_id) VALUES($1,$2)", [subjectId, categoryId]);
  await pg.exec(`INSERT INTO ouvidoria_deadline_rules(domain,version,initial_days,effective_from,justification)
    VALUES ('OUVIDORIA',1,30,'2020-01-01','Regra apenas de teste'),('ESIC',1,20,'2020-01-01','Regra apenas de teste');`);
  data = {
    domain: "OUVIDORIA", typeId, unitId, subjectId, categoryId,
    identificationMode: "IDENTIFIED", privacyAcknowledged: true,
    identity: { name: "Pessoa de teste", email: "teste@example.invalid", emailConfirmation: "teste@example.invalid" },
    description: "Descrição de teste suficientemente detalhada.",
    priorityEligibility: { age60Plus: false, hasDisability: false },
  };
  const app = express();
  installPublicBodyGuard(app);
  app.use(express.json());
  app.use("/api/public", createPublicRouter(repository, "isolated-test-secret", fakeAttachmentStorage));
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  base = `http://127.0.0.1:${address.port}`;
});
after(async () => { if (server) await new Promise<void>((resolve) => server.close(() => resolve())); await pg.close(); });

test("migrations preserve existing users and seed states/types", async () => {
  assert.equal((await pg.query("SELECT * FROM users")).rows.length, 1);
  const config = await repository.config();
  assert.equal(config.types.length, 7);
  assert.ok(config.types.every((t) => t.registrationAvailable));
  assert.equal(config.attachments.enabled, true);
  assert.deepEqual(config.attachments.enabledDomains, ["OUVIDORIA"]);
  assert.equal((await pg.query("SELECT * FROM ouvidoria_workflow_states")).rows.length, 6);
  assert.equal((await pg.query("SELECT * FROM ouvidoria_workflow_transitions")).rows.length, 12);
});
test("public configuration and destinations only expose allowlisted active references", async () => {
  const config = await repository.config();
  assert.deepEqual(Object.keys(config.types[0]).sort(), ["id","domain","code","label","allowsAnonymous","requiresIdentity","registrationAvailable"].sort());
  assert.deepEqual((await repository.subjects(data.unitId)).map((s) => s.id), [data.subjectId]);
  assert.equal((await repository.subjects(data.unitId))[0].categories[0].id, categoryId);
});
test("identified creation is atomic with a protocol-only receipt, deadline, timeline and audit", async () => {
  const result = await post("/manifestations", data);
  assert.equal(result.response.status, 201);
  assert.equal(result.response.headers.get("cache-control"), "no-store");
  receipt = result.body;
  assert.ok(!("accessKey" in receipt));
  assert.match(receipt.protocol, /^OUV-\d{4}-[A-Z2-9]{6}$/);
  const { rows } = await pg.query<{ id: string; key_hash: string; initial_days: number }>(`
    SELECT m.id,k.key_hash,(m.deadline_rule_snapshot->>'initialDays')::int AS initial_days
    FROM ouvidoria_manifestations m JOIN ouvidoria_access_keys k ON k.manifestation_id=m.id WHERE m.protocol=$1`, [receipt.protocol]);
  assert.match(rows[0].key_hash, /^[a-f0-9]{64}$/); // Legacy atomic function compatibility only.
  assert.equal(rows[0].initial_days, 30);
  const dump = (await pg.query<{ ip_address: string | null; user_agent: string | null }>("SELECT * FROM ouvidoria_audit_events")).rows;
  assert.ok(!JSON.stringify(result.body).includes(rows[0].key_hash));
  assert.ok(dump.every((event) => event.ip_address === null && event.user_agent === null));
  assert.ok(!JSON.stringify(result.body).includes("example.invalid"));
});
test("anonymous creation has no manifestant and never substitutes fake identity", async () => {
  const anonymous = { ...data, identificationMode: "ANONYMOUS" as const, identity: undefined };
  const before = await counts();
  await repository.register(parseSubmission(anonymous), randomUUID());
  const afterCounts = await counts();
  assert.equal(afterCounts[0], before[0] + 1);
  assert.equal(afterCounts[1], before[1]);
});
test("e-SIC requires identity and can register using the shared table", async () => {
  await repository.register(parseSubmission({ ...data, domain: "ESIC", typeId: esicTypeId }), randomUUID());
  assert.throws(() => parseSubmission({ ...data, domain: "ESIC", typeId: esicTypeId, identificationMode: "ANONYMOUS", identity: undefined }));
  await assert.rejects(() => directCreate({ ...data, domain: "ESIC", typeId: esicTypeId, identificationMode: "ANONYMOUS", identity: undefined }));
});
test("priority is requested from eligibility answers and remains private in the citizen receipt", async () => {
  const result = await repository.register(parseSubmission({
    ...data,
    priorityEligibility: { age60Plus: true, hasDisability: false, dateOfBirth: "1950-07-12" },
  }), randomUUID());
  const { rows } = await pg.query<{ status: string; reason: string }>(`SELECT p.status, p.reason FROM ouvidoria_priority_requests p
    JOIN ouvidoria_manifestations m ON m.id=p.manifestation_id WHERE m.protocol=$1`, [result.protocol]);
  assert.equal(rows[0].status, "PRIORITY_REQUESTED");
  assert.match(rows[0].reason, /data de nascimento informada: 12\/07\/1950/);
  assert.equal(JSON.stringify(result).includes("1950"), false);
});
test("database rollback removes all partial writes after a late priority failure", async () => {
  const before = await counts();
  await assert.rejects(() => directCreate({
    ...data,
    priorityEligibility: { age60Plus: true, hasDisability: false, dateOfBirth: "2010-07-12" },
  }));
  assert.deepEqual(await counts(), before);
});
test("protocol uniqueness rejects a collision and keeps existing data intact", async () => {
  const before = await counts();
  const existing = (await pg.query<{ protocol: string }>("SELECT protocol FROM ouvidoria_manifestations WHERE domain='OUVIDORIA' LIMIT 1")).rows[0];
  // Same year/config as the existing protocol.
  await assert.rejects(() => directCreate(data, existing.protocol), (error: unknown) =>
    !!error && typeof error === "object" && "code" in error && error.code === "23505");
  assert.deepEqual(await counts(), before);
});
test("registration retries a protocol collision only, without duplicate child records", async () => {
  let calls = 0;
  const before = await counts();
  const collision: PublicSql = {
    async query<T extends Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
      if (text.includes("SELECT ouvidoria_register_manifestation")) {
        calls++;
        if (calls === 1) params = params.map((p, i) => i === 1 ? receipt.protocol : p);
      }
      return runner.query<T>(text, params);
    },
  };
  await new PublicRepository(collision).register(parseSubmission(data), randomUUID());
  assert.equal(calls, 2);
  assert.equal((await counts())[0], before[0] + 1);
});
test("lookup uses only the protocol and excludes internal events and protected fields", async () => {
  await pg.query(`INSERT INTO ouvidoria_timeline_events(manifestation_id,event_type,public_description)
    SELECT id,'INTERNAL','Nunca público' FROM ouvidoria_manifestations WHERE protocol=$1`, [receipt.protocol]);
  const result = await post("/manifestations/lookup", { protocol: receipt.protocol });
  assert.equal(result.response.status, 200);
  assert.equal(result.body.timeline.length, 1);
  for (const field of ["id","accessKey","keyHash","identity","description","deadlineRuleSnapshot"]) assert.ok(!(field in result.body));
  assert.ok(!JSON.stringify(result.body).includes("Nunca público"));
});
test("missing, malformed and nonexistent protocols give the same safe response", async () => {
  const cases = [
    {},
    { protocol: "' OR 1=1 --" },
    { protocol: "OUV-2026-ZZZZZZ" },
  ];
  for (const payload of cases) {
    const result = await post("/manifestations/lookup", payload);
    assert.equal(result.response.status, 404);
    assert.deepEqual(result.body, { error: { code: "NOT_FOUND", message: lookupNotFound } });
  }
});
test("existing Ouvidoria and e-SIC codes work without any access-key record", async () => {
  for (const payload of [data, { ...data, domain: "ESIC" as const, typeId: esicTypeId }]) {
    // Create using the pre-existing database function and known legacy hash,
    // simulating a receipt issued before protocol-only consultation.
    const protocol = generatePublicProtocol(payload.domain, 2026);
    await directCreate(payload, protocol);
    assert.ok(await repository.lookup(protocol, randomUUID()));
    await pg.query(`DELETE FROM ouvidoria_access_keys WHERE manifestation_id IN
      (SELECT id FROM ouvidoria_manifestations WHERE protocol=$1)`, [protocol]);
    const response = await post("/manifestations/lookup", { protocol: `  ${protocol.toLowerCase()}  ` });
    assert.equal(response.response.status, 200);
    assert.equal(response.body.protocol, protocol);
    assert.equal(response.body.domain, payload.domain);
    assert.ok(!("accessKey" in response.body));
    assert.ok(!JSON.stringify(response.body).includes("example.invalid"));
  }
});
test("private attachments stage, associate atomically, and stay out of public lookup", async () => {
  const form = new FormData();
  form.append("files", new Blob(["%PDF-1.7\nsample\n%%EOF"], { type: "application/pdf" }), "documento.pdf");
  const uploaded = await fetch(`${base}/api/public/manifestations/attachments`, { method: "POST", body: form });
  assert.equal(uploaded.status, 201);
  const { attachments } = await uploaded.json() as { attachments: Array<{ id: string; token: string; name: string }> };
  assert.equal(attachments.length, 1);
  assert.equal(attachments[0].name, "documento.pdf");
  const result = await post("/manifestations", { ...data, attachments });
  assert.equal(result.response.status, 201);
  const row = (await pg.query<{ state: string; manifestation_id: string; upload_token_hash: string | null }>(`
    SELECT a.state,a.manifestation_id,a.upload_token_hash FROM ouvidoria_manifestation_attachments a
    JOIN ouvidoria_manifestations m ON m.id=a.manifestation_id WHERE m.protocol=$1`, [result.body.protocol])).rows[0];
  assert.equal(row.state, "ATTACHED");
  assert.ok(row.manifestation_id);
  assert.equal(row.upload_token_hash, null);
  const lookup = await repository.lookup(result.body.protocol, randomUUID());
  assert.ok(lookup);
  assert.ok(!JSON.stringify(lookup).includes("documento.pdf"));
  assert.ok(!JSON.stringify(lookup).includes("test-bucket"));
});
test("multiple private attachments keep the same manifestation through every association", async () => {
  for (const fileCount of [2, 5]) {
    const attachments: NonNullable<PublicSubmissionInput["attachments"]> = [];
    for (let i = 0; i < fileCount; i++) {
      const token = randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
      const tokenHash = hashAccessKey(token);
      const staged = await fakeAttachmentStorage.stageValidated({
        contents: Buffer.from("%PDF-1.7\nisolated regression\n%%EOF"),
        originalName: `arquivo-${i}.pdf`,
        declaredMimeType: "application/pdf",
        temporaryOwnerHash: tokenHash,
      }, {
        maximumFiles: 5, maximumFileBytes: 5 * 1024 * 1024,
        maximumTotalBytes: 10 * 1024 * 1024,
        allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
      });
      await repository.stageAttachment(staged, tokenHash);
      attachments.push({
        id: staged.id, token, name: staged.originalName,
        mimeType: "application/pdf", byteLength: staged.byteLength,
      });
    }
    const registered = await repository.register(parseSubmission({ ...data, attachments }), randomUUID());
    const rows = (await pg.query<{
      id: string; manifestation_id: string; state: string;
      upload_token_hash: string | null; expires_at: string | null;
    }>(`SELECT a.id,a.manifestation_id,a.state,a.upload_token_hash,a.expires_at
      FROM ouvidoria_manifestation_attachments a
      JOIN ouvidoria_manifestations m ON m.id=a.manifestation_id
      WHERE m.protocol=$1`, [registered.protocol])).rows;
    assert.equal(rows.length, fileCount);
    assert.equal(new Set(rows.map((row) => row.manifestation_id)).size, 1);
    assert.deepEqual(rows.map((row) => row.id).sort(), attachments.map((file) => file.id).sort());
    for (const row of rows) {
      assert.equal(row.state, "ATTACHED");
      assert.equal(row.upload_token_hash, null);
      assert.equal(row.expires_at, null);
    }
    const beforeReplay = await counts();
    await assert.rejects(() => repository.register(parseSubmission({ ...data, attachments }), randomUUID()));
    assert.deepEqual(await counts(), beforeReplay, "replayed claims must not create another manifestation");
  }
});
test("a staged upload token cannot claim another user's attachment", async () => {
  const beforeCount = (await pg.query<{ count: number }>("SELECT count(*)::int AS count FROM ouvidoria_manifestations")).rows[0].count;
  const form = new FormData();
  form.append("files", new Blob(["%PDF-1.7\nsample\n%%EOF"], { type: "application/pdf" }), "documento.pdf");
  const uploaded = await fetch(`${base}/api/public/manifestations/attachments`, { method: "POST", body: form });
  const { attachments } = await uploaded.json() as { attachments: Array<{ id: string; token: string; name: string; mimeType: string; byteLength: number }> };
  const result = await post("/manifestations", {
    ...data, attachments: [{ ...attachments[0], token: `${attachments[0].token}tampered` }],
  });
  assert.equal(result.response.status, 400);
  assert.equal((await pg.query<{ count: number }>("SELECT count(*)::int AS count FROM ouvidoria_manifestations")).rows[0].count, beforeCount);
});
test("staged uploads are removable only with their one-use token", async () => {
  const form = new FormData();
  form.append("files", new Blob(["%PDF-1.7\nsample\n%%EOF"], { type: "application/pdf" }), "documento.pdf");
  const uploaded = await fetch(`${base}/api/public/manifestations/attachments`, { method: "POST", body: form });
  const { attachments } = await uploaded.json() as { attachments: Array<{ id: string; token: string }> };
  const staged = (await pg.query<{ upload_token_hash: string }>(
    "SELECT upload_token_hash FROM ouvidoria_manifestation_attachments WHERE id=$1", [attachments[0].id])).rows[0];
  assert.equal(staged.upload_token_hash, hashAccessKey(attachments[0].token));
  const route = `${base}/api/public/manifestations/attachments/${attachments[0].id}`;
  const denied = await fetch(route, {
    method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: `${attachments[0].token}tampered` }),
  });
  const afterDenied = (await pg.query<{ state: string }>(
    "SELECT state FROM ouvidoria_manifestation_attachments WHERE id=$1", [attachments[0].id])).rows[0];
  assert.equal(afterDenied?.state, "STAGED", "invalid token must not delete the staged row");
  assert.equal(denied.status, 404);
  assert.match(denied.headers.get("content-type") ?? "", /application\/json/);
  const removed = await fetch(route, {
    method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: attachments[0].token }),
  });
  const removedBody = await removed.text();
  const remaining = (await pg.query<{ state: string }>(
    "SELECT state FROM ouvidoria_manifestation_attachments WHERE id=$1", [attachments[0].id])).rows[0];
  assert.equal(remaining, undefined, "valid token should remove the staged row");
  assert.equal(removed.status, 200, removedBody.slice(0, 160));
  assert.equal((await pg.query<{ count: number }>("SELECT count(*)::int AS count FROM ouvidoria_manifestation_attachments WHERE id=$1", [attachments[0].id])).rows[0].count, 0);
});
test("failed lookup audit omits user-provided protocol/key/identity", async () => {
  const events = (await pg.query<{ entity_id: string | null; ip_address: string | null; metadata: unknown }>("SELECT * FROM ouvidoria_audit_events WHERE action='PUBLIC_LOOKUP_FAILED'")).rows;
  assert.ok(events.length >= 3);
  assert.ok(events.every((event) => event.entity_id === null && event.ip_address === null && event.metadata === null));
});
test("strict validation rejects administrative fields, identity on anonymous, bad email and honeypot", () => {
  for (const extra of [
    { status: "CONCLUIDA" }, { legalDueAt: "2100-01-01" }, { version: 99 }, { priority: true },
    { identity: { ...data.identity, role: "admin" } },
    { identificationMode: "ANONYMOUS" },
    { identity: { ...data.identity, email: "not-an-email" } },
    { identity: { ...data.identity, emailConfirmation: "other@example.invalid" } },
    { website: "spam" }, { attachments: ["public-blob"] },
  ]) assert.throws(() => parseSubmission({ ...data, ...extra }));
});
test("priority eligibility answers are required and birth dates must support an age-based request", () => {
  assert.throws(() => parseSubmission({ ...data, priorityEligibility: { age60Plus: true, hasDisability: false } }));
  assert.throws(() => parseSubmission({
    ...data, priorityEligibility: { age60Plus: true, hasDisability: false, dateOfBirth: "2000-01-01" },
  }));
  assert.throws(() => parseSubmission({
    ...data, priorityEligibility: { age60Plus: false, hasDisability: false, dateOfBirth: "1950-01-01" },
  }));
  assert.equal(parseSubmission({ ...data, priorityEligibility: { age60Plus: false, hasDisability: false } }).priorityRequested, false);
  assert.equal(parseSubmission({ ...data, priorityEligibility: { age60Plus: false, hasDisability: true } }).priorityRequested, true);
  assert.throws(() => parseSubmission({
    ...data, identificationMode: "ANONYMOUS", identity: undefined,
    priorityEligibility: { age60Plus: true, hasDisability: false, dateOfBirth: "1950-01-01" },
  }));
});
test("normalization trims identity and lowercases email on both confirmation values", () => {
  const value = parseSubmission({ ...data, identity: { name: "  Pessoa de teste  ", email: " TESTE@EXAMPLE.INVALID ", emailConfirmation: "teste@example.invalid" } });
  assert.equal(value.identity?.name, "Pessoa de teste");
  assert.equal(value.identity?.email, "teste@example.invalid");
});
test("cross-unit subjects, cross-subject categories and wrong type/domain rejected transactionally", async () => {
  const before = await counts();
  for (const value of [
    { ...data, subjectId: otherSubject }, { ...data, categoryId: randomUUID() },
    { ...data, typeId: esicTypeId }, { ...data, typeId: randomUUID() },
  ]) await assert.rejects(() => directCreate(value));
  assert.deepEqual(await counts(), before);
});
test("disabled destination and disabled anonymous permission are rechecked in database", async () => {
  await pg.query("UPDATE ouvidoria_unit_subjects SET active=false WHERE unit_id=$1", [data.unitId]);
  await assert.rejects(() => directCreate(data));
  await pg.query("UPDATE ouvidoria_unit_subjects SET active=true WHERE unit_id=$1", [data.unitId]);
  await pg.query("UPDATE ouvidoria_manifestation_types SET allows_anonymous=false WHERE id=$1", [data.typeId]);
  await assert.rejects(() => directCreate({ ...data, identity: undefined, identificationMode: "ANONYMOUS" }));
  await pg.query("UPDATE ouvidoria_manifestation_types SET allows_anonymous=true WHERE id=$1", [data.typeId]);
});
test("payload size cap rejects before insertion and never includes SQL or submitted content", async () => {
  const before = await counts();
  const result = await post("/manifestations", { ...data, description: "x".repeat(50000) });
  assert.equal(result.response.status, 413);
  assert.equal(result.body.error.code, "PAYLOAD_TOO_LARGE");
  assert.deepEqual(await counts(), before);
});
test("injection/XSS payload is stored as literal text and not exposed by public lookup", async () => {
  const attack = "'; DELETE FROM users; -- <script>alert('persisted')</script>";
  const result = await repository.register(parseSubmission({ ...data, description: attack }), randomUUID());
  assert.equal((await pg.query("SELECT * FROM users")).rows.length, 1);
  const lookup = await repository.lookup(result.protocol, randomUUID());
  assert.ok(!JSON.stringify(lookup).includes("<script>"));
  assert.equal((await pg.query<{ description: string }>("SELECT description FROM ouvidoria_manifestations WHERE protocol=$1", [result.protocol])).rows[0].description, attack);
});
test("deadline snapshot and persisted due date survive a later official rule", async () => {
  const before = await repository.lookup(receipt.protocol, randomUUID());
  await pg.exec("INSERT INTO ouvidoria_deadline_rules(domain,version,initial_days,effective_from,justification) VALUES('OUVIDORIA',2,10,'2021-01-01','Nova regra apenas de teste');");
  const afterLookup = await repository.lookup(receipt.protocol, randomUUID());
  assert.equal(before?.currentDueAt, afterLookup?.currentDueAt);
  const stored = (await pg.query<{ deadline_rule_snapshot: { initialDays: number } }>("SELECT deadline_rule_snapshot FROM ouvidoria_manifestations WHERE protocol=$1", [receipt.protocol])).rows[0].deadline_rule_snapshot;
  assert.equal(stored.initialDays, 30);
});
test("missing deadline fails closed, without fabricating legal deadlines", async () => {
  await pg.exec("UPDATE ouvidoria_deadline_rules SET effective_from='2100-01-01' WHERE domain='ESIC'");
  assert.equal((await repository.config()).types.find((t) => t.domain === "ESIC")?.registrationAvailable, false);
  await assert.rejects(() => repository.register(parseSubmission({ ...data, domain: "ESIC", typeId: esicTypeId }), randomUUID()));
});
test("deadline display uses civil days and handles today and overdue in São Paulo", () => {
  const now = new Date("2026-10-02T15:00:00Z");
  assert.equal(persistedDeadlineDisplay("2026-10-02T22:00:00Z", now).text, "Vence hoje");
  assert.equal(persistedDeadlineDisplay("2026-09-30T15:00:00Z", now).text, "Vencido há 2 dias");
  assert.equal(persistedDeadlineDisplay("2026-10-03T15:00:00Z", now).text, "1 dia restante");
});
test("shared rate buckets expire and never contain raw client addresses", async () => {
  const bucket = hashAccessKey("isolated-rate-bucket");
  assert.equal(await repository.takeLimit(bucket, 1, 900), true);
  assert.equal(await repository.takeLimit(bucket, 1, 900), false);
  await pg.query("UPDATE ouvidoria_public_rate_limits SET expires_at='2020-01-01' WHERE bucket_hash=$1", [bucket]);
  assert.equal(await repository.takeLimit(bucket, 1, 900), true);
  assert.ok((await pg.query<{ bucket_hash: string }>("SELECT bucket_hash FROM ouvidoria_public_rate_limits")).rows.every((row) => /^[a-f0-9]{64}$/.test(row.bucket_hash)));
});
test("lookup brute-force is limited with retry guidance", async () => {
  let last;
  for (let i = 0; i < 21; i++) last = await post("/manifestations/lookup", { protocol: "OUV-2026-ZZZZZZ" });
  assert.equal(last?.response.status, 429);
  assert.equal(last?.response.headers.get("retry-after"), "900");
});
test("audit remains append-only", async () => {
  await assert.rejects(() => pg.exec("UPDATE ouvidoria_audit_events SET action='ALTERED'"));
  await assert.rejects(() => pg.exec("DELETE FROM ouvidoria_audit_events"));
});
test("anonymous frontend submission omits previously populated identity", () => {
  const result = makeSubmission({ ...blankForm, name: "Pessoa de teste", email: "teste@example.invalid", identificationMode: "ANONYMOUS" }, "OUVIDORIA");
  assert.ok(!("identity" in result));
});
test("receipt HTML escapes script and markup characters", () => {
  assert.equal(escapeHtml('<script>"&</script>'), "&lt;script&gt;&quot;&amp;&lt;/script&gt;");
});
test("frontend type switching does not carry anonymous mode into identified types", () => {
  const form = selectType({ ...blankForm, identificationMode: "ANONYMOUS", name: "Pessoa de teste" }, {
    id: esicTypeId, domain: "ESIC", code: "ACESSO_INFORMACAO", label: "Acesso",
    allowsAnonymous: false, requiresIdentity: true, registrationAvailable: true,
  });
  assert.equal(form.identificationMode, "IDENTIFIED");
  assert.equal(form.name, "");
});
test("non-JSON bodies cannot bypass the public body cap through the legacy parser", async () => {
  const before = await counts();
  const response = await fetch(`${base}/api/public/manifestations`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `description=${"x".repeat(50000)}`,
  });
  assert.equal(response.status, 415);
  assert.ok(response.headers.get("x-request-id"));
  assert.deepEqual(await counts(), before);
});
test("HTTP mass assignment and overlong descriptions are rejected without writes", async () => {
  const before = await counts();
  for (const payload of [{ ...data, status: "CONCLUIDA" }, { ...data, description: "x".repeat(10001) }]) {
    const result = await post("/manifestations", payload);
    assert.equal(result.response.status, 400);
    assert.equal(result.body.error.code, "INVALID_INPUT");
  }
  assert.deepEqual(await counts(), before);
});
test("registration attempts are rate limited independently of consultation", async () => {
  let result;
  for (let i = 0; i < 6; i++) result = await post("/manifestations", { ...data, status: "INVALID" });
  assert.equal(result?.response.status, 429);
  assert.equal(result?.response.headers.get("retry-after"), "900");
});
test("HTTP adapter handles empty reads and lookup audit through result-bearing statements", async () => {
  const adapted = new PublicRepository(createPublicSqlAdapter(async (text, params) =>
    (await pg.query(text, params)).rows));
  assert.deepEqual(await adapted.subjects(randomUUID()), []);
  assert.equal(await adapted.lookup("OUV-2026-ZZZZZZ", "A".repeat(43), randomUUID()), null);
  assert.equal((await adapted.config()).types.length, 7);
});
test("HTTP adapter rejects invalid responses instead of silently inventing an empty result", async () => {
  const adapted = createPublicSqlAdapter(async () => []);
  await assert.rejects(() => adapted.query("SELECT 1"), /Invalid public database response/);
  await assert.rejects(() => adapted.query("INSERT INTO example VALUES(1)"), /result-bearing statement/);
});