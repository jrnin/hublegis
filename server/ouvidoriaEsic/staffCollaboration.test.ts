import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { readFile } from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
import path from "node:path";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { chromium } from "playwright-core";
import type { db } from "../db";
import { DrizzleManifestationStore } from "./manifestationStore";
import { createStaffManifestationRouter, type ManifestationStaffContext } from "./manifestationApi";
import { createPublicSqlAdapter } from "./publicSqlAdapter";
import { PublicRepository } from "./publicRepository";
import { createPublicRouter, installPublicBodyGuard } from "./publicHttp";
import { detectPublicAttachmentMime } from "./privateAttachmentStorage";
import type { PublicAttachmentStorage } from "./publicAttachmentStorage";
import { generatePublicProtocol } from "./domain";
import type { ManifestationStatusChangedNotice } from "./notifications";

// Real canonical PostgreSQL, HTTP routes and built UI, with isolated objects and
// sessions only. Never writes to the application database or object bucket.
const pg = new PGlite();
const unitA = randomUUID(), unitB = randomUUID(), inactive = randomUUID(), subject = randomUUID();
const contexts: Record<string, ManifestationStaffContext> = {
  source: { userId: "source", globalRole: "user", roles: [{ roleName: "UNIT_RESPONSIBLE", unitId: unitA }], assignedUnitIds: [] },
  destination: { userId: "destination", globalRole: "user", roles: [{ roleName: "UNIT_RESPONSIBLE", unitId: unitB }], assignedUnitIds: [] },
  admin: { userId: "admin", globalRole: "admin", roles: [], assignedUnitIds: [] },
  ouvidoriaAdmin: { userId: "ouvidoria-admin", globalRole: "user", roles: [{ roleName: "OUVIDORIA_ADMIN", unitId: null }], assignedUnitIds: [] },
};
const sql = createPublicSqlAdapter(async (text, params) => (await pg.query(text, params)).rows);
const store = new DrizzleManifestationStore(drizzle(pg) as unknown as typeof db);
const objects = new Map<string, Uint8Array>();
const notices: ManifestationStatusChangedNotice[] = [];
function testPdf() {
  const text = "BT /F1 16 Tf 72 720 Td (Documento de resposta de teste.) Tj ET";
  const bodies = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`,
  ];
  let document = "%PDF-1.4\n";
  const offsets = bodies.map((body, index) => {
    const offset = Buffer.byteLength(document);
    document += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const start = Buffer.byteLength(document);
  document += `xref\n0 6\n0000000000 65535 f \n${offsets.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}`;
  document += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(document);
}
const pdf = testPdf();
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6kWAAAAAASUVORK5CYII=", "base64");
const storage: PublicAttachmentStorage = {
  isConfigured: () => true,
  async stageValidated(input, limits) {
    const mime = detectPublicAttachmentMime(input.contents);
    if (!mime || !limits.allowedMimeTypes.includes(mime) || mime !== input.declaredMimeType)
      throw new Error("UNSUPPORTED_FILE");
    if (!input.contents.length || input.contents.length > limits.maximumFileBytes) throw new Error("FILE_SIZE");
    const id = randomUUID();
    objects.set(id, input.contents);
    return { id, privateObjectKey: `isolated-private/${id}`, originalName: input.originalName,
      verifiedMimeType: mime, byteLength: input.contents.length,
      sha256: createHash("sha256").update(input.contents).digest("hex"),
      temporaryOwnerHash: input.temporaryOwnerHash, expiresAt: new Date(Date.now() + 3600000) };
  },
  async openForManifestation(input) {
    const bytes = objects.get(input.attachmentId);
    assert.ok(bytes);
    assert.equal(input.privateObjectKey, `isolated-private/${input.attachmentId}`);
    return [bytes];
  },
  async discardStaged(input) { input.attachmentIds.forEach((id) => objects.delete(id)); },
};
let base = "";
let server: ReturnType<express.Express["listen"]>;
const API = "/api/ouvidoria-esic/staff/manifestations";
async function newCase(domain = "OUVIDORIA", status = "EM_ANALISE") {
  const id = randomUUID(), protocol = generatePublicProtocol(domain === "ESIC" ? "ESIC" : "OUVIDORIA", 2026);
  await pg.query(`INSERT INTO ouvidoria_manifestations(id,protocol,domain,manifestation_type_id,
    administrative_unit_id,subject_id,status,description,identification_mode,opened_at,
    legal_due_at,current_due_at,deadline_rule_snapshot)
    SELECT $1::uuid,$2::varchar,$3::varchar,t.id,$4::uuid,$5::uuid,$6::varchar,'Texto original privado.','IDENTIFIED',now(),
      now()+interval '30 days',now()+interval '30 days','{"extensionDays":15}'::jsonb
    FROM ouvidoria_manifestation_types t WHERE domain=$3::varchar LIMIT 1`,
  [id, protocol, domain, unitA, subject, status]);
  await pg.query(`INSERT INTO ouvidoria_manifestants(manifestation_id,name,email,privacy_acknowledged_at)
    VALUES($1,'Identidade não pública','citizen@example.invalid',now())`, [id]);
  return { id, protocol };
}
async function request(route: string, actor = "source", body?: unknown, method = "POST") {
  return fetch(`${base}${route}`, { method, headers: {
    ...(actor ? { "x-test-actor": actor } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }),
  }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
async function upload(id: string, actor = "source", bytes = pdf, name = "resposta.pdf", mime = "application/pdf") {
  const form = new FormData();
  form.append("files", new Blob([new Uint8Array(bytes)], { type: mime }), name);
  return fetch(`${base}${API}/${id}/response-attachments`, {
    method: "POST", headers: { "x-test-actor": actor }, body: form,
  });
}
async function uploadClaim(id: string, actor = "source", bytes = pdf, name = "resposta.pdf", mime = "application/pdf") {
  const response = await upload(id, actor, bytes, name, mime);
  assert.equal(response.status, 201, await response.clone().text());
  return (await response.json()).attachments[0] as { id: string; token: string; name: string };
}
const claim = ({ id, token }: { id: string; token: string }) => ({ id, token });

before(async () => {
  await pg.exec("CREATE TABLE users(id varchar PRIMARY KEY); INSERT INTO users VALUES('source'),('destination'),('admin'),('ouvidoria-admin')");
  for (const file of ["0001_ouvidoria_esic_foundation.sql", "0002_ouvidoria_citizen_portal.sql",
    "0003_ouvidoria_private_attachments.sql", "0005_ouvidoria_attachment_association.sql",
    "0006_ouvidoria_simplified_workflow.sql"]) await pg.exec(await readFile(`migrations/${file}`, "utf8"));
  await pg.query(`INSERT INTO ouvidoria_administrative_units(id,code,name,active)
    VALUES($1,'A','Unidade A',true),($2,'B','Unidade B',true),($3,'C','Inativa',false)`, [unitA, unitB, inactive]);
  await pg.query("INSERT INTO ouvidoria_subjects(id,code,name) VALUES($1,'TEST','Assunto')", [subject]);
  const app = express();
  installPublicBodyGuard(app);
  app.use(express.json());
  const resolve = async (req: express.Request) => contexts[String(req.headers["x-test-actor"] ?? "")];
  app.get("/api/auth/user", async (req, res) => {
    const ctx = await resolve(req);
    if (!ctx) { res.status(401).json({ message: "Fixture not signed in" }); return; }
    res.json({ id: ctx.userId, name: "Equipe de teste", role: ctx.globalRole, isActive: true });
  });
  app.get("/api/admin/ouvidoria-esic/access", (_req, res) => res.json({ canViewCases: true, canManage: true, canViewAudit: true }));
  app.get("/api/admin/ouvidoria-esic/workflow-states", async (_req, res) => res.json(await sql.query("SELECT id,domain,code,label FROM ouvidoria_workflow_states")));
  app.use("/api/ouvidoria-esic", createStaffManifestationRouter(store, [
    (req, res, next) => { if (!contexts[String(req.headers["x-test-actor"] ?? "")]) res.status(401).json({ message: "Not signed in" }); else next(); },
  ], resolve, (input) => storage.openForManifestation(input), async (notice) => {
    notices.push(notice); return true;
  }, { sql, storage }));
  app.use("/api/public", createPublicRouter(new PublicRepository(sql, storage), "isolated-collaboration-test", storage));
  app.use("/api", (_req, res) => res.json([]));
  app.use(express.static(path.resolve("dist/public")));
  app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  base = `http://127.0.0.1:${address.port}`;
});
beforeEach(async () => { await pg.exec("DELETE FROM ouvidoria_public_rate_limits"); });
after(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); await pg.close(); });

