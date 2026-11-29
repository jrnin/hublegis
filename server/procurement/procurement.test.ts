import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { procurementObjectName } from "./filePaths";
import { ProcurementStore, ProcurementError, PROCUREMENT_WRITE_LOCK } from "./store";
import { createProcurementRouter } from "./http";
import type { ProcurementFiles } from "./files";
import {
  contractValidity, contractInputSchema, tenderInputSchema, supplierInputSchema, saoPauloToday,
  type TenderInput, type TenderDetail, type Supplier, type Contract, type ProcurementAttachment,
} from "../../shared/procurement";

const today = saoPauloToday();
const addDays = (day: string, amount: number) => new Date(Date.parse(`${day}T12:00:00Z`) + amount * 86400000).toISOString().slice(0, 10);
const tenderInput: TenderInput = {
  modality: "Pregão Eletrônico", number: "01/2026", year: 2026, administrativeProcess: "20/2026",
  description: "Aquisição de equipamentos para uso institucional", judgmentCriterion: "Menor preço", estimatedValue: "125000.50",
  sectors: ["Administração", "Educação"], budgetSheet: "45", budgetAllocation: "01.031.0001.2001.339030",
  publicationDate: today, sessionDate: addDays(today, 10), sessionTime: "09:30", location: "Plataforma eletrônica oficial",
};
const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF");
const fields = { type: "Edital", documentDate: today, description: "Edital e anexos técnicos", contractId: "" };

test("validações e cálculo de vigência por data civil", () => {
  assert.equal(tenderInputSchema.parse(tenderInput).estimatedValue, "125000.50");
  assert.equal(tenderInputSchema.safeParse({ ...tenderInput, sessionTime: "" }).success, false);
  assert.equal(tenderInputSchema.safeParse({ ...tenderInput, publicationDate: "2026-02-30" }).success, false);
  assert.equal(tenderInputSchema.safeParse({ ...tenderInput, estimatedValue: "-1" }).success, false);
  assert.equal(supplierInputSchema.safeParse({ name: "Inválido", documentType: "CNPJ", document: "00000000000000" }).success, false);
  const c = { startDate: "2026-10-01", endDate: "2026-10-22", status: "Ativo" as const, alertDays: 30 };
  assert.deepEqual(contractValidity(c, "2026-10-22"), { validity: "A vencer", daysRemaining: 0 });
  assert.equal(contractValidity(c, "2026-10-23").validity, "Vencido");
  assert.equal(contractValidity(c, "2026-09-30").validity, "A iniciar");
  assert.equal(contractValidity({ ...c, status: "Rescindido" }, "2026-09-30").validity, "Rescindido");
  assert.equal(saoPauloToday(new Date("2026-10-23T01:00:00Z")), "2026-10-22");
});

