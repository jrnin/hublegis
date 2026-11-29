import assert from "node:assert/strict";
import { test } from "node:test";
import { brlInputToMinorUnits } from "./money";

test("converte valores brasileiros em centavos sem arredondar", () => {
  assert.equal(brlInputToMinorUnits("250.000,00", "Total"), 25_000_000);
  assert.equal(brlInputToMinorUnits("74.577,70", "Transferência"), 7_457_770);
  assert.equal(brlInputToMinorUnits("12.3", "Valor"), 1_230);
  assert.equal(brlInputToMinorUnits("0", "Valor"), 0);
});

test("aceita transferência vazia apenas como campo opcional", () => {
  assert.equal(brlInputToMinorUnits("", "Transferência", true), null);
  assert.throws(() => brlInputToMinorUnits("", "Total"), /Total/);
});

test("rejeita valores negativos, mais de duas casas e separadores inválidos", () => {
  assert.throws(() => brlInputToMinorUnits("-1,00", "Total"), /Total/);
  assert.throws(() => brlInputToMinorUnits("1,234", "Total"), /Total/);
  assert.throws(() => brlInputToMinorUnits("1.23,45", "Total"), /Total/);
});