test("staging is authenticated, unit-scoped, owner-bound, validated and removable", async () => {
  const record = await newCase();
  assert.equal((await upload(record.id, "")).status, 401);
  assert.equal((await upload(record.id, "destination")).status, 404);
  assert.equal((await upload(record.id, "source", Buffer.from("<svg/>"), "fake.pdf")).status, 400);
  const file = await uploadClaim(record.id);
  assert.equal((await request(`${API}/${record.id}/response-attachments/${file.id}`, "admin", { token: file.token }, "DELETE")).status, 404);
  assert.equal((await request(`${API}/${record.id}/response-attachments/${file.id}`, "source", { token: file.token }, "DELETE")).status, 200);
  assert.equal(objects.has(file.id), false);
  assert.equal((await request(`${API}/${record.id}/response-attachments/${file.id}`, "source", { token: file.token }, "DELETE")).status, 404);
  const publicRecord = await new PublicRepository(sql, storage).lookup(record.protocol, randomUUID());
  assert.deepEqual(publicRecord?.responseAttachments, []);
});

test("only Ouvidoria administrators can remove a case from queues and public tracking", async () => {
  const record = await newCase();
  assert.equal((await request(`${API}/${record.id}`, "source", {
    reason: "Solicitação válida para exclusão",
  }, "DELETE")).status, 403);
  assert.equal((await request(`${API}/${record.id}`, "admin", {
    reason: "não",
  }, "DELETE")).status, 400);

  const removed = await request(`${API}/${record.id}`, "ouvidoriaAdmin", {
    reason: "Registro duplicado confirmado",
  }, "DELETE");
  assert.equal(removed.status, 200, await removed.clone().text());
  assert.deepEqual(await (await removed.json()), { deleted: true });
  assert.equal((await store.listStaffManifestations(contexts.admin) as Array<{ id: string }>).some((item) => item.id === record.id), false);
  assert.equal(await store.getStaffManifestation(record.id, contexts.admin), undefined);
  assert.equal(await new PublicRepository(sql, storage).lookup(record.protocol, randomUUID()), null);

  const retained = (await pg.query<{ count: number; action: string }>(`
    SELECT count(*)::int AS count,min(action) AS action FROM ouvidoria_audit_events
    WHERE entity_type='MANIFESTATION' AND entity_id=$1`, [record.id])).rows[0];
  assert.equal(retained.count, 1);
  assert.equal(retained.action, "MANIFESTATION_DELETED");
  assert.equal((await pg.query("SELECT id FROM ouvidoria_manifestations WHERE id=$1", [record.id])).rows.length, 1);

  const esicRecord = await newCase("ESIC");
  assert.equal((await request(`${API}/${esicRecord.id}`, "admin", {
    reason: "Exclusão de processo",
  }, "DELETE")).status, 409);
  assert.ok(await new PublicRepository(sql, storage).lookup(esicRecord.protocol, randomUUID()));
});

