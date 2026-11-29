import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { evaluateSyntheticIdentity, type SyntheticIdentityFixture } from "./syntheticIdentityAdapter";
import type { InstitutionalAuthorizationContext } from "../domain/authorization";

const municipalityA = { id: "municipality-a", name: "A", stateCode: "SP" };
const municipalityB = { id: "municipality-b", name: "B", stateCode: "SP" };
const chamber = { id: "chamber-a", municipalityId: municipalityA.id, kind: "chamber" as const, name: "Synthetic chamber" };
const executive = { id: "executive-a", municipalityId: municipalityA.id, kind: "executive" as const, name: "Synthetic executive" };
const membershipChamber = {
  id: "membership-a", userId: "synthetic-user", organizationId: chamber.id, status: "active" as const,
  validFrom: "2025-01-01T00:00:00Z", validUntil: null,
};
const membershipExecutive = { ...membershipChamber, id: "membership-b", organizationId: executive.id };
const fixture: SyntheticIdentityFixture = {
  identity: { userId: "synthetic-user", authenticated: true },
  memberships: [membershipChamber, membershipExecutive],
  municipalities: [municipalityA, municipalityB],
  organizations: [chamber, executive],
  rolesByMembership: {
    [membershipChamber.id]: "legislative_technical",
    [membershipExecutive.id]: "executive_technical",
  },
};
const chamberContext: InstitutionalAuthorizationContext = {
  membershipId: membershipChamber.id, municipalityId: municipalityA.id,
  organizationId: chamber.id, role: "legislative_technical",
};
const resource = { type: "amendment", id: "synthetic-amendment", municipalityId: municipalityA.id, organizationId: chamber.id };
const policy = {
  legislative_technical: [{ resourceType: "amendment", action: "amendment.read" }],
  executive_technical: [{ resourceType: "amendment", action: "execution.record" }],
};
const evaluate = (overrides: Partial<Parameters<typeof evaluateSyntheticIdentity>[0]> = {}) =>
  evaluateSyntheticIdentity({
    fixture, selectedContext: chamberContext, resource, action: "amendment.read",
    policy, now: "2026-11-06T15:00:00Z", correlationId: "synthetic-correlation",
    ...overrides,
  });

test("test-only adapter resolves the selected synthetic membership and allows its explicit rule", () => {
  assert.equal(evaluate().reason, "ALLOWED");
});
test("adapter fails closed for missing identity or selected context", () => {
  assert.equal(evaluate({ fixture: { ...fixture, identity: null } }).reason, "IDENTITY_MISSING");
  assert.equal(evaluate({ selectedContext: null }).reason, "CONTEXT_MISSING");
});
test("adapter denies missing, inactive, and expired synthetic memberships", () => {
  assert.equal(evaluate({ fixture: { ...fixture, memberships: [] } }).reason, "MEMBERSHIP_NOT_FOUND");
  const inactive = { ...membershipChamber, status: "suspended" as const };
  assert.equal(evaluate({ fixture: { ...fixture, memberships: [inactive] } }).reason, "MEMBERSHIP_INACTIVE");
  const expired = { ...membershipChamber, validUntil: "2026-11-06T14:59:59Z" };
  assert.equal(evaluate({ fixture: { ...fixture, memberships: [expired] } }).reason, "MEMBERSHIP_INACTIVE");
});
test("adapter enforces municipality and organization ownership of the selected context", () => {
  assert.equal(evaluate({ selectedContext: { ...chamberContext, municipalityId: municipalityB.id } }).reason, "CONTEXT_SCOPE_MISMATCH");
  assert.equal(evaluate({ selectedContext: { ...chamberContext, organizationId: executive.id } }).reason, "MEMBERSHIP_NOT_FOUND");
});
test("resource ownership and unconfigured actions remain denied", () => {
  assert.equal(evaluate({ resource: { ...resource, organizationId: executive.id } }).reason, "RESOURCE_SCOPE_MISMATCH");
  assert.equal(evaluate({ resource: { ...resource, municipalityId: municipalityB.id } }).reason, "RESOURCE_SCOPE_MISMATCH");
  assert.equal(evaluate({ action: "execution.record" }).reason, "PERMISSION_NOT_CONFIGURED");
  assert.equal(evaluate({ policy: {} }).reason, "PERMISSION_NOT_CONFIGURED");
});
test("multiple memberships require an explicit selection and never combine the two roles", () => {
  const executiveContext: InstitutionalAuthorizationContext = {
    membershipId: membershipExecutive.id, municipalityId: municipalityA.id,
    organizationId: executive.id, role: "executive_technical",
  };
  assert.equal(evaluate({ selectedContext: executiveContext, resource: { ...resource, organizationId: executive.id }, action: "execution.record" }).reason, "ALLOWED");
  assert.equal(evaluate({ selectedContext: executiveContext, resource: { ...resource, organizationId: executive.id }, action: "amendment.read" }).reason, "PERMISSION_NOT_CONFIGURED");
});
test("test adapter has no application, database, OIDC, or external-service dependency", () => {
  const source = readFileSync(new URL("./syntheticIdentityAdapter.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /replitAuth|DATABASE_URL|storage|fetch|https?:|server\/routes|express-session/);
});
