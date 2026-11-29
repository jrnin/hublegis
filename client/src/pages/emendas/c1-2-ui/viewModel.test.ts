import assert from "node:assert/strict";
import test from "node:test";
import {
  authorDisplayNames,
  canEditDraft,
  configuredStatusLabel,
  formatMoneyExact,
  formatTotals,
  isValidExactDecimal,
  patchListQuery,
} from "./viewModel";
import type { DraftListQuery, DraftReferences } from "./types";

const references: DraftReferences = {
  municipality: { id: "synthetic-municipality", name: "Município sintético" },
  organization: { id: "synthetic-organization", name: "Organização sintética" },
  exercises: [{ year: 2026, label: "Exercício sintético" }],
  authors: [{ id: "synthetic-author", displayName: "Autoria sintética" }],
  units: [{
    id: "synthetic-unit",
    displayName: "Unidade sintética",
    recipientKind: "other",
    externalReference: "synthetic-unit-ref",
  }],
  currencies: [{ code: "BRL", fractionDigits: 2 }],
  statuses: [{ value: "elaboration", label: "Rótulo homologado de teste" }],
};

test("formats minor units exactly without floating-point conversion", () => {
  assert.equal(formatMoneyExact({
    amountMinorUnits: 123456789,
    currency: "BRL",
    fractionDigits: 2,
  }), "BRL 1.234.567,89");
});

test("formats aggregate values larger than the safe integer range as decimal text", () => {
  assert.equal(formatMoneyExact({
    amountMinorUnits: "900719925474099312",
    currency: "BRL",
    fractionDigits: 2,
  }), "BRL 9.007.199.254.740.993,12");
});

test("formats negative and zero-scale exact amounts", () => {
  assert.equal(formatMoneyExact({
    amountMinorUnits: -12345,
    currency: "BRL",
    fractionDigits: 2,
  }), "−BRL 123,45");
  assert.equal(formatMoneyExact({
    amountMinorUnits: "12345",
    currency: "BRL",
    fractionDigits: 0,
  }), "BRL 12.345");
});

test("rejects malformed monetary representation and invalid scale", () => {
  assert.equal(formatMoneyExact({
    amountMinorUnits: "1.5",
    currency: "BRL",
    fractionDigits: 2,
  }), "Valor indisponível");
  assert.equal(formatMoneyExact({
    amountMinorUnits: 12,
    currency: "brl",
    fractionDigits: 2,
  }), "Valor indisponível");
  assert.equal(formatMoneyExact({
    amountMinorUnits: 12,
    currency: "BRL",
    fractionDigits: 10,
  }), "Valor indisponível");
});

test("keeps totals separated by currency instead of combining unlike units", () => {
  assert.equal(formatTotals([
    { amountMinorUnits: "1200", currency: "BRL", fractionDigits: 2 },
    { amountMinorUnits: "300", currency: "USD", fractionDigits: 2 },
  ]), "BRL 12,00 · USD 3,00");
});

test("renders an unavailable marker rather than implying a zero total", () => {
  assert.equal(formatTotals(null), "—");
  assert.equal(formatTotals([]), "—");
});

test("uses only status labels supplied by approved references", () => {
  assert.equal(configuredStatusLabel("elaboration", references), "Rótulo homologado de teste");
});

test("does not expose an unconfigured internal status code as a label", () => {
  assert.equal(configuredStatusLabel("completion", references), "Situação sem rótulo validado");
});

test("resolves author IDs to the institution's display names", () => {
  assert.equal(authorDisplayNames(["synthetic-author"], references), "Autoria sintética");
});

test("does not expose an unknown opaque author identifier", () => {
  assert.equal(authorDisplayNames(["opaque-unknown-id"], references), "Autoria não disponível");
  assert.equal(authorDisplayNames(["opaque-unknown-id"], references).includes("opaque-unknown-id"), false);
});

test("enables editing only for the exact draft state", () => {
  assert.equal(canEditDraft("elaboration"), true);
  assert.equal(canEditDraft("proposition"), false);
  assert.equal(canEditDraft(undefined), false);
});

test("resets pagination when a search or filter changes", () => {
  const current: DraftListQuery = {
    q: "",
    exerciseYear: 2026,
    status: "elaboration",
    page: 4,
    pageSize: 10,
  };
  assert.deepEqual(patchListQuery(current, { q: "objeto" }), {
    ...current,
    q: "objeto",
    page: 1,
  });
  assert.equal(patchListQuery(current, { exerciseYear: undefined }).page, 1);
  assert.equal(patchListQuery({ ...current, status: undefined }, { status: "elaboration" }).page, 1);
});

test("page navigation preserves the requested page", () => {
  const query: DraftListQuery = { q: "", page: 2, pageSize: 10 };
  assert.equal(patchListQuery(query, { page: 3 }).page, 3);
});

test("accepts exact decimal text only within the configured scale", () => {
  assert.equal(isValidExactDecimal("1234.5", 2), true);
  assert.equal(isValidExactDecimal("-0.25", 2), true);
  assert.equal(isValidExactDecimal("1234", 0), true);
  assert.equal(isValidExactDecimal("1.234", 2), false);
  assert.equal(isValidExactDecimal("1,23", 2), false);
  assert.equal(isValidExactDecimal("01.00", 2), false);
});

test("rejects values outside the integer-safe range without rounding", () => {
  assert.equal(isValidExactDecimal("90071992547409.91", 2), true);
  assert.equal(isValidExactDecimal("90071992547409.92", 2), false);
});