test("responses publish only explicitly released documents, with embedded and explicit-download HTTP headers", async () => {
  for (const domain of ["OUVIDORIA", "ESIC"]) {
    const record = await newCase(domain);
    const originalId = randomUUID();
    objects.set(originalId, pdf);
    await pg.query(`INSERT INTO ouvidoria_manifestation_attachments
      (id,manifestation_id,private_object_key,original_name,verified_mime_type,byte_length,sha256,temporary_owner_hash,state)
      VALUES($1,$2,$3,'original-privado.pdf','application/pdf',$4,$5,$5,'ATTACHED')`,
    [originalId, record.id, `isolated-private/${originalId}`, pdf.length, createHash("sha256").update(pdf).digest("hex")]);
    const file = await uploadClaim(record.id);
    const image = await uploadClaim(record.id, "source", png, "imagem.png", "image/png");
    const lookup = () => request("/api/public/manifestations/lookup", "", { protocol: record.protocol });
    assert.deepEqual((await (await lookup()).json()).responseAttachments, []);
    const result = await request(`${API}/${record.id}/responses`, "source", {
      publicNote: "Resposta pública de teste.", attachments: [claim(file), claim(image)],
    });
    assert.equal(result.status, 200, await result.clone().text());
    const detail = await result.json();
    assert.equal(detail.state, "EM_ANALISE");
    assert.equal(detail.attachments.filter((f: { kind: string }) => f.kind === "response").length, 2);
    assert.equal(detail.attachments.find((f: { id: string }) => f.id === originalId).kind, "citizen");
    assert.ok(detail.history.some((e: { action: string }) => e.action === "MANIFESTATION_RESPONSE_SENT"));
    const publicResult = await (await lookup()).json();
    assert.equal(publicResult.responseAttachments.length, 2);
    assert.ok(publicResult.timeline.some((e: { description: string }) => e.description === "Resposta pública de teste."));
    assert.doesNotMatch(JSON.stringify(publicResult), /original-privado|Identidade não pública|Texto original privado|privateObjectKey|token/);
    const publicUrl = `/api/public/manifestations/${record.protocol}/response-attachments`;
    assert.equal((await request(`${publicUrl}/${originalId}`, "", undefined, "GET")).status, 404);
    assert.equal((await request(`${publicUrl}/${file.id}`, "", undefined, "GET")).status, 200);
    const inline = await request(`${publicUrl}/${file.id}`, "", undefined, "GET");
    assert.match(inline.headers.get("content-disposition")!, /^inline;/);
    assert.equal(inline.headers.get("content-type"), "application/pdf");
    assert.equal(inline.headers.get("x-frame-options"), "SAMEORIGIN");
    assert.equal(Buffer.compare(Buffer.from(await inline.arrayBuffer()), pdf), 0);
    const download = await request(`${publicUrl}/${file.id}?download=1`, "", undefined, "GET");
    assert.match(download.headers.get("content-disposition")!, /^attachment;/);
    const wrong = await newCase();
    assert.equal((await request(`/api/public/manifestations/${wrong.protocol}/response-attachments/${file.id}`, "", undefined, "GET")).status, 404);
    assert.equal((await request(`${API}/${record.id}/attachments/${file.id}`, "destination", undefined, "GET")).status, 404);
    assert.equal(notices.at(-1)?.to, "citizen@example.invalid");
  }
});

