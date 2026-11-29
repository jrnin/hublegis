import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { amendmentInputSchema, contractInputSchema, supplierInputSchema, tenderInputSchema, type AmendmentInput } from "../../shared/procurement";
import { ProcurementStore, PROCUREMENT_WRITE_LOCK } from "./store";
import { createProcurementRouter } from "./http";
import { ContractNotices } from "./notices";

const actor = { id: "test-admin", name: "Administração de teste" };
const amendment = (attachmentIds: string[], changes: Partial<AmendmentInput> = {}): AmendmentInput => ({
  number: "01/2026", signatureDate: "2026-01-15", description: "Termo revisado pela administração",
  type: "Prazo e valor", endDate: "2026-12-31", valueOperation: "Acréscimo", valueChange: "0.20",
  attachmentIds, ...changes,
});
test("aditivos exigem campos compatíveis, datas reais, dinheiro exato e documentos únicos", () => {
  const base = amendment([randomUUID()]);
  assert.equal(amendmentInputSchema.safeParse(base).success, true);
  for (const changes of [
    { endDate: "" }, { signatureDate: "2026-02-30" }, { valueChange: "-1" }, { valueChange: "0" },
    { valueChange: "0.001" }, { attachmentIds: [] }, { attachmentIds: [base.attachmentIds[0], base.attachmentIds[0]] },
    { type: "Prazo", valueOperation: "" }, { type: "Valor" }, { number: "" }, { unexpected: true },
  ]) assert.equal(amendmentInputSchema.safeParse({ ...base, ...changes }).success, false, JSON.stringify(changes));
});

