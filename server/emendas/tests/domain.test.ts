import assert from "node:assert/strict";
import test from "node:test";
import {
  allocationSchema,
  amendmentSchema,
  auditEventSchema,
  beneficiarySchema,
  budgetExerciseSchema,
  budgetExecutionSchema,
  documentMetadataSchema,
  eventTransitionPolicySchema,
  integrationEventSchema,
  institutionalMembershipSchema,
  moneySchema,
  municipalitySchema,
  organizationSchema,
  parliamentaryAuthorSchema,
  reassignmentSchema,
  technicalImpedimentSchema,
} from "../domain/schemas";
import { DomainError } from "../domain/errors";
import { duplicateEventIds, validateIntegrationEvent } from "../domain/events";
import { assertIncreasingVersion, assertTransitionAllowed, isTransitionAllowed } from "../domain/policies/transitions";
import {
  decimalToMinorUnits,
  minorUnitsToDecimal,
  parseAmendment,
  parseBudgetExercise,
  parseDomain,
  validateAmendmentStructure,
  validateIntegrationEventContext,
} from "../domain/validators";

const ids = {
  municipality: "11111111-1111-4111-8111-111111111111",
  organization: "22222222-2222-4222-8222-222222222222",
  amendment: "33333333-3333-4333-8333-333333333333",
  beneficiary: "44444444-4444-4444-8444-444444444444",
  allocation: "55555555-5555-4555-8555-555555555555",
  event: "66666666-6666-4666-8666-666666666666",
  correlation: "77777777-7777-4777-8777-777777777777",
};

const amendmentFixture = () => ({
  id: ids.amendment,
  municipalityId: ids.municipality,
  exerciseYear: 2026,
  number: "TEST-01",
  status: "elaboration" as const,
  authorIds: ["synthetic-author"],
  version: 1,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
});

const integrationEventFixture = () => ({
  eventId: ids.event,
  type: "amendment.proposed",
  version: 1,
  municipalityId: ids.municipality,
  sourceOrganizationId: ids.organization,
  destinationOrganizationId: ids.organization,
  occurredAt: "2026-02-01T10:00:00-03:00",
  correlationId: ids.correlation,
  payload: { amendmentId: ids.amendment, amount: "100.00", tags: ["synthetic", 1, null] },
  classification: "test-only",
});

test("identifiers, required fields, strict objects and amendment state are validated", () => {
  const valid = amendmentFixture();
  assert.deepEqual(parseAmendment(valid), valid);
  assert.throws(() => parseAmendment({ ...valid, id: "bad-id" }), DomainError);
  assert.throws(() => parseAmendment({ ...valid, authorIds: [] }), DomainError);
  assert.throws(() => parseAmendment({ ...valid, unknown: true }), DomainError);
  assert.equal(amendmentSchema.safeParse({ ...valid, status: "paid" }).success, false);
});

test("exercise years and ISO calendar dates reject invalid values", () => {
  assert.equal(parseBudgetExercise({ year: 2026 }).year, 2026);
  assert.equal(parseBudgetExercise({ year: 1 }).year, 1);
  assert.equal(parseBudgetExercise({ year: 9999 }).year, 9999);
  assert.equal(budgetExerciseSchema.safeParse({ year: 0 }).success, false);
  assert.equal(institutionalMembershipSchema.safeParse({
    id: ids.event,
    userId: "synthetic-user",
    organizationId: ids.organization,
    status: "active",
    validFrom: "2026-02-01T00:00:00Z",
    validUntil: "2026-01-01T00:00:00Z",
  }).success, false);
  assert.equal(institutionalMembershipSchema.safeParse({
    id: ids.event,
    userId: "synthetic-user",
    organizationId: ids.organization,
    status: "active",
    validFrom: "2026-02-30T00:00:00Z",
    validUntil: null,
  }).success, false);
  assert.equal(institutionalMembershipSchema.safeParse({
    id: ids.event,
    userId: "synthetic-user",
    organizationId: ids.organization,
    status: "active",
    validFrom: "2026-02-01T00:00:00Z",
    validUntil: "2026-02-01T00:00:00Z",
  }).success, true);
  assert.equal(institutionalMembershipSchema.safeParse({
    id: ids.event,
    userId: "synthetic-user",
    organizationId: ids.organization,
    status: "active",
    validFrom: "2026-02-30T00:00:00Z",
    validUntil: null,
  }).success, false);
});