test("invalid or expired claims cannot partially publish files or responses", async () => {
  const record = await newCase();
  const file = await uploadClaim(record.id);
  const expired = await uploadClaim(record.id);
  await pg.query("UPDATE ouvidoria_manifestation_attachments SET expires_at=now()-interval '1 minute' WHERE id=$1", [expired.id]);
  const before = (await pg.query("SELECT version,current_due_at FROM ouvidoria_manifestations WHERE id=$1", [record.id])).rows;
  assert.equal((await request(`${API}/${record.id}/responses`, "source", {
    publicNote: "Não deve ser publicada.", attachments: [claim(file), claim(expired)],
  })).status, 409);
  assert.deepEqual((await pg.query("SELECT version,current_due_at FROM ouvidoria_manifestations WHERE id=$1", [record.id])).rows, before);
  assert.equal((await pg.query<{ state: string }>("SELECT state FROM ouvidoria_manifestation_attachments WHERE id=$1", [file.id])).rows[0].state, "STAGED");
  assert.equal((await request(`${API}/${record.id}/responses`, "admin", { publicNote: "Tentativa de outra pessoa.", attachments: [claim(file)] })).status, 409);
  assert.equal((await request(`${API}/${record.id}/responses`, "source", { publicNote: "Duplicados.", attachments: [claim(file), claim(file)] })).status, 400);
  assert.equal((await request(`${API}/${record.id}/responses`, "source", { publicNote: " ", attachments: [] })).status, 400);
  const tracked = await new PublicRepository(sql, storage).lookup(record.protocol, randomUUID());
  assert.equal(tracked?.timeline.length, 0);
});

