import assert from "node:assert/strict";
import test from "node:test";
import { evaluateAuthorization, type AuthorizationInput, type AuthorizationPolicy } from "./authorization";

const municipalityA = { id: "municipality-a", name: "A", stateCode: "SP" } as const;
const municipalityB = { id: "municipality-b", name: "B", stateCode: "SP" } as const;
const chamberA = { id: "chamber-a", municipalityId: municipalityA.id, kind: "chamber", name: "A Chamber" } as const;
const executiveA = { id: "executive-a", municipalityId: municipalityA.id, kind: "executive", name: "A Executive" } as const;
const chamberB = { id: "chamber-b", municipalityId: municipalityB.id, kind: "chamber", name: "B Chamber" } as const;
const membershipA = {
  id: "membership-a", userId: "synthetic-user", organizationId: chamberA.id, status: "active",
  validFrom: "2025-01-01T00:00:00Z", validUntil: null,
} as const;
const membershipB = { ...membershipA, id: "membership-b", organizationId: executiveA.id } as const;
const base = {
  identity: { userId: "synthetic-user", authenticated: true },
  context: { membershipId: membershipA.id, municipalityId: municipalityA.id, organizationId: chamberA.id, role: "institutional_admin" as const },
  membership: membershipA,
  municipality: municipalityA,
  organization: chamberA,
  resource: { type: "amendment", id: "amendment-a", municipalityId: municipalityA.id, organizationId: chamberA.id, state: "elaboration" },
  action: "amendment.read",
  policy: { institutional_admin: [{ resourceType: "amendment", action: "amendment.read" }] } satisfies AuthorizationPolicy,
  now: "2026-11-06T15:00:00Z",
  correlationId: "correlation-synthetic-1",
} satisfies AuthorizationInput;
const decision = (overrides: Partial<AuthorizationInput> = {}) => evaluateAuthorization({ ...base, ...overrides });

test("allows an explicitly configured permission within its institutional scope", () => {
  assert.deepEqual([decision().allowed, decision().reason], [true, "ALLOWED"]);
});
test("denies by default when no policy or matching role rule is configured", () => {
  assert.equal(decision({ policy: {} }).reason, "PERMISSION_NOT_CONFIGURED");
  assert.equal(decision({ context: { ...base.context, role: "parliamentarian" } }).allowed, false);
});
test("denies missing or unauthenticated identity and missing institutional context", () => {
  assert.equal(decision({ identity: null }).reason, "IDENTITY_MISSING");
  assert.equal(decision({ identity: { ...base.identity, authenticated: false } }).allowed, false);
  assert.equal(decision({ context: null }).reason, "CONTEXT_MISSING");
});
test("requires the selected active membership to belong to the authenticated user and organization", () => {
  assert.equal(decision({ membership: null }).reason, "MEMBERSHIP_NOT_FOUND");
  assert.equal(decision({ membership: { ...membershipA, userId: "another-user" } }).reason, "MEMBERSHIP_NOT_FOUND");
  assert.equal(decision({ membership: { ...membershipA, status: "suspended" } }).reason, "MEMBERSHIP_INACTIVE");
  assert.equal(decision({ membership: { ...membershipA, validUntil: "2026-11-06T14:59:59Z" } }).reason, "MEMBERSHIP_INACTIVE");
});
test("does not activate a future membership early", () => {
  assert.equal(decision({ membership: { ...membershipA, validFrom: "2026-11-06T15:00:01Z" } }).reason, "MEMBERSHIP_INACTIVE");
  assert.equal(decision({ membership: { ...membershipA, validFrom: "not-a-date" } }).reason, "MEMBERSHIP_INACTIVE");
});
test("requires the municipality and organization records used to establish scope", () => {
  assert.equal(decision({ municipality: null }).reason, "MUNICIPALITY_NOT_FOUND");
  assert.equal(decision({ organization: null }).reason, "ORGANIZATION_NOT_FOUND");
});
test("denies organizations belonging to another municipality", () => {
  assert.equal(decision({ organization: chamberB, municipality: municipalityB, context: { ...base.context, municipalityId: municipalityB.id, organizationId: chamberB.id }, membership: { ...membershipA, organizationId: chamberB.id } }).allowed, false);
  assert.equal(decision({ organization: { ...chamberA, municipalityId: municipalityB.id } }).reason, "CONTEXT_SCOPE_MISMATCH");
});
test("does not allow role matching to cross organization or resource scope", () => {
  assert.equal(decision({ organization: executiveA }).reason, "CONTEXT_SCOPE_MISMATCH");
  assert.equal(decision({ resource: { ...base.resource, organizationId: executiveA.id } }).reason, "RESOURCE_SCOPE_MISMATCH");
  assert.equal(decision({ resource: { ...base.resource, municipalityId: municipalityB.id } }).reason, "RESOURCE_SCOPE_MISMATCH");
});
test("can configure separate Chamber and Executive rules without implicit crossover", () => {
  const policy: AuthorizationPolicy = {
    institutional_admin: [{ resourceType: "amendment", action: "amendment.read", allowedOrganizationKinds: ["chamber"] }],
  };
  assert.equal(decision({ policy }).allowed, true);
  assert.equal(decision({ policy, organization: executiveA, context: { ...base.context, membershipId: membershipB.id, organizationId: executiveA.id }, membership: membershipB, resource: { ...base.resource, organizationId: executiveA.id } }).reason, "ORGANIZATION_KIND_NOT_ALLOWED");
});
test("restricts explicitly configured operations by resource state", () => {
  const policy: AuthorizationPolicy = {
    institutional_admin: [{ resourceType: "amendment", action: "amendment.read", allowedStates: ["completion"] }],
  };
  assert.equal(decision({ policy }).reason, "RESOURCE_STATE_NOT_ALLOWED");
  assert.equal(decision({ policy, resource: { ...base.resource, state: "completion" } }).allowed, true);
});
test("a user's other memberships do not grant privileges in the selected context", () => {
  assert.equal(decision({ context: { ...base.context, organizationId: executiveA.id }, membership: membershipA }).reason, "MEMBERSHIP_NOT_FOUND");
});
test("denies malformed audit context rather than returning an unauditable allow decision", () => {
  assert.equal(decision({ correlationId: " " }).reason, "CONTEXT_MISSING");
  assert.equal(decision({ now: "invalid-date" }).reason, "CONTEXT_MISSING");
});
test("returns a minimal decision record without token or session fields", () => {
  const result = decision();
  assert.deepEqual(Object.keys(result).sort(), [
    "action", "allowed", "correlationId", "decidedAt", "municipalityId", "organizationId",
    "reason", "resourceId", "resourceType", "userId",
  ]);
  assert.equal(JSON.stringify(result).includes("token"), false);
});
