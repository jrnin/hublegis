import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { ContractNotices, ResendContractDelivery, type NoticeDelivery } from "./notices";
import { ProcurementStore, PROCUREMENT_WRITE_LOCK, type ProcurementSql } from "./store";
import { createProcurementRouter } from "./http";
import { contractNoticeSettingsSchema, saoPauloToday } from "../../shared/procurement";

const day = "2026-10-22";
const supplierId = "10000000-0000-4000-8000-000000000001";
const tenderId = "10000000-0000-4000-8000-000000000002";
const contractId = "10000000-0000-4000-8000-000000000003";
const settings = { enabled: true, sender: "contracts@example.test", recipients: ["owner@example.test"] };
const actor = { id: "admin-fixture", name: "Administração" };

test("configuração exige remetente e destinatários, normaliza e elimina duplicados", () => {
  assert.equal(contractNoticeSettingsSchema.safeParse({ ...settings, sender: "" }).success, false);
  assert.equal(contractNoticeSettingsSchema.safeParse({ ...settings, recipients: [] }).success, false);
  assert.equal(contractNoticeSettingsSchema.safeParse({ ...settings, recipients: ["not-email"] }).success, false);
  assert.deepEqual(contractNoticeSettingsSchema.parse({ ...settings, recipients: ["A@example.test", " a@example.test "] }).recipients, ["a@example.test"]);
  assert.equal(saoPauloToday(new Date("2026-10-23T02:59:00Z")), day);
});