test("institutional and operational records validate fields without assigning policy defaults", () => {
  const municipality = { id: ids.municipality, name: "Município sintético", stateCode: "SP" };
  const organization = { id: ids.organization, municipalityId: ids.municipality, kind: "chamber", name: "Câmara sintética" };
  const author = { id: "synthetic-author", displayName: "Autoria de teste", organizationId: ids.organization };
  const beneficiary = { id: ids.beneficiary, kind: "other", displayName: "Beneficiário sintético" };
  const allocation = {
    id: ids.allocation, amendmentId: ids.amendment, beneficiaryId: ids.beneficiary,
    description: "Destinação sintética",
    amount: { amountMinorUnits: 100, currency: "BRL", fractionDigits: 2 },
  };
  const impediment = {
    id: ids.event, amendmentId: ids.amendment, reasonCode: "TEST",
    description: "Impedimento sintético", reportedAt: "2026-02-01T10:00:00Z", status: "test-only",
  };
  const reassignment = {
    id: ids.event, amendmentId: ids.amendment, sourceAllocationId: ids.allocation,
    targetAllocationId: ids.beneficiary, amount: allocation.amount,
    status: "test-only", createdAt: "2026-02-01T10:00:00Z",
  };
  const execution = {
    id: ids.event, amendmentId: ids.amendment, allocationId: ids.allocation,
    stage: "synthetic-stage", amount: allocation.amount,
    recordedAt: "2026-02-01T10:00:00Z",
  };
  const audit = {
    id: ids.event, municipalityId: ids.municipality, organizationId: ids.organization,
    actorId: "synthetic-actor", action: "test.action", resourceType: "amendment",
    resourceId: ids.amendment, occurredAt: "2026-02-01T10:00:00Z",
    correlationId: ids.correlation, version: 1,
  };
  assert.equal(municipalitySchema.safeParse(municipality).success, true);
  assert.equal(organizationSchema.safeParse(organization).success, true);
  assert.equal(parliamentaryAuthorSchema.safeParse(author).success, true);
  assert.equal(beneficiarySchema.safeParse(beneficiary).success, true);
  assert.equal(allocationSchema.safeParse(allocation).success, true);
  assert.equal(technicalImpedimentSchema.safeParse(impediment).success, true);
  assert.equal(reassignmentSchema.safeParse(reassignment).success, true);
  assert.equal(reassignmentSchema.safeParse({
    ...reassignment, targetAllocationId: ids.allocation,
  }).success, false);
  assert.equal(budgetExecutionSchema.safeParse(execution).success, true);
  assert.equal(auditEventSchema.safeParse(audit).success, true);
  assert.equal(amendmentSchema.safeParse({
    ...amendmentFixture(), status: undefined,
  }).success, false);
  assert.equal(moneySchema.safeParse({
    amountMinorUnits: 100, currency: "BRL",
  }).success, false);
});

test("money conversion uses integer minor units, explicit scale and no rounding", () => {
  assert.equal(decimalToMinorUnits("1234.56", 2), 123456);
  assert.equal(decimalToMinorUnits("-0.50", 2), -50);
  assert.equal(minorUnitsToDecimal(123456, 2), "1234.56");
  assert.equal(minorUnitsToDecimal(-50, 2), "-0.50");
  assert.throws(() => decimalToMinorUnits("1.001", 2), DomainError);
  assert.throws(() => decimalToMinorUnits("1e3", 2), DomainError);
  assert.throws(() => decimalToMinorUnits("1.00", 2.5), DomainError);
  assert.throws(() => decimalToMinorUnits("90071992547410.00", 2), DomainError);
  assert.equal(moneySchema.safeParse({ amountMinorUnits: 1.25, currency: "BRL", fractionDigits: 2 }).success, false);
});