test("processo completo, arquivos, contratos, auditoria e permissões em banco isolado", async (t) => {
  const pg = new PGlite();
  await pg.exec(await readFile("migrations/0009_procurement.sql", "utf8"));
  await pg.exec(await readFile("migrations/0011_contract_amendments.sql", "utf8"));
  const store = new ProcurementStore({
    async query(sql, params = []) { return (await pg.query(sql, params)).rows; },
    async lockedWrite(sql, params) {
      return pg.transaction(async (tx) => {
        await tx.query(PROCUREMENT_WRITE_LOCK);
        return (await tx.query(sql, params)).rows;
      });
    },
  });
  const blobs = new Map<string, Buffer>();
  const files: ProcurementFiles = {
    async save(id, bytes, _mimeType, context) { const key = `fixture/procurement/${procurementObjectName(id, context)}`; blobs.set(key, Buffer.from(bytes)); return key; },
    async open(key) {
      const bytes = blobs.get(key);
      if (!bytes) throw new Error("Missing fixture file");
      return (async function* () { yield bytes; })();
    },
    async remove(key) { blobs.delete(key); },
  };
  const app = express();
  app.use(express.json());
  app.use(createProcurementRouter({
    store, files,
    authenticate: (req, res, next) => req.get("X-Test-Role") ? next() : res.status(401).json({ message: "Login obrigatório" }),
    async resolveActor(req) {
      const role = req.get("X-Test-Role");
      return role ? { id: "fixture-staff", name: "Equipe de teste", role } : null;
    },
  }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const A = "/api/admin/procurement", P = "/api/public/procurement";
  async function request(path: string, method = "GET", body?: unknown, role = "admin") {
    const response = await fetch(`${base}${path}`, {
      method, headers: { ...(role ? { "X-Test-Role": role } : {}), ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}) },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    });
    const payload = response.headers.get("content-type")?.includes("application/json") ? await response.json() : await response.text();
    return { response, payload };
  }
  let detail: TenderDetail;
  let supplier: Supplier;
  let contract: Contract;
  let attachment: ProcurementAttachment;
  try {
    await t.test("leitura vazia válida e autorização antes de gravar", async () => {
      assert.deepEqual((await store.tenders()).items, []);
      assert.deepEqual((await store.suppliers()).items, []);
      assert.deepEqual((await store.contracts()).items, []);
      assert.equal((await request(`${A}/tenders`, "GET", undefined, "")).response.status, 401);
      assert.equal((await request(`${A}/tenders`, "POST", tenderInput, "councilor")).response.status, 403);
      assert.equal((await request(`${A}/meta`, "GET", undefined, "councilor")).payload.canManage, false);
      assert.equal((await request(`${P}/meta`, "GET", undefined, "")).payload.canManage, false);
    });
    await t.test("cadastro atômico com arquivo categorizado e status inicial", async () => {
      const data = new FormData();
      data.set("data", JSON.stringify(tenderInput));
      data.set("documents", JSON.stringify([fields]));
      data.append("files", new Blob([pdf], { type: "application/pdf" }), "edital.pdf");
      const result = await request(`${A}/tenders`, "POST", data);
      assert.equal(result.response.status, 201, JSON.stringify(result.payload));
      detail = result.payload;
      assert.equal(detail.tender.status, "Em andamento");
      assert.deepEqual(detail.tender.sectors, ["Administração", "Educação"]);
      assert.equal(detail.tender.estimatedValue, "125000.50");
      assert.equal(detail.attachments[0].type, "Edital");
      assert.equal(detail.timeline.length, 2);
      assert.equal(detail.timeline[0].action, "tender.created");
      assert.equal(detail.timeline.find((e) => e.action === "attachment.added")?.attachmentId, detail.attachments[0].id);
      assert.equal(blobs.size, 1);
      attachment = detail.attachments[0];
      const download = await fetch(`${base}${attachment.url}?download=1`);
      assert.equal(download.status, 200);
      assert.match(download.headers.get("content-disposition")!, /^attachment;/);
      assert.deepEqual(Buffer.from(await download.arrayBuffer()), pdf);
      assert.match(download.headers.get("content-security-policy")!, /sandbox/);
    });
    await t.test("duplicidade, conteúdo de arquivo inválido e rollback sem resíduos", async () => {
      const duplicate = await request(`${A}/tenders`, "POST", tenderInput);
      assert.equal(duplicate.response.status, 409);
      assert.equal((await store.tenders()).total, 1);
      const invalid = new FormData();
      invalid.set("data", JSON.stringify({ ...tenderInput, number: "invalido" }));
      invalid.set("documents", JSON.stringify([fields]));
      invalid.append("files", new Blob(["<script>alert(1)</script>"]), "edital.pdf");
      assert.equal((await request(`${A}/tenders`, "POST", invalid)).response.status, 400);
      assert.equal((await store.tenders()).total, 1);
      const retry = new FormData();
      retry.set("data", JSON.stringify(tenderInput));
      retry.set("documents", JSON.stringify([fields]));
      retry.append("files", new Blob([pdf]), "edital-duplicado.pdf");
      assert.equal((await request(`${A}/tenders`, "POST", retry)).response.status, 409);
      assert.equal(blobs.size, 1);
      assert.equal((await store.timeline("tender", detail.tender.id)).length, 2);
    });
    await t.test("edição, justificativas e bloqueio de versão desatualizada", async () => {
      const result = await request(`${A}/tenders/${detail.tender.id}`, "PUT", {
        ...tenderInput, description: "Aquisição atualizada para a Administração e Educação", version: detail.tender.version, reason: "Correção do objeto após revisão técnica",
      });
      assert.equal(result.response.status, 200, JSON.stringify(result.payload));
      detail = result.payload;
      assert.equal(detail.tender.version, 2);
      assert.equal((await request(`${A}/tenders/${detail.tender.id}`, "PUT", { ...tenderInput, version: 1, reason: "Edição simultânea antiga" })).response.status, 409);
      assert.equal((await request(`${A}/tenders/${detail.tender.id}/status`, "PATCH", { status: "Homologada", version: detail.tender.version, reason: "" })).response.status, 400);
      assert.equal((await store.timeline("tender", detail.tender.id)).length, 3);
    });
    await t.test("fornecedor privado, vencedor apenas na etapa final e contrato consistente", async () => {
      const result = await request(`${A}/suppliers`, "POST", {
        name: "Fornecedor de Teste Ltda", documentType: "CNPJ", document: "12.345.678/0001-95",
        tradeName: "Teste", email: "contato-privado@example.test", phone: "1700000000", address: "Endereço privado", active: true,
      });
      assert.equal(result.response.status, 201, JSON.stringify(result.payload));
      supplier = result.payload;
      assert.equal((await request(`${A}/tenders/${detail.tender.id}/winner`, "PUT", { supplierId: supplier.id, version: detail.tender.version, reason: "Vencedor ainda não homologado" })).response.status, 409);
      const homologated = await request(`${A}/tenders/${detail.tender.id}/status`, "PATCH", { status: "Homologada", version: detail.tender.version, reason: "Resultado homologado pela autoridade competente" });
      assert.equal(homologated.response.status, 200);
      detail = homologated.payload;
      const awarded = await request(`${A}/tenders/${detail.tender.id}/winner`, "PUT", { supplierId: supplier.id, version: detail.tender.version, reason: "Fornecedor vencedor do julgamento homologado" });
      assert.equal(awarded.response.status, 200, JSON.stringify(awarded.payload));
      detail = awarded.payload;
      const input = { tenderId: detail.tender.id, supplierId: supplier.id, number: "01/2026", description: "Fornecimento de equipamentos",
        value: "120000.00", signatureDate: today, startDate: today, endDate: addDays(today, 20), status: "Ativo", alertDays: 30 };
      assert.equal(contractInputSchema.safeParse({ ...input, endDate: addDays(today, -1) }).success, false);
      const saved = await request(`${A}/contracts`, "POST", input);
      assert.equal(saved.response.status, 201, JSON.stringify(saved.payload));
      contract = saved.payload;
      assert.equal(contract.validity, "A vencer");
      assert.equal(contract.daysRemaining, 20);
      assert.equal((await store.contracts({ validity: "A vencer" })).total, 1);
      assert.equal((await store.contracts({ validity: "Vencido" })).total, 0);
      assert.equal((await request(`${A}/tenders/${detail.tender.id}/winner`, "PUT", { supplierId: supplier.id, version: detail.tender.version, reason: "Tentativa de trocar após contrato" })).response.status, 409);
    });
    await t.test("prorrogação com histórico e vínculo de documento ao contrato", async () => {
      const { original: _original, id: _id, version, createdAt: _created, updatedAt: _updated, supplierName: _name, tenderNumber: _number, tenderYear: _year, validity: _validity, daysRemaining: _days, ...input } = contract;
      const changed = await request(`${A}/contracts/${contract.id}`, "PUT", { ...input, endDate: addDays(today, 100), version, reason: "Prorrogação formalizada em termo aditivo" });
      assert.equal(changed.response.status, 200, JSON.stringify(changed.payload));
      contract = changed.payload;
      assert.equal(contract.validity, "Vigente");
      const upload = new FormData();
      upload.set("data", JSON.stringify({ ...fields, type: "Aditivo", contractId: contract.id }));
      upload.set("file", new Blob([pdf]), "aditivo.pdf");
      const saved = await request(`${A}/tenders/${detail.tender.id}/attachments`, "POST", upload);
      assert.equal(saved.response.status, 201, JSON.stringify(saved.payload));
      assert.equal(saved.payload.contractId, contract.id);
      assert.equal((await store.timeline("contract", contract.id)).length, 3);
    });
    await t.test("metadata e retirada de documento sem apagar evidência", async () => {
      const changed = await request(`${A}/attachments/${attachment.id}`, "PUT", { ...fields, type: "Extrato", version: attachment.version, reason: "Classificação documental corrigida" });
      assert.equal(changed.response.status, 200, JSON.stringify(changed.payload));
      attachment = changed.payload;
      assert.equal(attachment.type, "Extrato");
      assert.equal(attachment.version, 2);
      const withdrawn = await request(`${A}/attachments/${attachment.id}/withdraw`, "POST", { version: attachment.version, reason: "Versão substituída por documento atualizado" });
      assert.equal(withdrawn.response.status, 200);
      attachment = withdrawn.payload;
      assert.ok(attachment.withdrawnAt);
      assert.equal((await fetch(`${base}${attachment.url}`)).status, 200);
      assert.equal(blobs.size, 2);
    });
    await t.test("publicação completa sem contatos privados nem snapshots de auditoria", async () => {
      const result = await request(`${P}/tenders/${detail.tender.id}`, "GET", undefined, "");
      assert.equal(result.response.status, 200);
      assert.equal(result.payload.attachments.length, 2);
      assert.equal(result.payload.contracts[0].endDate, addDays(today, 100));
      assert.equal(result.payload.winner.name, supplier.name);
      const serialized = JSON.stringify(result.payload);
      assert.ok(!serialized.includes("contato-privado"));
      assert.ok(!serialized.includes("Endereço privado"));
      assert.ok(!serialized.includes('"before"'));
      assert.ok(!serialized.includes('"after"'));
      assert.ok(!serialized.includes("objectPath"));
      assert.ok(!serialized.includes("fixture-staff"));
      assert.equal((await store.tenders({ q: "não existe" })).total, 0);
      assert.equal((await store.tenders({ modality: "Pregão Eletrônico", year: "2026", status: "Homologada" })).total, 1);
      assert.equal((await request(`${P}/suppliers`, "GET", undefined, "")).response.status, 404);
      assert.equal((await request(`${A}/tenders/${detail.tender.id}`, "DELETE")).response.status, 400);
    });
    await t.test("CPF público protegido e inativação rastreável", async () => {
      const individualInput = supplierInputSchema.parse({ name: "Fornecedor pessoa física", documentType: "CPF", document: "12345678909" });
      const fixtureActor = { id: "fixture", name: "Teste" };
      let individual = await store.createSupplier(individualInput, fixtureActor);
      let secondary = await store.createTender({ ...tenderInput, number: "02/2026" }, [], fixtureActor);
      secondary = (await store.changeStatus(secondary.tender.id, secondary.tender.version, "Adjudicada", fixtureActor, "Julgamento finalizado"))!;
      await store.award(secondary.tender.id, secondary.tender.version, individual.id, fixtureActor, "Resultado final do julgamento");
      const publicDetail = await store.detail(secondary.tender.id, true);
      assert.equal(publicDetail?.winner?.document, "123.***.***-**");
      assert.ok(!JSON.stringify(publicDetail).includes("12345678909"));
      individual = (await store.updateSupplier(individual.id, individual.version, { ...individualInput, active: false }, fixtureActor, "Fornecedor desativado"))!;
      assert.equal(individual.active, false);
      assert.equal((await store.timeline("supplier", individual.id)).at(-1)?.summary, "Fornecedor inativado");
    });
    await t.test("gravações concorrentes não sobrescrevem e falhas de auditoria desfazem o cadastro", async () => {
      const current = await store.tender(detail.tender.id);
      assert.ok(current);
      const fixtureActor = { id: "fixture", name: "Teste" };
      const attempts = await Promise.allSettled([
        store.changeStatus(current.id, current.version, "Concluída", fixtureActor, "Conclusão do procedimento administrativo"),
        store.changeStatus(current.id, current.version, "Suspensa", fixtureActor, "Tentativa concorrente com versão antiga"),
      ]);
      assert.equal(attempts.filter((result) => result.status === "fulfilled").length, 1);
      const rejected = attempts.find((result) => result.status === "rejected");
      assert.ok(rejected?.status === "rejected" && rejected.reason instanceof ProcurementError);
      assert.equal(rejected.reason.status, 409);
      const before = (await store.suppliers()).total;
      await assert.rejects(store.createSupplier(
        supplierInputSchema.parse({ name: "Não deve persistir", documentType: "CNPJ", document: "98765432000198" }),
        { id: "fixture", name: null as unknown as string },
      ));
      assert.equal((await store.suppliers()).total, before);
    });
    await t.test("exclusão lógica preserva auditoria e protege licitações com contratos", async () => {
      const actor = { id: "fixture", name: "Teste" };
      const linked = await store.tender(detail.tender.id);
      assert.ok(linked);
      const blocked = await request(`${A}/tenders/${linked.id}`, "DELETE", {
        version: linked.version,
        reason: "Solicitação de exclusão",
      });
      assert.equal(blocked.response.status, 409);
      assert.match(blocked.payload.message, /contrato vinculado/i);

      const removable = await store.createTender(
        { ...tenderInput, number: "03/2026" },
        [],
        actor,
      );
      assert.equal((await request(`${A}/tenders/${removable.tender.id}`, "DELETE", {
        version: removable.tender.version,
        reason: "Remoção solicitada pela administração",
      }, "councilor")).response.status, 403);
      assert.equal((await request(`${A}/tenders/${removable.tender.id}`, "DELETE", {
        version: removable.tender.version,
        reason: "Não",
      })).response.status, 400);
      const deleted = await request(`${A}/tenders/${removable.tender.id}`, "DELETE", {
        version: removable.tender.version,
        reason: "Processo cadastrado incorretamente",
      });
      assert.equal(deleted.response.status, 204);
      assert.equal(await store.tender(removable.tender.id), null);
      assert.equal(await store.detail(removable.tender.id, true), null);
      assert.equal((await store.tenders({ q: "03/2026" })).total, 0);
      assert.equal((await store.timeline("tender", removable.tender.id)).at(-1)?.action, "tender.deleted");
    });
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pg.close();
  }
});
