// A real R2 transport check with an isolated database and test-only HTTP server.
// It never publishes a procurement record to the application's database.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { CloudProcurementFiles, type ProcurementFiles } from "../server/procurement/files";
import { ProcurementStore, PROCUREMENT_WRITE_LOCK } from "../server/procurement/store";
import { createProcurementRouter } from "../server/procurement/http";
import { saoPauloToday } from "../shared/procurement";

if (process.env.NODE_ENV === "production") throw new Error("Verificação permitida somente no desenvolvimento.");
if (process.env.PROCUREMENT_STORAGE_PROVIDER !== "r2") throw new Error("Cloudflare R2 não foi selecionado.");
const pg = new PGlite();
await pg.exec(await readFile("migrations/0009_procurement.sql", "utf8"));
const store = new ProcurementStore({
  async query(text, params = []) { return (await pg.query(text, params)).rows; },
  async lockedWrite(text, params) {
    return pg.transaction(async (tx) => {
      await tx.query(PROCUREMENT_WRITE_LOCK);
      return (await tx.query(text, params)).rows;
    });
  },
});
const cloud = new CloudProcurementFiles();
const uploadedPaths: string[] = [];
const files: ProcurementFiles = {
  async save(...args) {
    const path = await cloud.save(...args);
    uploadedPaths.push(path);
    return path;
  },
  open: (path) => cloud.open(path),
  remove: (path) => cloud.remove(path),
};
const app = express();
app.use(express.json());
app.use(createProcurementRouter({
  store, files,
  authenticate: (_req, _res, next) => next(),
  async resolveActor() { return { id: "isolated-r2-probe", name: "Verificação isolada R2", role: "admin" }; },
}));
const server = app.listen(0, "127.0.0.1");
await new Promise<void>((resolve) => server.once("listening", resolve));
const address = server.address();
if (!address || typeof address === "string") throw new Error("Servidor de teste indisponível.");
const base = `http://127.0.0.1:${address.port}`;
const binaryPdf = Buffer.concat([Buffer.from("%PDF-1.4\n%"), Buffer.from([226, 227, 207, 211, 0, 128, 255]), Buffer.from("\n%%EOF\n")]);
try {
  const today = saoPauloToday();
  const fd = new FormData();
  fd.set("data", JSON.stringify({
    modality: "Dispensa", number: `VERIFICACAO-R2-${randomUUID()}`, year: Number(today.slice(0, 4)),
    administrativeProcess: `01/${today.slice(0, 4)}`, description: "Verificação de integridade dos anexos no Cloudflare R2",
    judgmentCriterion: "Menor preço", estimatedValue: "1.00", sectors: ["Administração"],
    budgetSheet: "", budgetAllocation: "", publicationDate: today, sessionDate: "", sessionTime: "", location: "Ambiente de teste",
  }));
  fd.set("documents", JSON.stringify([{ type: "Edital", documentDate: today, description: "Arquivo temporário para verificação", contractId: "" }]));
  fd.append("files", new Blob([Uint8Array.from(binaryPdf)], { type: "application/pdf" }), "verificacao-r2.pdf");
  const created = await fetch(`${base}/api/admin/procurement/tenders`, { method: "POST", body: fd });
  const detail = await created.json();
  assert.equal(created.status, 201, JSON.stringify(detail));
  assert.equal(detail.attachments.length, 1);
  assert.equal(uploadedPaths.length, 1);
  assert.ok(uploadedPaths[0].startsWith("r2/"));
    assert.ok(uploadedPaths[0].includes(`/procurement-attachments/${today.slice(0, 4)}/01/`));
  const attachment = detail.attachments[0];
  const download = await fetch(`${base}${attachment.url}?download=1`);
  assert.equal(download.status, 200);
  assert.match(download.headers.get("content-type") ?? "", /application\/pdf/);
  assert.equal(download.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), binaryPdf);
  console.log("OK: cadastro multipart e gravação real no R2; download público com bytes íntegros.");
  const additional = new FormData();
  additional.set("data", JSON.stringify({ type: "Extrato", documentDate: today, description: "Verificação de inclusão posterior", contractId: "" }));
  additional.append("file", new Blob([Uint8Array.from(binaryPdf)], { type: "application/pdf" }), "extrato-verificacao.pdf");
  const added = await fetch(`${base}/api/admin/procurement/tenders/${detail.tender.id}/attachments`, { method: "POST", body: additional });
  assert.equal(added.status, 201);
  assert.equal(uploadedPaths.length, 2);
  assert.ok(uploadedPaths[1].includes(`/procurement-attachments/${today.slice(0, 4)}/01/`));
  assert.notEqual(uploadedPaths[0], uploadedPaths[1]);
  console.log("OK: anexo posterior salvo na mesma pasta de exercício/processo, com identificador único.");
  const withdrawn = await fetch(`${base}/api/admin/procurement/attachments/${attachment.id}/withdraw`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ version: attachment.version, reason: "Verificação de preservação histórica do documento" }),
  });
  assert.equal(withdrawn.status, 200, await withdrawn.text());
  const historical = await fetch(`${base}${attachment.url}`);
  assert.equal(historical.status, 200);
  assert.deepEqual(Buffer.from(await historical.arrayBuffer()), binaryPdf);
  const publicDetail = await (await fetch(`${base}/api/public/procurement/tenders/${detail.tender.id}`)).json();
  assert.ok(publicDetail.attachments[0].withdrawnAt);
  assert.ok(!JSON.stringify(publicDetail).includes(uploadedPaths[0]));
  console.log("OK: original preservado após retirada; consulta pública não expõe o caminho privado.");
} finally {
  try {
    for (const path of uploadedPaths) await cloud.remove(path);
    console.log("Arquivo temporário removido do R2; nenhum processo cadastrado no banco do aplicativo.");
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await pg.close();
  }
}