test("structural references are validated using only supplied synthetic records", () => {
  const amendment = amendmentFixture();
  const author = { id: "synthetic-author", displayName: "Autoria de teste", organizationId: ids.organization };
  const beneficiary = { id: ids.beneficiary, kind: "other" as const, displayName: "Beneficiário sintético" };
  const allocation = {
    id: ids.allocation,
    amendmentId: ids.amendment,
    beneficiaryId: ids.beneficiary,
    description: "Destinação sintética",
    amount: { amountMinorUnits: 100, currency: "BRL", fractionDigits: 2 },
  };
  const municipality = { id: ids.municipality, name: "Município sintético", stateCode: "SP" };
  const organization = { id: ids.organization, municipalityId: ids.municipality, kind: "chamber" as const, name: "Câmara sintética" };
  const input = {
    amendment, municipality, organizations: [organization],
    authors: [author], beneficiaries: [beneficiary], allocations: [allocation],
  };
  const snapshot = structuredClone(input);
  validateAmendmentStructure(input);
  assert.deepEqual(input, snapshot);
  assert.throws(() => validateAmendmentStructure({
    ...input,
    allocations: [{ ...allocation, amendmentId: ids.event }],
  }), DomainError);
  assert.throws(() => validateAmendmentStructure({ ...input, authors: [] }), DomainError);
  assert.throws(() => validateAmendmentStructure({
    ...input,
    organizations: [{ ...organization, municipalityId: ids.event }],
  }), DomainError);
});

test("transition rules are caller-supplied and no legal default is inferred", () => {
  const approvedPolicy = [["elaboration", "proposition"]] as const;
  assert.equal(isTransitionAllowed("elaboration", "proposition", approvedPolicy), true);
  assert.equal(isTransitionAllowed("elaboration", "approval", []), false);
  assert.equal(isTransitionAllowed("elaboration", "elaboration", approvedPolicy), false);
  assert.equal(eventTransitionPolicySchema.safeParse([
    ["elaboration", "proposition"],
    ["elaboration", "proposition"],
  ]).success, false);
  assert.throws(() => assertTransitionAllowed("elaboration", "approval", approvedPolicy), DomainError);
});

test("version ordering is monotonic without assuming contiguous versions", () => {
  assert.doesNotThrow(() => assertIncreasingVersion(1, 7));
  assert.throws(() => assertIncreasingVersion(1, 1), DomainError);
  assert.throws(() => assertIncreasingVersion(2, 1), DomainError);
});

test("event envelopes validate versioned metadata and reject malformed payloads", () => {
  const valid = integrationEventFixture();
  assert.deepEqual(validateIntegrationEvent(valid), valid);
  assert.equal(integrationEventSchema.safeParse({ ...valid, version: 0 }).success, false);
  assert.equal(integrationEventSchema.safeParse({ ...valid, occurredAt: "2026-02-01T10:00:00" }).success, false);
  assert.equal(integrationEventSchema.safeParse({ ...valid, payload: { value: Number.NaN } }).success, false);
  assert.equal(integrationEventSchema.safeParse({ ...valid, unexpected: true }).success, false);
  const organization = { id: ids.organization, municipalityId: ids.municipality, kind: "chamber", name: "Câmara sintética" };
  assert.doesNotThrow(() => validateIntegrationEventContext(valid, [organization]));
  assert.throws(() => validateIntegrationEventContext(valid, [
    { ...organization, municipalityId: ids.correlation },
  ]), DomainError);
});

test("duplicate-event simulation is pure and does not mutate its input", () => {
  const first = integrationEventFixture();
  const second = { ...integrationEventFixture(), eventId: ids.event };
  const events = [first, second];
  const snapshot = structuredClone(events);
  assert.deepEqual(duplicateEventIds(events), [ids.event]);
  assert.deepEqual(events, snapshot);
  assert.deepEqual(duplicateEventIds([first]), []);
});

test("document records contain metadata only and validate hash and size", () => {
  const document = {
    id: ids.event,
    ownerType: "amendment",
    ownerId: ids.amendment,
    fileName: "synthetic.pdf",
    mediaType: "application/pdf",
    sizeBytes: 0,
    sha256: "a".repeat(64),
    classification: "test-only",
    recordedAt: "2026-02-01T10:00:00Z",
  };
  const snapshot = structuredClone(document);
  assert.deepEqual(parseDomain(documentMetadataSchema, document), document);
  assert.deepEqual(document, snapshot);
  assert.equal(documentMetadataSchema.safeParse({ ...document, sizeBytes: -1 }).success, false);
  assert.equal(documentMetadataSchema.safeParse({ ...document, sha256: "not-a-hash" }).success, false);
  assert.equal("storageUrl" in document, false);
});