test("forwarding preserves situation/deadline and transfers treatment rights to the destination team", async () => {
  for (const domain of ["OUVIDORIA", "ESIC"]) {
    const record = await newCase(domain);
    const before = (await pg.query("SELECT status,current_due_at,legal_due_at FROM ouvidoria_manifestations WHERE id=$1", [record.id])).rows;
    assert.equal((await request(`${API}/${record.id}/forward`, "source", { unitId: inactive, reason: "Destino inválido." })).status, 409);
    assert.equal((await request(`${API}/${record.id}/forward`, "source", { unitId: unitA, reason: "Mesma unidade." })).status, 400);
    assert.equal((await request(`${API}/${record.id}/forward`, "source", { unitId: unitB, reason: "" })).status, 400);
    assert.equal((await request(`${API}/${record.id}/forward`, "source", { unitId: unitB, reason: "Motivo interno confidencial." })).status, 200);
    assert.deepEqual((await pg.query("SELECT status,current_due_at,legal_due_at FROM ouvidoria_manifestations WHERE id=$1", [record.id])).rows, before);
    assert.equal((await request(`${API}/${record.id}`, "source", undefined, "GET")).status, 404);
    const received = await request(`${API}/${record.id}`, "destination", undefined, "GET");
    assert.equal(received.status, 200);
    const detail = await received.json();
    assert.equal(detail.unitName, "Unidade B");
    assert.match(detail.history.at(-1).internalNote, /Unidade A.*Unidade B.*Motivo interno/);
    const queue = await request(API, "destination", undefined, "GET");
    const queued = (await queue.json()).find((item: { id: string }) => item.id === record.id);
    assert.ok(queued);
    assert.equal(queued.forwarding.fromUnitName, "Unidade A");
    assert.equal(queued.forwarding.toUnitName, "Unidade B");
    assert.ok(Number.isFinite(Date.parse(queued.forwarding.forwardedAt)));
    assert.doesNotMatch(JSON.stringify(queued), /Motivo interno|internalNote|metadata/);
    assert.equal((await request(`${API}/${record.id}/responses`, "source", { publicNote: "Não autorizada." })).status, 404);
    assert.equal((await request(`${API}/${record.id}/responses`, "destination", { publicNote: "Resposta da unidade de destino." })).status, 200);
    const publicResult = await new PublicRepository(sql, storage).lookup(record.protocol, randomUUID());
    assert.equal(publicResult?.unitName, "Unidade B");
    assert.doesNotMatch(JSON.stringify(publicResult), /Motivo interno confidencial/);
  }
});

