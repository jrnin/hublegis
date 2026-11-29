// Actual production UI and API/store implementation, isolated PostgreSQL,
// in-memory files and test-only authentication. Never changes live accounts.
import assert from "node:assert/strict";
import path from "node:path";
import { readFile } from "node:fs/promises";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { chromium, type Locator } from "playwright-core";
import { createProcurementRouter } from "../server/procurement/http";
import { ProcurementStore, PROCUREMENT_WRITE_LOCK } from "../server/procurement/store";
import { ContractNotices } from "../server/procurement/notices";
import { saoPauloToday } from "../shared/procurement";

const pg = new PGlite();
await pg.exec(await readFile("migrations/0009_procurement.sql", "utf8"));
await pg.exec(await readFile("migrations/0011_contract_amendments.sql", "utf8"));
await pg.exec(await readFile("migrations/0010_contract_notices.sql", "utf8"));
const sql = {
  async query(text: string, params: unknown[] = []) { return (await pg.query(text, params)).rows; },
  async lockedWrite(text: string, params: unknown[]) {
    return pg.transaction(async (tx) => { await tx.query(PROCUREMENT_WRITE_LOCK); return (await tx.query(text, params)).rows; });
  },
};
const store = new ProcurementStore(sql);
const sentNotices: string[] = [];
const notices = new ContractNotices(sql, {
  async send(_payload, key) { sentNotices.push(key); return "provider-e2e-id"; },
  async status() { return "delivered"; },
});
const blobs = new Map<string, Buffer>();
let role = "admin";
const app = express();
app.use(express.json());
app.get("/api/auth/user", (_req, res) => res.json({ id: "fixture-staff", name: "Equipe de teste", email: "fixture@example.test", role, isActive: true }));
app.use(createProcurementRouter({
  store, notices, authenticate: (_req, _res, next) => next(),
  async resolveActor() { return { id: "fixture-staff", name: "Equipe de teste", role }; },
  files: {
    async save(id, data) { const key = `fixture/${id}`; blobs.set(key, Buffer.from(data)); return key; },
    async remove(key) { blobs.delete(key); },
    async open(key) { const bytes = blobs.get(key)!; return (async function* () { yield bytes; })(); },
  },
}));
app.get("/api/public/site-popup", (_req, res) => res.json(null));
app.get("/api/weather/current", (_req, res) => res.json({ icon: "01d", temperature: 25, weatherDescription: "Dados de teste", timestamp: new Date().toISOString() }));
app.get("/api/public/news", (_req, res) => res.json({ articles: [], pagination: { page: 1, totalPages: 0 } }));
app.get("/api/public/documents", (_req, res) => res.json({ documents: [], total: 0 }));
app.get("/api/public/legislative-activities", (_req, res) => res.json({ activities: [], total: 0 }));
app.get("/api", (_req, res) => res.json([]));
app.use("/api", (_req, res) => res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise<void>((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? "/repl/tools/bin/chromium",
  headless: true, args: ["--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(12000);
const errors: string[] = [];
page.on("pageerror", (error) => errors.push(error.message));
await page.addInitScript({ content: "window.VLibras = { Widget: function () {} };" });
await page.route(/youtube\.com|vlibras\.gov\.br/, (route) => route.abort());
const today = saoPauloToday();
const plus = (amount: number) => new Date(Date.parse(`${today}T12:00:00Z`) + amount * 86400000).toISOString().slice(0, 10);
const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n");
async function choose(control: Locator, value: string) {
  await control.click();
  await page.getByRole("option", { name: value, exact: true }).click();
}
async function reason(text: string) {
  await page.getByLabel(/Justificativa da alteração/).fill(text);
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
}
try {
  await page.goto(`${base}/procurement?tab=suppliers`);
  await page.getByRole("button", { name: "Cadastrar fornecedor", exact: true }).click();
  await page.getByLabel(/Razão social \/ nome/).fill("Fornecedor E2E Ltda");
  await page.getByLabel(/^CNPJ/).fill("12345678000195");
  await page.getByLabel(/^E-mail/).fill("privado-e2e@example.test");
  await page.getByRole("button", { name: "Salvar fornecedor", exact: true }).click();
  await page.getByText("Fornecedor E2E Ltda", { exact: true }).first().waitFor();
  assert.equal((await store.suppliers()).total, 1);
  console.log("OK: fornecedor criado pela interface.");

  await page.goto(`${base}/procurement/new`);
  await page.getByText("0%", { exact: true }).waitFor();
  await page.getByRole("button", { name: /Próxima|Avançar/ }).click();
  await page.getByText("Campo obrigatório.", { exact: true }).first().waitFor();
  await page.getByLabel(/Número da licitação/).fill("E2E-001");
  await page.getByLabel(/Processo administrativo/).fill("PA-E2E-001");
  await page.getByRole("button", { name: /Próxima|Avançar/ }).click();
  await page.getByLabel(/Objeto \/ descrição/).fill("Aquisição de equipamentos institucionais para teste isolado");
  await page.getByLabel(/Valor estimado/).fill("125000,50");
  await page.getByLabel("Administração", { exact: true }).locator("..").click();
  assert.equal(await page.getByLabel("Administração", { exact: true }).isChecked(), true);
  await page.getByLabel(/Ficha orçamentária/).fill("45");
  await page.getByLabel(/Dotação orçamentária/).fill("01.031.0001.2001.339030");
  await page.getByRole("button", { name: /Próxima|Avançar/ }).click();
  await page.getByLabel(/Data de publicação/).fill(today);
  await page.getByLabel(/Data da sessão/).fill(plus(10));
  await page.getByLabel(/Horário/).fill("09:30");
  await page.getByLabel(/Local/).fill("Sede da Câmara Municipal de Urânia");
  await page.locator('input[type="file"]').setInputFiles({ name: "edital-e2e.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.getByText("edital-e2e.pdf", { exact: true }).waitFor();
  await page.getByRole("button", { name: /Próxima|Avançar/ }).click();
  await page.getByText("90%", { exact: true }).waitFor();
  await page.getByRole("button", { name: /Concluir cadastro|Finalizar cadastro|Cadastrar licitação/ }).click();
  await page.getByText("100%", { exact: true }).waitFor();
  await page.waitForURL(/\/procurement\/[0-9a-f-]{36}$/);
  const tender = (await store.tenders({ q: "E2E-001" })).items[0];
  assert.ok(tender);
  assert.equal(tender.status, "Em andamento");
  assert.equal(tender.estimatedValue, "125000.50");
  assert.equal((await store.attachments(tender.id)).length, 1);
  console.log("OK: wizard validado, 0–100%, licitação e documento persistidos.");

  await page.getByRole("button", { name: "Alterar status", exact: true }).click();
  await choose(page.getByRole("dialog").getByRole("combobox").first(), "Homologada");
  await reason("Homologação formal após julgamento do processo");
  await page.getByText("Homologada", { exact: true }).first().waitFor();
  await page.getByRole("button", { name: "Registrar vencedor", exact: true }).click();
  await choose(page.getByRole("dialog").getByRole("combobox").first(), "Fornecedor E2E Ltda");
  await reason("Fornecedor vencedor da licitação homologada");
  await page.getByText("Fornecedor E2E Ltda", { exact: true }).first().waitFor();
  assert.ok((await store.tender(tender.id))?.winnerSupplierId);
  console.log("OK: status e vencedor escolhidos em confirmações acessíveis.");

  await page.getByRole("link", { name: "Vincular contrato", exact: true }).click();
  await page.getByRole("heading", { name: "Novo contrato", exact: true }).waitFor();
  await page.getByLabel(/Número do contrato/).fill("CT-E2E-001");
  await page.getByLabel(/^Valor \(R\$\)/).fill("120000,00");
  await page.getByLabel(/^Descrição/).fill("Contrato de fornecimento de equipamentos");
  await page.getByLabel(/Data de assinatura/).fill(today);
  await page.getByLabel(/Início da vigência/).fill(today);
  await page.getByLabel(/Fim da vigência/).fill(plus(20));
  await page.getByRole("button", { name: "Salvar contrato", exact: true }).click();
  await page.getByRole("button", { name: "Editar CT-E2E-001", exact: true }).waitFor();
  let contract = (await store.contracts()).items[0];
  assert.equal(contract.validity, "A vencer");
  assert.equal(contract.tenderId, tender.id);
  assert.equal(contract.supplierId, (await store.tender(tender.id))?.winnerSupplierId);
  await page.getByRole("heading", { name: "Avisos de vencimento", exact: true }).waitFor();
  await page.getByLabel("E-mail remetente verificado", { exact: false }).fill("contracts-e2e@example.test");
  await page.getByLabel("Destinatários", { exact: false }).fill("owner-e2e@example.test\nOWNER-E2E@example.test");
  await page.getByRole("checkbox", { name: "Ativar avisos de vencimento" }).check();
  await page.getByRole("button", { name: "Salvar configurações", exact: true }).click();
  await page.getByText(/Configurações salvas/).waitFor();
  assert.deepEqual((await notices.settings()).recipients, ["owner-e2e@example.test"]);
  await notices.prepare(today);
  const notice = await notices.claim(today); assert.ok(notice);
  await notices.deliver(notice, today);
  await page.getByRole("button", { name: "Atualizar histórico", exact: true }).click();
  await page.getByText("Aceito pelo provedor", { exact: true }).waitFor();
  assert.equal(sentNotices.length, 1);
  await page.getByText("Ver registros", { exact: true }).click();
  await page.getByText("provider-e2e-id", { exact: true }).waitFor();
  await page.reload();
  await page.getByRole("checkbox", { name: "Ativar avisos de vencimento" }).waitFor();
  assert.ok(await page.getByRole("checkbox", { name: "Ativar avisos de vencimento" }).isChecked());
  assert.equal(await page.getByLabel("Destinatários", { exact: false }).inputValue(), "owner-e2e@example.test");
  console.log("OK: configuração privada persiste e histórico distingue aceite de entrega.");
  await page.getByRole("button", { name: `Editar ${contract.number}`, exact: true }).click();
  await page.getByLabel(/Fim da vigência/).fill(plus(100));
  await page.getByLabel(/Justificativa da alteração/).fill("Prorrogação formalizada com justificativa administrativa");
  await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await page.getByRole("heading", { name: `Editar contrato ${contract.number}` }).waitFor({ state: "hidden" });
  contract = (await store.contracts()).items[0];
  assert.equal(contract.validity, "Vigente");
  assert.equal(contract.daysRemaining, 100);
  console.log("OK: contrato vinculado, vencimento próximo e prorrogação rastreável.");

  await page.goto(`${base}/procurement/${tender.id}`);
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await choose(page.getByRole("dialog").getByRole("combobox").first(), "Extrato");
  await page.getByLabel(/Descrição/).fill("Extrato republicado com identificação corrigida");
  await page.getByLabel(/^Justificativa/).fill("Correção da classificação do documento publicado");
  await page.getByRole("button", { name: "Salvar documento", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal((await store.attachments(tender.id))[0].type, "Extrato");
  await page.getByRole("button", { name: "Retirar", exact: true }).click();
  await reason("Documento substituído; original mantido no histórico");
  await page.getByText("Retirado", { exact: true }).first().waitFor();
  const original = (await store.attachments(tender.id))[0];
  assert.ok(original.withdrawnAt);
  const download = await page.request.get(`${base}${original.url}?download=1`);
  assert.deepEqual(await download.body(), pdf);
  assert.ok(await page.getByText("Ver dados da alteração", { exact: true }).count());
  console.log("OK: edição e retirada de anexo preservam original e auditoria.");

  // Register a real legal term explicitly; the previous historical edit remains separate.
  await page.getByRole("button", { name: "Adicionar documento", exact: true }).click();
  await page.getByLabel(/^Arquivo/).setInputFiles({ name: "termo-aditivo-e2e.pdf", mimeType: "application/pdf", buffer: pdf });
  await choose(page.getByRole("dialog").getByRole("combobox").first(), "Aditivo");
  await choose(page.getByLabel(/Contrato vinculado/), `${contract.number} — ${contract.supplierName}`);
  await page.getByRole("button", { name: "Salvar documento", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.goto(`${base}/procurement?tab=contracts`);
  await page.getByRole("button", { name: "Aditivos", exact: true }).click();
  await page.getByText("Nenhum termo aditivo registrado", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Registrar termo", exact: true }).click();
  await page.getByLabel(/Número do termo/).fill("TA-E2E-001");
  await choose(page.getByLabel(/Natureza/), "Prazo e valor");
  await page.getByLabel(/Novo término da vigência/).fill(plus(160));
  await choose(page.getByLabel(/Operação financeira/), "Acréscimo");
  await page.getByLabel(/Valor da alteração/).fill("1500,25");
  await page.getByLabel(/Descrição e justificativa/).fill("Termo de prazo e valor revisado pela administração");
  await page.getByRole("checkbox", { name: /termo-aditivo-e2e.pdf/ }).check();
  assert.equal(await page.getByRole("button", { name: "Registrar aditivo", exact: true }).isEnabled(), false);
  await page.getByRole("checkbox", { name: /Confirmo que os dados e documentos/ }).check();
  await page.getByRole("button", { name: "Registrar aditivo", exact: true }).click();
  await page.getByRole("heading", { name: "TA-E2E-001", exact: true }).waitFor();
  contract = (await store.contracts()).items[0];
  assert.equal(contract.value, "121500.25");
  assert.equal(contract.daysRemaining, 160);
  assert.equal(contract.original?.value, "120000.00");
  assert.equal(contract.original?.endDate, plus(20));
  assert.equal((await store.amendments(contract.id)).length, 1);
  assert.equal((await store.amendments(contract.id))[0].before.endDate, plus(100));
  console.log("OK: termo cadastrado pela interface com conferência, documentos e efeitos exatos.");

  await page.goto(`${base}/licitacoes/${tender.id}`);
  await page.getByRole("heading", { name: "Linha do tempo", exact: true }).waitFor();
  await page.getByRole("button", { name: "Consultar termos aditivos", exact: true }).click();
  await page.getByRole("heading", { name: "TA-E2E-001", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Registrar termo", exact: true }).count(), 0);
  assert.match(await page.locator("main").innerText(), /Fornecedor E2E Ltda/);
  assert.match(await page.locator("main").innerText(), /CT-E2E-001/);
  assert.match(await page.locator("main").innerText(), /Retirado/);
  assert.equal(await page.getByText("Ver dados da alteração", { exact: true }).count(), 0);
  assert.ok(!(await page.locator("main").innerText()).includes("privado-e2e@example.test"));
  await page.setViewportSize({ width: 402, height: 874 });
  await page.reload();
  await page.getByRole("heading", { name: "Linha do tempo", exact: true }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), "A página pública não deve transbordar no celular.");
  await page.goto(`${base}/licitacoes`);
  await page.getByPlaceholder(/Buscar/).fill("sem-resultados-e2e");
  await page.getByText("Nenhum processo encontrado", { exact: true }).waitFor();
  await page.getByPlaceholder(/Buscar/).fill("E2E-001");
  await page.getByRole("link", { name: "Ver processo", exact: true }).waitFor();
  await page.goto(`${base}/contratos`);
  await page.getByPlaceholder(/Buscar/).fill("sem-resultados-e2e");
  await page.getByText("Nenhum contrato encontrado", { exact: true }).waitFor();
  await page.getByPlaceholder(/Buscar/).fill("PA-E2E-001");
  await page.getByText("CT-E2E-001", { exact: false }).first().waitFor();
  await page.getByRole("button", { name: "Consultar termos aditivos", exact: true }).click();
  await page.getByRole("heading", { name: "TA-E2E-001", exact: true }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2));
  console.log("OK: processo público, arquivos, vigência, busca e celular.");

  role = "councilor";
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}/procurement`);
  await page.getByText("E2E-001", { exact: false }).first().waitFor();
  assert.equal(await page.getByRole("link", { name: "Nova licitação", exact: true }).count(), 0);
  await page.goto(`${base}/procurement/${tender.id}`);
  await page.getByText("E2E-001", { exact: false }).first().waitFor();
  assert.equal(await page.getByRole("button", { name: "Alterar status", exact: true }).count(), 0);
  await page.goto(`${base}/procurement?tab=contracts&newContract=1&tenderId=${tender.id}`);
  await page.getByText("Consulta somente leitura", { exact: true }).waitFor();
  assert.equal(await page.getByRole("heading", { name: "Avisos de vencimento", exact: true }).count(), 0);
  await page.getByRole("row", { name: /CT-E2E-001/ }).waitFor();
  await page.getByRole("button", { name: "Aditivos", exact: true }).click();
  await page.getByRole("heading", { name: "TA-E2E-001", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Registrar termo", exact: true }).count(), 0);
  assert.equal(await page.getByRole("dialog").count(), 0);
  await page.goto(`${base}/procurement/new`);
  await page.getByText(/apenas|permissão|restrit|somente/i).first().waitFor();
  assert.equal(await page.getByRole("button", { name: /Concluir cadastro|Cadastrar licitação/ }).count(), 0);
  assert.deepEqual(errors, [], `Erros de renderização: ${errors.join("; ")}`);
  console.log("OK: usuário sem permissão tem somente consulta. Nenhum erro de renderização.");
} catch (error) {
  console.error("Tela no momento da falha:", (await page.locator("body").innerText()).slice(-9000));
  console.error("Erros do navegador:", errors);
  throw error;
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pg.close();
}
