import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateBaseDeadline,
  canAccessManifestation,
  canManageModuleConfiguration,
  canTransition,
  canViewManifestationQueue,
  generateAccessKey,
  generatePublicProtocol,
  hasModuleAccess,
  hashAccessKey,
  type ManifestationDomain,
} from "./domain";
import { normalizeUuidFields } from "./uuid";

test("UUID byte strings from the database HTTP driver are returned as canonical UUIDs", () => {
  const normalized = normalizeUuidFields({
    id: "185,151,208,105,111,186,77,107,138,200,216,168,143,168,113,118",
    subjectId: "0,19,12,204,255,93,77,224,141,150,100,71,127,17,193,157",
    description: "Do not rewrite unrelated text.",
  });
  assert.equal(normalized.id, "b997d069-6fba-4d6b-8ac8-d8a88fa87176");
  assert.equal(normalized.subjectId, "00130ccc-ff5d-4de0-8d96-64477f11c19d");
  assert.equal(normalized.description, "Do not rewrite unrelated text.");
});

test("protocols use the configured domain prefix and non-sequential random code", () => {
  const ouvidoria = generatePublicProtocol("OUVIDORIA", 2026);
  const esic = generatePublicProtocol("ESIC", 2026, 8);
  const configured = generatePublicProtocol("OUVIDORIA", 2026, 6, undefined, "OUVIDOR");
  assert.match(ouvidoria, /^OUV-2026-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  assert.match(esic, /^SIC-2026-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
  assert.match(configured, /^OUVIDOR-2026-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
});

test("protocol settings reject weak or invalid alphabets", () => {
  assert.throws(() => generatePublicProtocol("ESIC", 2026, 5));
  assert.throws(() => generatePublicProtocol("ESIC", 2026, 6, "AAAAAAAAAAAAAAAA"));
});

test("access keys are strong and stored as one-way hashes", () => {
  const accessKey = generateAccessKey();
  assert.ok(accessKey.length >= 40);
  assert.notEqual(hashAccessKey(accessKey), accessKey);
  assert.equal(hashAccessKey(accessKey), hashAccessKey(accessKey));
});

test("only configured state transitions are accepted and admin-only transitions require admin", () => {
  const transitions = [
    { domain: "OUVIDORIA", fromState: "RECEBIDA", toState: "EM_TRIAGEM", adminOnly: false },
    { domain: "OUVIDORIA", fromState: "CONCLUIDA", toState: "EM_TRIAGEM", adminOnly: true },
  ];
  const domain: ManifestationDomain = "OUVIDORIA";
  assert.equal(canTransition(transitions, domain, "RECEBIDA", "EM_TRIAGEM", false), true);
  assert.equal(canTransition(transitions, domain, "RECEBIDA", "CONCLUIDA", true), false);
  assert.equal(canTransition(transitions, domain, "CONCLUIDA", "EM_TRIAGEM", false), false);
  assert.equal(canTransition(transitions, domain, "CONCLUIDA", "EM_TRIAGEM", true), true);
});

test("global admin and module admin can manage settings; other module roles cannot", () => {
  assert.equal(canManageModuleConfiguration("admin", []), true);
  assert.equal(canManageModuleConfiguration("executive", ["OUVIDORIA_ADMIN"]), true);
  assert.equal(canManageModuleConfiguration("executive", ["AUDITOR"]), false);
  assert.equal(hasModuleAccess("executive", ["SIC_ATENDENTE"]), true);
  assert.equal(hasModuleAccess("executive", []), false);
});

test("the consolidated module shows the case queue only to staff roles and global admins", () => {
  assert.equal(canViewManifestationQueue("admin", []), true);
  assert.equal(canViewManifestationQueue("executive", ["OUVIDORIA_ADMIN"]), true);
  assert.equal(canViewManifestationQueue("executive", ["OUVIDORIA_ATENDENTE"]), true);
  assert.equal(canViewManifestationQueue("executive", ["SIC_GESTOR"]), true);
  assert.equal(canViewManifestationQueue("executive", ["UNIT_RESPONSIBLE"]), true);
  assert.equal(canViewManifestationQueue("executive", ["AUDITOR"]), false);
  assert.equal(canViewManifestationQueue("executive", []), false);
});

test("manifestation access is limited to the assigned domain and unit", () => {
  const attendant = {
    globalRole: "executive",
    roles: [{ roleName: "OUVIDORIA_ATENDENTE", unitId: "unit-1" }],
    assignedUnitIds: [],
  };
  assert.equal(canAccessManifestation(attendant, "OUVIDORIA", "unit-1"), true);
  assert.equal(canAccessManifestation(attendant, "OUVIDORIA", "unit-2"), false);
  assert.equal(canAccessManifestation(attendant, "ESIC", "unit-1"), false);
  assert.equal(canAccessManifestation(attendant, "OUVIDORIA", null), false);
  assert.equal(canAccessManifestation({ ...attendant, roles: [{ roleName: "AUDITOR", unitId: null }] }, "OUVIDORIA", "unit-1"), false);
  assert.equal(canAccessManifestation({ ...attendant, globalRole: "admin" }, "ESIC", null), true);
  assert.equal(canAccessManifestation({ ...attendant, roles: [{ roleName: "SIC_GESTOR", unitId: null }] }, "ESIC", null), true);
});

test("base deadline calculation reports the deadline without adding business-calendar assumptions", () => {
  const openedAt = new Date("2026-10-01T12:00:00.000Z");
  const dueSoon = calculateBaseDeadline(openedAt, 5, new Date("2026-10-03T12:00:00.000Z"));
  const overdue = calculateBaseDeadline(openedAt, 5, new Date("2026-10-07T12:00:00.000Z"));
  assert.equal(dueSoon.remainingDays, 3);
  assert.equal(dueSoon.deadlineStatus, "ATENCAO");
  assert.equal(overdue.remainingDays, -1);
  assert.equal(overdue.deadlineStatus, "VENCIDO");
  assert.equal(dueSoon.currentDueAt.toISOString(), dueSoon.legalDueAt.toISOString());
});