test("queue forwarding supports older audits, preserves names and shows only the latest transfer", async () => {
  const record = await newCase();
  const row = async (id: string) => (await store.listStaffManifestations(contexts.admin)).find((item) => item.id === id)!;
  assert.equal((await row(record.id)).forwarding, null);
  await request(`${API}/${record.id}/forward`, "admin", { unitId: unitB, reason: "Primeiro encaminhamento interno." });
  await pg.query("UPDATE ouvidoria_administrative_units SET name='Unidade A renomeada' WHERE id=$1", [unitA]);
  try {
    assert.equal((await row(record.id)).forwarding?.fromUnitName, "Unidade A", "Snapshot keeps the source name at forwarding time.");
    await request(`${API}/${record.id}/forward`, "admin", { unitId: unitA, reason: "Segundo encaminhamento interno." });
    assert.equal((await row(record.id)).forwarding?.fromUnitName, "Unidade B");
    assert.equal((await row(record.id)).forwarding?.toUnitName, "Unidade A renomeada");
  } finally {
    await pg.query("UPDATE ouvidoria_administrative_units SET name='Unidade A' WHERE id=$1", [unitA]);
  }
  const legacy = await newCase("ESIC");
  // Construct an old-style fixture without changing append-only audit records.
  await pg.query("UPDATE ouvidoria_manifestations SET administrative_unit_id=$2 WHERE id=$1", [legacy.id, unitB]);
  await pg.query(`INSERT INTO ouvidoria_audit_events
    (actor_id,action,entity_type,entity_id,before_state,after_state,metadata)
    VALUES('admin','MANIFESTATION_FORWARDED','MANIFESTATION',$1,
      jsonb_build_object('unitId',$2::text,'status','EM_ANALISE'),
      jsonb_build_object('unitId',$3::text,'status','EM_ANALISE'),
      '{"internalNote":"Motivo que não deve aparecer na lista."}'::jsonb)`, [legacy.id, unitA, unitB]);
  const oldRow = await row(legacy.id);
  assert.equal(oldRow.forwarding?.fromUnitName, "Unidade A");
  assert.equal(oldRow.forwarding?.toUnitName, "Unidade B");
  assert.equal((await store.listStaffManifestations(contexts.source)).some((item) => item.id === legacy.id), false);
  const publicResult = await new PublicRepository(sql, storage).lookup(legacy.protocol, randomUUID());
  assert.doesNotMatch(JSON.stringify(publicResult), /forwarding|Motivo que|Unidade A/);
});

test("closed situations require reopening before responding or forwarding", async () => {
  for (const state of ["CONCLUIDO", "CANCELADO"]) {
    const record = await newCase("OUVIDORIA", state);
    assert.equal((await upload(record.id, "admin")).status, 409);
    assert.equal((await request(`${API}/${record.id}/responses`, "admin", { publicNote: "Resposta tardia." })).status, 409);
    assert.equal((await request(`${API}/${record.id}/forward`, "admin", { unitId: unitB, reason: "Transferência tardia." })).status, 409);
  }
});

