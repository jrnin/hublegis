import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { procurementObjectName, validProcurementObjectName } from "./filePaths";

test("diretório por exercício e processo preserva zeros e remove ano redundante", () => {
  const id = randomUUID();
  assert.equal(procurementObjectName(id, { year: 2026, administrativeProcess: "01/2026" }), `2026/01/${id}`);
  assert.equal(procurementObjectName(id, { year: 2027, administrativeProcess: "002" }), `2027/002/${id}`);
  assert.equal(procurementObjectName(id, { year: 2026, administrativeProcess: " 01 / 2026 " }), `2026/01/${id}`);
  assert.equal(procurementObjectName(id, { year: 2026, administrativeProcess: "01/2025" }), `2026/01-2025/${id}`);
  assert.equal(procurementObjectName(id, { year: 2026, administrativeProcess: "Processo Administração 03/2026" }), `2026/Processo-Administracao-03/${id}`);
});

test("validação permite chaves antigas e novas, sem travessia ou caminhos arbitrários", () => {
  const id = randomUUID();
  assert.ok(validProcurementObjectName(id));
  assert.ok(validProcurementObjectName(`2026/01/${id}`));
  for (const path of [`2026/../${id}`, `2026/%2e%2e/${id}`, `2026/01/${id}/extra`, `2026//${id}`, `0000/01/${id}`, `2026/01/../../${id}`, `/2026/01/${id}`])
    assert.equal(validProcurementObjectName(path), false, path);
  assert.throws(() => procurementObjectName(id, { year: 2026, administrativeProcess: "///" }), /pasta válida/);
  assert.throws(() => procurementObjectName(id, { year: 2026.5, administrativeProcess: "01" }), /exercício/);
});
