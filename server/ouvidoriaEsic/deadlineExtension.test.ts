import assert from "node:assert/strict";
import test from "node:test";
import { canExtendDeadline, remainingExtensionDays } from "./deadlineExtension";
import type { ManifestationStaffContext } from "./manifestationApi";

test("extensions require admin or a manager of the matching domain and unit", () => {
  const context: ManifestationStaffContext = {
    userId: "test-user", globalRole: "executive", roles: [], assignedUnitIds: ["unit-a"],
  };
  for (const domain of ["OUVIDORIA", "ESIC"] as const) {
    const manager = domain === "OUVIDORIA" ? "OUVIDORIA_GESTOR" : "SIC_GESTOR";
    assert.equal(canExtendDeadline({ ...context, globalRole: "admin" }, domain, "unit-a"), true);
    assert.equal(canExtendDeadline({ ...context, roles: [{ roleName: "OUVIDORIA_ADMIN", unitId: null }] }, domain, "unit-a"), true);
    assert.equal(canExtendDeadline({ ...context, roles: [{ roleName: manager, unitId: null }] }, domain, "unit-a"), true);
    assert.equal(canExtendDeadline({ ...context, roles: [{ roleName: manager, unitId: "unit-a" }] }, domain, "unit-a"), true);
    assert.equal(canExtendDeadline({ ...context, roles: [{ roleName: manager, unitId: "unit-b" }] }, domain, "unit-a"), false);
    for (const roleName of ["OUVIDORIA_ATENDENTE", "SIC_ATENDENTE", "UNIT_RESPONSIBLE", "SIC_GESTOR", "OUVIDORIA_GESTOR"]) {
      if (roleName !== manager) {
        assert.equal(canExtendDeadline({ ...context, roles: [{ roleName, unitId: "unit-a" }] }, domain, "unit-a"), false);
      }
    }
  }
});

test("extension allowance is cumulative and fails closed for malformed or missing snapshots", () => {
  const legal = new Date("2026-10-01T00:00:00Z");
  const current = new Date("2026-10-06T00:00:00Z");
  assert.equal(remainingExtensionDays({ extensionDays: 15 }, legal, current), 10);
  assert.equal(remainingExtensionDays({ extensionDays: 5 }, legal, current), 0);
  for (const snapshot of [null, {}, [], { extensionDays: "15" }, { extensionDays: -1 }, { extensionDays: 1.5 }]) {
    assert.equal(remainingExtensionDays(snapshot, legal, current), 0);
  }
});