test("fila de avisos, vigência, recuperação e privacidade em PostgreSQL isolado", async t => {
  const pg = new PGlite();
  t.after(() => pg.close());
  await pg.exec(await readFile("migrations/0009_procurement.sql", "utf8"));
  await pg.exec(await readFile("migrations/0011_contract_amendments.sql", "utf8"));
  await pg.exec(await readFile("migrations/0010_contract_notices.sql", "utf8"));
  const sql: ProcurementSql = {
    async query(text, params = []) { return (await pg.query(text, params)).rows; },
    async lockedWrite(text, params) {
      return pg.transaction(async tx => {
        await tx.query(PROCUREMENT_WRITE_LOCK);
        return (await tx.query(text, params)).rows;
      });
    },
  };
  const sends: { payload: unknown; key: string }[] = [];
  let fail = false, providerStatus = "delivered";
  const delivery: NoticeDelivery = {
    async send(payload, key) {
      sends.push({ payload, key });
      if (fail) throw new Error("Resend HTTP 503");
      return "provider-message-id";
    },
    async status() { return providerStatus; },
  };
  const notices = new ContractNotices(sql, delivery);
  const store = new ProcurementStore(sql);
  async function reset(data = {}) {
    sends.length = 0; fail = false;
    await pg.exec("TRUNCATE procurement_contract_notices,procurement_notice_settings,procurement_events,procurement_contracts,procurement_tenders,procurement_suppliers CASCADE");
    await pg.query("INSERT INTO procurement_suppliers(id,data) VALUES($1,$2)", [supplierId, JSON.stringify({ name: "Fornecedor", documentType: "CPF", document: "12345678901", email: "supplier-private@example.test", phone: "private" })]);
    await pg.query("INSERT INTO procurement_tenders(id,data,winner_supplier_id,status) VALUES($1,$2,$3,'Homologada')",
      [tenderId, JSON.stringify({ number: "1", year: 2026, description: "Objeto", administrativeProcess: "1" }), supplierId]);
    await pg.query("INSERT INTO procurement_contracts(id,tender_id,supplier_id,data) VALUES($1,$2,$3,$4)",
      [contractId, tenderId, supplierId, JSON.stringify({
        number: "01", description: "Serviços", value: "100", signatureDate: "2026-01-01",
        startDate: "2026-01-01", endDate: "2026-11-21", status: "Ativo", alertDays: 30, ...data,
      })]);
    await notices.configure(settings, actor.id);
  }
  async function sendOne() {
    const n = await notices.claim(day);
    assert.ok(n);
    await notices.deliver(n, day);
    return n;
  }
  await t.test("limite de antecedência, vencimento, início futuro e contratos inativos", async () => {
    for (const [data, expected] of [
      [{ endDate: "2026-11-22" }, 0], [{ endDate: "2026-11-21" }, 1],
      [{ endDate: day }, 1], [{ endDate: "2026-10-21" }, 0],
      [{ startDate: "2026-10-23" }, 0], [{ status: "Encerrado" }, 0], [{ status: "Rescindido" }, 0],
      [{ endDate: "2026-11-01", alertDays: 5 }, 0],
    ] as const) {
      await reset(data);
      await notices.prepare(day);
      assert.equal((await notices.history()).length, expected, JSON.stringify(data));
    }
  });
  await t.test("rotinas concorrentes não duplicam mensagens; aceite e entrega são diferentes", async () => {
    await reset(); await Promise.all([notices.prepare(day), notices.prepare(day)]);
    const claims = await Promise.all([notices.claim(day), notices.claim(day)]);
    assert.equal(claims.filter(Boolean).length, 1);
    await notices.deliver(claims.find(Boolean)!, day);
    assert.equal((await notices.history())[0].status, "accepted");
    await notices.prepare(day);
    assert.equal(await notices.claim(day), undefined);
    assert.equal(sends.length, 1);
    await pg.exec("UPDATE procurement_contract_notices SET next_attempt_at=now()-interval '1 minute'");
    await notices.reconcile();
    assert.equal((await notices.history())[0].status, "delivered");
  });
  await t.test("falhas mantêm payload/chave, histórico e intervalo entre tentativas", async () => {
    await reset(); await notices.prepare(day);
    fail = true; await sendOne();
    let history = (await notices.history())[0];
    assert.equal(history.status, "retry"); assert.equal(history.attempts, 1);
    assert.match(history.lastError!, /503/);
    assert.equal(await notices.claim(day), undefined);
    await notices.configure({ ...settings, sender: "changed@example.test" }, actor.id);
    await pg.exec("UPDATE procurement_contract_notices SET next_attempt_at=now()-interval '1 minute'");
    fail = false; await sendOne();
    history = (await notices.history())[0];
    assert.equal(history.attempts, 2); assert.equal(history.attemptLog.length, 4);
    assert.deepEqual(sends[0], sends[1]); // immutable payload and provider idempotency key
  });
  await t.test("recuperação de interrupção respeita lease e janela segura de idempotência", async () => {
    await reset(); await notices.prepare(day);
    const original = await notices.claim(day); assert.ok(original);
    assert.equal(await notices.claim(day), undefined);
    await pg.exec("UPDATE procurement_contract_notices SET lease_until=now()-interval '1 minute'");
    const recovered = await notices.claim(day); assert.ok(recovered);
    assert.notEqual(recovered.token, original.token);
    await notices.deliver(original, day); assert.equal(sends.length, 0);
    await notices.deliver(recovered, day); assert.equal(sends.length, 1);
    await reset(); await notices.prepare(day); await notices.claim(day);
    await pg.exec("UPDATE procurement_contract_notices SET lease_until=now()-interval '1 minute',first_attempt_at=now()-interval '24 hours'");
    await notices.prepare(day);
    assert.equal((await notices.history())[0].status, "failed");
    assert.equal(await notices.claim(day), undefined);
  });
  await t.test("cinco falhas encerram tentativas sem reiniciar a chave", async () => {
    await reset(); await notices.prepare(day); fail = true;
    for (let i = 0; i < 5; i++) {
      await pg.exec("UPDATE procurement_contract_notices SET next_attempt_at=now()-interval '1 minute'");
      await sendOne();
    }
    assert.equal((await notices.history())[0].status, "failed");
    assert.equal(await notices.claim(day), undefined);
    assert.equal(new Set(sends.map(s => s.key)).size, 1);
  });
  await t.test("prorrogação cancela aviso antigo e gera outro apenas no novo período", async () => {
    await reset(); await notices.prepare(day);
    const old = await notices.claim(day); assert.ok(old);
    const c = (await store.contract(contractId))!;
    const { number, description, value, signatureDate, startDate, status, alertDays } = c;
    await store.updateContract(c.id, c.version, {
      tenderId, supplierId, number, description, value, signatureDate, startDate, status, alertDays, endDate: "2026-12-31",
    }, actor, "Prorrogação justificada");
    await notices.deliver(old, day); assert.equal(sends.length, 0);
    await notices.prepare(day); assert.equal(await notices.claim(day), undefined);
    await notices.prepare("2026-12-01");
    const next = await notices.claim("2026-12-01"); assert.ok(next);
    await notices.deliver(next, "2026-12-01"); assert.equal(sends.length, 1);
    assert.match(JSON.stringify(sends[0].payload), /2026-12-31/);
    assert.equal((await notices.history()).length, 2);
  });
  await t.test("encerramento, rescisão, remoção de destinatário e desativação suspendem até aviso já reservado", async () => {
    for (const action of ["Encerrado", "Rescindido", "disabled", "removed"]) {
      await reset(); await notices.prepare(day);
      const n = await notices.claim(day); assert.ok(n);
      if (action === "disabled") await notices.configure({ ...settings, enabled: false }, actor.id);
      else if (action === "removed") await notices.configure({ ...settings, recipients: ["other@example.test"] }, actor.id);
      else await pg.query("UPDATE procurement_contracts SET data=data||$1::jsonb", [JSON.stringify({ status: action })]);
      await notices.deliver(n, day); assert.equal(sends.length, 0);
      assert.equal((await notices.history())[0].status, "cancelled");
    }
  });
  await t.test("novo destinatário recebe um aviso separado e devolução é registrada", async () => {
    await reset(); await notices.prepare(day); await sendOne();
    await notices.configure({ ...settings, recipients: [...settings.recipients, "second@example.test"] }, actor.id);
    await notices.prepare(day); await sendOne();
    assert.equal(sends.length, 2);
    providerStatus = "bounced";
    await pg.exec("UPDATE procurement_contract_notices SET next_attempt_at=now()-interval '1 minute'");
    await notices.reconcile();
    assert.ok((await notices.history()).every(n => n.status === "bounced"));
  });
  await t.test("aviso aceito não repete ao alterar antecedência; novo vencimento tem identidade própria", async () => {
    await reset(); await notices.prepare(day); await sendOne();
    await pg.exec(`UPDATE procurement_contracts SET data=data||'{"alertDays":90}'::jsonb`);
    await notices.prepare(day);
    assert.equal(await notices.claim(day), undefined);
    await pg.exec(`UPDATE procurement_contracts SET data=data||'{"endDate":"2026-12-01"}'::jsonb`);
    await notices.prepare(day); await sendOne();
    assert.notEqual(sends[0].key, sends[1].key);
    assert.equal((await notices.history()).length, 2);
  });
  await t.test("consulta de entrega falha sem perder o aceite e abertura confirma entrega", async () => {
    await reset(); await notices.prepare(day); await sendOne();
    const failedLookup = new ContractNotices(sql, { ...delivery, async status() { throw new Error("Unavailable"); } });
    await pg.exec("UPDATE procurement_contract_notices SET next_attempt_at=now()-interval '1 minute'");
    await failedLookup.reconcile();
    let h = (await notices.history())[0];
    assert.equal(h.status, "accepted");
    assert.match(h.lastError!, /consultar a entrega/);
    await pg.exec("UPDATE procurement_contract_notices SET next_attempt_at=now()-interval '1 minute'");
    providerStatus = "opened";
    await notices.reconcile();
    h = (await notices.history())[0];
    assert.equal(h.status, "delivered"); assert.equal(h.lastError, null);
  });
  await t.test("somente administrador configura/consulta avisos e nenhum dado privado chega ao público", async () => {
    await reset(); await notices.prepare(day); await sendOne();
    let role = "admin", signedIn = true;
    const app = express(); app.use(express.json());
    app.use(createProcurementRouter({
      store, notices,
      authenticate: (_req, res, next) => signedIn ? next() : void res.status(401).json({ message: "Login necessário" }),
      async resolveActor() { return { ...actor, role }; },
      files: { async save() { return ""; }, async remove() {}, async open() { throw new Error("unused"); } },
    }));
    const server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.once("listening", resolve));
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    try {
      assert.equal((await fetch(`${base}/api/admin/procurement/notices`)).status, 200);
      role = "staff";
      assert.equal((await fetch(`${base}/api/admin/procurement/notices`)).status, 403);
      assert.equal((await fetch(`${base}/api/admin/procurement/notices/settings`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings),
      })).status, 403);
      signedIn = false;
      assert.equal((await fetch(`${base}/api/admin/procurement/notices`)).status, 401);
      for (const path of ["/contracts", `/tenders/${tenderId}`]) {
        const response = await fetch(`${base}/api/public/procurement${path}`);
        assert.equal(response.status, 200);
        assert.doesNotMatch(await response.text(), /owner@example|supplier-private|contracts@example|attemptLog|provider-message-id|payload|lastError/);
      }
      assert.equal((await fetch(`${base}/api/public/procurement/notices`)).status, 404);
    } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
  });
});

test("adaptador Resend transmite Idempotency-Key e consulta confirmação real", async () => {
  const delivery = new ResendContractDelivery();
  const requests: { path: string; options: any }[] = [];
  // Fake only the provider boundary; no external emails in tests.
  (delivery as any).connectors = { async proxy(_name: string, path: string, options: any) {
    requests.push({ path, options });
    return new Response(JSON.stringify(path === "/emails" ? { id: "message-id" } : { last_event: "delivered" }));
  } };
  assert.equal(await delivery.send({ from: settings.sender, to: settings.recipients, subject: "Aviso", text: "Texto" }, "stable-key"), "message-id");
  assert.equal(requests[0].options.headers["Idempotency-Key"], "stable-key");
  assert.equal(await delivery.status("message-id"), "delivered");
});
