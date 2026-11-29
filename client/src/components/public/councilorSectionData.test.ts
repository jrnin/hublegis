import assert from "node:assert/strict";
import { test } from "node:test";
import { groupCouncilors, hasAttendance, publicPortraitUrl, type PublicBoard } from "./councilorSectionData";

const councilors = [{ id: "a", name: "Ana" }, { id: "b", name: "Bruno Presidente" }];
const boards: PublicBoard[] = [
  { id: 1, name: "Mesa anterior", startDate: "2025-01-01", endDate: "2025-12-31", members: [{ userId: "b", role: "Presidente" }] },
  { id: 2, name: "Mesa atual", startDate: "2026-01-01", endDate: "2026-12-31", members: [{ userId: "a", role: "1º Secretário(a)" }, { userId: "b", role: "Presidente" }] },
];
test("uses registered terms, membership and role ordering", () => {
  const result = groupCouncilors(councilors, boards, 2026, "2026-10-07");
  assert.deepEqual(result.members.map(person => person.id), ["b", "a"]);
  assert.equal(result.others.length, 0);
  assert.equal(groupCouncilors(councilors, boards, 2025, "2026-10-07").members.length, 1);
});
test("does not infer membership from a person's name or invent a missing term", () => {
  const result = groupCouncilors(councilors, boards, 2024, "2026-10-07");
  assert.equal(result.members.length, 0);
  assert.equal(result.others[1].office, "Vereador");
});
test("does not display future registered terms as current", () => {
  assert.equal(groupCouncilors(councilors, boards, 2026, "2025-10-07").members.length, 2);
  const future = { ...boards[1], startDate: "2026-12-01" };
  assert.equal(groupCouncilors(councilors, [future], 2026, "2026-10-07").members.length, 0);
});
test("keeps registered former members without inventing metrics and deduplicates members", () => {
  const board: PublicBoard = { ...boards[1], members: [
    { userId: "former", role: "Presidente", user: { id: "former", name: "Membro registrado" } },
    { userId: "former", role: "Presidente", user: { id: "former", name: "Membro registrado" } },
  ] };
  const result = groupCouncilors(councilors, [board], 2026, "2026-10-07");
  assert.equal(result.members.length, 1);
  assert.equal(result.members[0].metricsAvailable, false);
  assert.equal(result.others.length, 2);
});
test("distinguishes missing attendance from measured zero percent", () => {
  assert.equal(hasAttendance({ id: "a", name: "Ana", presence: { presente: 0, ausente: 0, total: 0, percentage: 0 } }), false);
  assert.equal(hasAttendance({ id: "a", name: "Ana", presence: { presente: 0, ausente: 5, total: 5, percentage: 0 } }), true);
  assert.equal(hasAttendance({ id: "a", name: "Ana", metricsAvailable: false, presence: { presente: 1, ausente: 0, percentage: 100 } }), false);
});
test("normalizes existing public photo paths without using mockup assets", () => {
  assert.equal(publicPortraitUrl("/objects/public/avatar.png"), "/public-objects/avatar.png");
  assert.equal(publicPortraitUrl("public/avatar.png"), "/public-objects/public/avatar.png");
  assert.equal(publicPortraitUrl(null), "");
});
