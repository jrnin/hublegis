import assert from "node:assert/strict";
import test from "node:test";

import {
  canManageAdministeredResources,
  canSubmitCouncilorVote,
  loadActiveLocalUser,
} from "./localAuthPolicy";

const admin = { id: "admin-1", isActive: true, role: "admin" };
const councilor = { id: "councilor-1", isActive: true, role: "councilor" };

test("requires an existing active local user for protected routes", async () => {
  assert.equal(await loadActiveLocalUser(undefined, async () => admin), null);
  assert.equal(await loadActiveLocalUser("missing", async () => undefined), null);
  assert.equal(
    await loadActiveLocalUser("admin-1", async () => ({ ...admin, isActive: false })),
    null,
  );
  assert.deepEqual(await loadActiveLocalUser("admin-1", async () => admin), admin);
});

test("administrator-only operations require an active administrator role", () => {
  assert.equal(canManageAdministeredResources(admin), true);
  assert.equal(canManageAdministeredResources(councilor), false);
  assert.equal(canManageAdministeredResources({ ...admin, isActive: false }), false);
});

test("individual vote operations require an active councilor role", () => {
  assert.equal(canSubmitCouncilorVote(councilor), true);
  assert.equal(canSubmitCouncilorVote(admin), false);
  assert.equal(canSubmitCouncilorVote({ ...councilor, isActive: false }), false);
});