test("built UI sends documents, previews them without automatic downloads, and forwards on desktop/mobile", async () => {
  const record = await newCase();
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? "/repl/tools/bin/chromium",
    headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 }, extraHTTPHeaders: { "x-test-actor": "admin" } });
  const errors: string[] = [];
  let downloads = 0;
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("download", () => downloads++);
  try {
    await page.goto(`${base}/ouvidoria-esic`);
    await page.getByRole("button", { name: new RegExp(record.protocol) }).click();
    const dialog = page.getByRole("dialog", { name: "Detalhes e tramitação" });
    await dialog.getByRole("heading", { name: "Responder ao cidadão" }).waitFor();
    for (const name of ["Prorrogar prazo", "Alterar situação", "Encaminhar para outra unidade"]) {
      const trigger = dialog.getByRole("button", { name, exact: true });
      await trigger.waitFor();
      assert.equal(await trigger.getAttribute("aria-expanded"), "false");
    }
    assert.equal(await dialog.getByLabel("Motivo do encaminhamento").isVisible(), false);
    assert.equal(await dialog.getByLabel("Nota interna").isVisible(), false);
    assert.ok(await dialog.getByRole("heading", { name: "Responder ao cidadão" }).isVisible());
    await dialog.getByLabel("Resposta pública").fill("Resposta enviada pela interface.");
    const input = dialog.locator('input[type="file"]');
    await input.setInputFiles({ name: "remover.pdf", mimeType: "application/pdf", buffer: pdf });
    await dialog.getByRole("button", { name: "Remover remover.pdf" }).waitFor();
    await dialog.getByRole("button", { name: "Remover remover.pdf" }).click();
    await dialog.getByText("remover.pdf", { exact: true }).waitFor({ state: "hidden" });
    await input.setInputFiles([{ name: "resposta.pdf", mimeType: "application/pdf", buffer: pdf },
      { name: "imagem.png", mimeType: "image/png", buffer: png }]);
    await dialog.getByRole("button", { name: "Remover imagem.png" }).waitFor();
    await dialog.getByRole("button", { name: "Enviar resposta", exact: true }).click();
    await dialog.getByText("Resposta enviada ao cidadão.", { exact: true }).waitFor();
    await dialog.getByRole("button", { name: "Visualizar documento: imagem.png", exact: true }).click();
    const preview = page.getByRole("dialog", { name: "imagem.png", exact: true });
    await preview.getByRole("img", { name: "Pré-visualização de imagem.png" }).waitFor();
    assert.equal(downloads, 0);
    await preview.getByRole("button", { name: "Fechar pré-visualização" }).click();
    await dialog.getByRole("button", { name: "Fechar detalhes" }).click();
    await page.goto(`${base}/ouvidoria`);
    await page.locator("#at-home-protocol").fill(record.protocol);
    await page.locator(".at-track-form button[type=submit]").click();
    await page.getByRole("heading", { name: "Movimentações públicas" }).waitFor();
    const publicDocument = page.getByRole("button", { name: "Visualizar documento: resposta.pdf", exact: true });
    await publicDocument.evaluate((element) => element.scrollIntoView({ block: "center" }));
    await publicDocument.click();
    const publicPreview = page.getByRole("dialog", { name: "resposta.pdf", exact: true });
    await publicPreview.locator("iframe").waitFor();
    assert.equal(downloads, 0);
    // Allow the browser's native PDF plugin to paint after the frame loads.
    await page.waitForTimeout(1500);
    await page.screenshot({ path: "/tmp/collaboration-public-preview.png" });
    await publicPreview.getByRole("button", { name: "Fechar pré-visualização" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/ouvidoria-esic`);
    await page.getByRole("button", { name: new RegExp(record.protocol) }).click();
    assert.equal(await dialog.getByRole("button", { name: "Encaminhar para outra unidade", exact: true }).getAttribute("aria-expanded"), "false");
    await dialog.getByRole("button", { name: "Encaminhar para outra unidade", exact: true }).click();
    await dialog.getByLabel("Unidade de destino").selectOption(unitB);
    await dialog.getByLabel("Motivo do encaminhamento").fill("Encaminhamento pela interface.");
    await page.screenshot({ path: "/tmp/collaboration-staff-mobile.png" });
    assert.equal(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth), true);
    await dialog.getByRole("button", { name: "Encaminhar manifestação", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal((await store.getStaffManifestation(record.id, contexts.admin))?.unitName, "Unidade B");
    const forwardedRow = page.getByRole("button", { name: new RegExp(record.protocol) });
    await forwardedRow.getByText("Encaminhada: Unidade A → Unidade B", { exact: true }).waitFor();
    assert.equal(await forwardedRow.evaluate((element) => element.scrollWidth <= element.clientWidth), true);
    await page.screenshot({ path: "/tmp/collaboration-forwarded-queue-mobile.png" });
    await forwardedRow.click();
    assert.equal(await dialog.getByRole("button", { name: "Encaminhar para outra unidade", exact: true }).getAttribute("aria-expanded"), "false");
    await dialog.getByRole("button", { name: "Fechar detalhes" }).click();
    assert.deepEqual(errors, []);
  } catch (error) {
    await page.screenshot({ path: "/tmp/ouvidoria-cards-ui-failure.png" });
    throw error;
  } finally {
    await browser.close();
  }
});
