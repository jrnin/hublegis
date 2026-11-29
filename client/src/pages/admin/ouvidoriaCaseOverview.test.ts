import assert from "node:assert/strict";
import test from "node:test";
import { caseDeadline, caseMetrics, filterCases, sortCasesByDeadline, type CaseRow } from "./ouvidoriaCaseOverview";

const now = new Date("2026-10-05T01:30:00Z"); // October 4 in São Paulo.
function record(id: string, currentDueAt: string | null, isTerminal: boolean | null = false): CaseRow {
  return { id, protocol: id, domain: "OUVIDORIA", title: "Teste", state: "CUSTOM", stateLabel: "Personalizado",
    isTerminal, unitId: "unit", unitName: "Unidade", isAnonymous: true,
    receivedAt: "2026-10-01T12:00:00Z", currentDueAt };
}

test("deadline badges follow São Paulo civil dates, including midnight boundaries", () => {
  assert.equal(caseDeadline(record("today", "2026-10-05T02:59:00Z"), now).kind, "today");
  assert.equal(caseDeadline(record("tomorrow", "2026-10-05T03:00:00Z"), now).days, 1);
  assert.equal(caseDeadline(record("late", "2026-10-04T02:59:00Z"), now).days, -1);
  assert.equal(caseDeadline(record("seven", "2026-10-11T12:00:00Z"), now).kind, "soon");
  assert.equal(caseDeadline(record("eight", "2026-10-12T12:00:00Z"), now).kind, "on-time");
});

test("configured terminal states are not overdue; absent states or deadlines are explicit", () => {
  assert.equal(caseDeadline(record("closed", "2026-09-01T12:00:00Z", true), now).kind, "closed");
  assert.equal(caseDeadline(record("unknown", "2026-09-01T12:00:00Z", null), now).kind, "unknown");
  assert.equal(caseDeadline(record("missing", null), now).kind, "no-deadline");
  assert.equal(caseDeadline(record("invalid", "invalid"), now).kind, "no-deadline");
});

test("metrics summarize only supplied authorized records without inventing completion times", () => {
  const result = caseMetrics([
    record("late", "2026-10-02T12:00:00Z"), record("today", "2026-10-04T12:00:00Z"),
    record("soon", "2026-10-11T12:00:00Z"), record("future", "2026-10-20T12:00:00Z"),
    record("closed", "2026-10-01T12:00:00Z", true), record("missing", null),
    record("unknown", "2026-10-01T12:00:00Z", null),
  ], now);
  assert.deepEqual(result, { total: 7, active: 5, closed: 1, overdue: 1, dueSoon: 2, withoutDeadline: 1, unknownState: 1 });
  assert.equal(caseMetrics([], now).total, 0);
});

test("urgency sorting keeps closed records last without mutating input", () => {
  const rows = [record("closed", "2026-09-01T12:00:00Z", true), record("soon", "2026-10-10T12:00:00Z"),
    record("today", "2026-10-04T12:00:00Z"), record("late", "2026-10-01T12:00:00Z")];
  assert.deepEqual(sortCasesByDeadline(rows, now).map((row) => row.id), ["late", "today", "soon", "closed"]);
  assert.equal(rows[0].id, "closed");
});

test("filters distinguish units and service-specific states even when labels are identical", () => {
  const ouvidoria = record("OUV-1", "2026-10-04T12:00:00Z");
  const esic = { ...record("SIC-1", "2026-10-05T12:00:00Z"), domain: "ESIC" as const, unitId: "another-unit" };
  const filters = { search: "", service: "all", state: "all", unit: "all", status: "all", deadline: "all" };
  assert.deepEqual(filterCases([ouvidoria, esic], { ...filters, state: "ESIC:CUSTOM" }, now), [esic]);
  assert.deepEqual(filterCases([ouvidoria, esic], { ...filters, unit: "unit" }, now), [ouvidoria]);
  assert.deepEqual(filterCases([ouvidoria, esic], { ...filters, search: " sic-1 " }, now), [esic]);
  assert.equal(filterCases([ouvidoria, esic], { ...filters, deadline: "soon" }, now).length, 2);
  assert.equal(filterCases([ouvidoria, esic], { ...filters, deadline: "on-time" }, now).length, 2);
  assert.equal(filterCases([ouvidoria, esic], { ...filters, deadline: "today" }, now).length, 1);
});