test("aditivos: aplicação atômica, auditoria, legado, documentos, transparência e permissões", async () => {
  const pg = new PGlite();
  for (const file of ["0009_procurement.sql", "0010_contract_notices.sql", "0011_contract_amendments.sql"])
    await pg.exec(await readFile(`migrations/${file}`, "utf8"));
  const sql = {
    async query(text: string, params: unknown[] = []) { return (await pg.query(text, params)).rows; },
    async lockedWrite(text: string, params: unknown[]) {
      return pg.transaction(async tx => { await tx.query(PROCUREMENT_WRITE_LOCK); return (await tx.query(text, params)).rows; });
    },
  };
  const store = new ProcurementStore(sql);
  const app = express();
  app.use(express.json());
  app.use(createProcurementRouter({
    store, authenticate: (req, res, next) => req.get("X-Role") ? next() : res.sendStatus(401),
    async resolveActor(req) { return { ...actor, role: req.get("X-Role")! }; },
    files: { async save() { throw Error("unused"); }, async remove() {}, async open() { return (async function* () { yield Buffer.from("%PDF-fixture"); })(); } },
  }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  async function request(path: string, body?: unknown, role = "admin", method = body ? "POST" : "GET") {
    const response = await fetch(`${base}${path}`, { method, headers: { "Content-Type": "application/json", ...(role ? { "X-Role": role } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: response.status, data: await response.json().catch(() => null) };
  }
  try {
    const supplier = await store.createSupplier(supplierInputSchema.parse({ name: "Fornecedor", documentType: "CNPJ", document: "12345678000195" }), actor);
    const tender = (await store.createTender(tenderInputSchema.parse({
      modality: "Dispensa", number: "A", year: 2026, administrativeProcess: "PA-A", description: "Objeto",
      judgmentCriterion: "Menor preço", estimatedValue: "100", sectors: ["Administração"],
      publicationDate: "2026-01-01", location: "Câmara",
    }), [], actor)).tender;
    await store.changeStatus(tender.id, tender.version, "Homologada", actor, "Homologação registrada");
    await store.award(tender.id, 2, supplier.id, actor, "Vencedor registrado");
    const input = contractInputSchema.parse({ tenderId: tender.id, supplierId: supplier.id, number: "C1", description: "Contrato teste",
      value: "0.10", signatureDate: "2026-01-01", startDate: "2026-01-01", endDate: "2026-06-30" });
    let c = await store.createContract(input, actor);
    c = (await store.updateContract(c.id, c.version, { ...input, endDate: "2026-07-31" }, actor, "Correção antiga sem termo cadastrado"))!;
    assert.deepEqual(await store.amendments(c.id), []);
    assert.equal(c.original?.endDate, "2026-06-30");
    async function doc(contractId = c.id, type: "Aditivo" | "Outros" = "Aditivo") {
      return store.addAttachment(tender.id, { id: randomUUID(), contractId, type, documentDate: "2026-01-15",
        description: "Documento", objectPath: "fixture/private-path", fileName: "termo.pdf", mimeType: "application/pdf", size: 12 }, actor);
    }
    const other = await store.createContract({ ...input, number: "C2" }, actor);
    const wrongContract = await doc(other.id), wrongType = await doc(c.id, "Outros"), withdrawn = await doc();
    await store.withdrawAttachment(withdrawn.id, withdrawn.version, actor, "Documento substituído");
    const valid = await doc();
    const endpoint = `/api/admin/procurement/contracts/${c.id}/amendments`;
    const body = { ...amendment([valid.id]), version: c.version };
    assert.equal((await request(endpoint, body, "")).status, 401);
    assert.equal((await request(endpoint, body, "councilor")).status, 403);
    assert.equal((await request(endpoint, { ...body, version: 1 })).status, 409);
    for (const id of [randomUUID(), wrongContract.id, wrongType.id, withdrawn.id])
      assert.equal((await request(endpoint, { ...body, attachmentIds: [id] })).status, 409);
    for (const changes of [
      { valueOperation: "Supressão", valueChange: "0.11" }, { valueChange: "999999999999.99" },
      { endDate: c.endDate }, { endDate: "2025-12-31" },
    ]) assert.equal((await request(endpoint, { ...body, ...changes })).status, 409);
    assert.equal((await store.contract(c.id))!.value, "0.10");
    const saved = await request(endpoint, body);
    assert.equal(saved.status, 201, JSON.stringify(saved.data));
    assert.equal(saved.data.contract.value, "0.30");
    assert.equal(saved.data.contract.endDate, "2026-12-31");
    assert.equal(saved.data.amendments[0].before.endDate, "2026-07-31");
    assert.equal(saved.data.amendments[0].before.value, "0.10");
    assert.equal(saved.data.amendments[0].after.value, "0.30");
    assert.equal(saved.data.contract.original.value, "0.10");
    assert.equal(saved.data.contract.original.endDate, "2026-06-30");
    c = saved.data.contract;
    // Retrying an uncertain response never applies the same term twice.
    assert.equal((await request(endpoint, body)).status, 409);
    assert.equal((await request(endpoint, { ...body, version: c.version, number: "02" })).status, 409);
    const anotherDoc = await doc();
    assert.equal((await request(endpoint, { ...body, version: c.version, attachmentIds: [anotherDoc.id], number: " 01/2026 " })).status, 409);
    assert.equal((await store.contract(c.id))!.value, "0.30");
    assert.equal((await store.amendments(c.id)).length, 1);
    const update = { ...input, value: c.value, endDate: c.endDate, version: c.version, reason: "Tentativa de substituir os efeitos" };
    assert.equal((await request(`/api/admin/procurement/contracts/${c.id}`, { ...update, value: "50" }, "admin", "PUT")).status, 409);
    assert.equal((await request(`/api/admin/procurement/contracts/${c.id}`, { ...update, description: "Descrição corrigida" }, "admin", "PUT")).status, 200);
    c = (await store.contract(c.id))!;
    // Two simultaneous terms with the same contract version: exactly one wins.
    const secondDoc = await doc();
    const attempts = await Promise.all([
      request(endpoint, { ...amendment([anotherDoc.id], { number: "02", type: "Valor", endDate: "", valueOperation: "Supressão", valueChange: "0.10" }), version: c.version }),
      request(endpoint, { ...amendment([secondDoc.id], { number: "03", type: "Valor", endDate: "", valueOperation: "Supressão", valueChange: "0.10" }), version: c.version }),
    ]);
    assert.deepEqual(attempts.map(a => a.status).sort(), [201, 409]);
    assert.equal((await store.contract(c.id))!.value, "0.20");
    assert.equal((await store.amendments(c.id)).length, 2);
    // Linked documents retain their contract and classification; withdrawal keeps evidence.
    await assert.rejects(store.editAttachment(valid.id, valid.version, { type: "Outros", documentDate: "2026-01-15", description: "", contractId: other.id }, actor, "Tentativa de mover documento"));
    await store.withdrawAttachment(valid.id, valid.version, actor, "Retirada justificada para preservar histórico");
    const publicResult = await request(`/api/public/procurement/contracts/${c.id}`, undefined, "");
    assert.equal(publicResult.status, 200);
    assert.equal(publicResult.data.amendments.length, 2);
    assert.ok(publicResult.data.attachments.find((a: any) => a.id === valid.id).withdrawnAt);
    const serialized = JSON.stringify(publicResult.data);
    for (const privateValue of ["actorId", "actorName", "objectPath", "test-admin", "private-path"])
      assert.ok(!serialized.includes(privateValue), privateValue);
    assert.equal(publicResult.data.timeline.filter((e: any) => e.action === "contract.amendment_created").length, 2);
    const publicTender = await request(`/api/public/procurement/tenders/${tender.id}`, undefined, "");
    assert.equal(publicTender.data.contracts.find((contract: any) => contract.id === c.id).value, "0.20");
    assert.equal((await request(`/api/public/procurement/contracts/${c.id}/amendments`, undefined, "")).data.length, 2);
    assert.equal((await request(endpoint, undefined, "councilor")).data.length, 2);
    assert.equal((await request(endpoint, {}, "admin", "PUT")).status, 404);
    assert.equal((await request(endpoint, undefined, "admin", "DELETE")).status, 404);
    // Audit failure rolls back both effects and legal record.
    const auditDoc = await doc();
    c = (await store.contract(c.id))!;
    await assert.rejects(store.createAmendment(c.id, c.version, amendment([auditDoc.id], { number: "04", type: "Prazo", endDate: "2027-06-30", valueChange: "", valueOperation: "" }), { ...actor, name: null as any }));
    assert.equal((await store.contract(c.id))!.version, c.version);
    assert.equal((await store.amendments(c.id)).length, 2);
    // A new term changes the date actually used by the persistent notice worker.
    const notice = new ContractNotices(sql, { async send() { return "fixture"; }, async status() { return "delivered"; } });
    await notice.configure({ enabled: true, sender: "sender@example.test", recipients: ["team@example.test"] }, actor.id);
    await store.createAmendment(c.id, c.version, amendment([auditDoc.id], { number: "04", type: "Prazo", endDate: "2027-06-30", valueChange: "", valueOperation: "" }), actor);
    await notice.prepare("2026-12-15");
    const queued = await pg.query("SELECT end_date FROM procurement_contract_notices WHERE contract_id=$1", [c.id]);
    assert.equal(queued.rows.length, 0, "Não avisar pela data substituída");
    assert.equal((await store.contracts({ tenderId: tender.id })).items.find(item => item.id === c.id)?.endDate, "2027-06-30");
    await notice.prepare("2027-06-15");
    assert.equal((await pg.query("SELECT end_date::text AS end_date FROM procurement_contract_notices WHERE contract_id=$1", [c.id])).rows[0]?.end_date, "2027-06-30");
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await pg.close();
  }
});
