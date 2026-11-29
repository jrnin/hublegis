// Real application transport/storage probe. Creates only a private, uniquely
// named supplier fixture and an unregistered object, then removes both.
import assert from "node:assert/strict";
import { randomUUID, randomInt } from "node:crypto";
import { neonSql } from "../server/db";
import { ProcurementStore, PROCUREMENT_WRITE_LOCK } from "../server/procurement/store";
import { CloudProcurementFiles } from "../server/procurement/files";
import { supplierInputSchema } from "../shared/procurement";

if (process.env.NODE_ENV === "production") throw new Error("Verificação permitida somente no desenvolvimento.");
const store = new ProcurementStore({
  query: (text, params = []) => neonSql(text, params),
  async lockedWrite(text, params) {
    return (await neonSql.transaction((tx) => [tx(PROCUREMENT_WRITE_LOCK), tx(text, params)]))[1];
  },
});
const name = `__procurement_probe_${randomUUID()}`;
const input = supplierInputSchema.parse({
  name, documentType: "CNPJ", document: String(randomInt(10000000000000, 99999999999999)),
  email: "", phone: "", address: "", active: true,
});
const objects = new CloudProcurementFiles();
let objectPath: string | undefined;
try {
  const supplier = await store.createSupplier(input, { id: "development-probe", name: "Verificação isolada de desenvolvimento" });
  assert.equal(supplier.name, name);
  assert.equal(supplier.active, true);
  const edited = await store.updateSupplier(supplier.id, supplier.version, { ...input, active: false }, { id: "development-probe", name: "Verificação isolada de desenvolvimento" }, "Teste de leitura após gravação no transporte real");
  assert.equal(edited?.version, 2);
  assert.equal(edited?.active, false);
  assert.equal((await store.timeline("supplier", supplier.id)).length, 2);
  console.log("Transporte real: cadastro, edição, booleanos, versão e auditoria confirmados.");
  const bytes = Buffer.from("%PDF-1.4\n%%EOF\n");
  objectPath = await objects.save(randomUUID(), bytes, "application/pdf");
  const chunks: Uint8Array[] = [];
  for await (const chunk of await objects.open(objectPath)) chunks.push(chunk);
  assert.deepEqual(Buffer.concat(chunks), bytes);
  console.log("Armazenamento durável: gravação e leitura do documento confirmadas.");
} finally {
  if (objectPath) await objects.remove(objectPath);
  // Remove only this generated private fixture, never actual application data.
  await neonSql(`WITH target AS MATERIALIZED(SELECT id FROM procurement_suppliers WHERE data->>'name'=$1),
    logs AS(DELETE FROM procurement_events WHERE supplier_id IN(SELECT id FROM target) RETURNING id),
    removed AS(DELETE FROM procurement_suppliers WHERE id IN(SELECT id FROM target) AND (SELECT count(*) FROM logs)>=0 RETURNING id)
    SELECT count(*)::integer AS removed FROM removed`, [name]);
  console.log("Verificação encerrada; registros e arquivo temporários removidos.");
}
