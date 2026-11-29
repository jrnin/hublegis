import assert from "node:assert/strict";
import test from "node:test";
import {
  createDraftService,
  DraftApplicationError,
  type DraftActor,
  type DraftBundle,
  type DraftDetail,
  type DraftListQuery,
  type DraftRecord,
  type DraftRepository,
  type DraftUpdateBundle,
} from "./drafts";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
let nextId = 1;
const nextUuid = () => uuid(nextId++);
const now = "2026-11-06T15:00:00.000Z";

const actor: DraftActor = {
  identity: { userId: "synthetic-user", authenticated: true },
  context: {
    membershipId: uuid(2),
    municipalityId: uuid(3),
    organizationId: uuid(4),
    role: "parliamentarian",
  },
  membership: {
    id: uuid(2),
    userId: "synthetic-user",
    organizationId: uuid(4),
    status: "active",
    validFrom: "2025-01-01T00:00:00Z",
    validUntil: null,
  },
  municipality: { id: uuid(3), name: "Município sintético", stateCode: "SP" },
  organization: {
    id: uuid(4),
    municipalityId: uuid(3),
    kind: "chamber",
    name: "Câmara sintética",
  },
};

// Synthetic candidate permissions for isolated tests only; no runtime role grant.
const policy = {
  parliamentarian: [
    { resourceType: "amendment", action: "amendment.read" },
    { resourceType: "amendment", action: "amendment.draft.create" },
    {
      resourceType: "amendment",
      action: "amendment.draft.update",
      allowedStates: ["elaboration"],
    },
  ],
} as const;

const form = {
  exerciseYear: 2026,
  number: "SYN-01",
  authorIds: ["synthetic-author"],
  description: "Descrição sintética da emenda.",
  justification: "Justificativa sintética para teste isolado.",
  proposedAmount: "1250.75",
  currency: "BRL",
  fractionDigits: 2,
  recipient: { kind: "legal_entity" as const, displayName: "Beneficiário sintético" },
  applicationArea: "Área sintética",
  destinationObject: "Objeto sintético da destinação.",
};

class MemoryDraftRepository implements DraftRepository {
  readonly records = new Map<string, DraftRecord>();
  readonly histories = new Map<string, DraftDetail["history"]>();
  writes = 0;

  async list(
    scope: { municipalityId: string; organizationId: string },
    query: DraftListQuery,
  ) {
    const filtered = [...this.records.values()].filter((record) =>
      record.municipalityId === scope.municipalityId &&
      record.organizationId === scope.organizationId &&
      (query.exerciseYear === undefined || record.exerciseYear === query.exerciseYear) &&
      (query.status === undefined || record.status === query.status) &&
      (!query.q || JSON.stringify(record).toLowerCase().includes(query.q.toLowerCase())),
    );
    const offset = (query.page - 1) * query.pageSize;
    return { items: filtered.slice(offset, offset + query.pageSize), total: filtered.length };
  }

  async get(
    scope: { municipalityId: string; organizationId: string },
    id: string,
  ) {
    const record = this.records.get(id);
    if (!record || record.municipalityId !== scope.municipalityId ||
        record.organizationId !== scope.organizationId) return null;
    return { record, history: this.histories.get(id) ?? [] };
  }

  async createAtomic(bundle: DraftBundle) {
    if (this.records.has(bundle.record.id)) throw new Error("duplicate synthetic key");
    this.writes += 1;
    this.records.set(bundle.record.id, bundle.record);
    this.histories.set(bundle.record.id, [bundle.historyEntry]);
  }

  async updateAtomic(bundle: DraftUpdateBundle) {
    const current = this.records.get(bundle.record.id);
    if (!current || current.version !== bundle.expectedVersion ||
        current.status !== "elaboration") return false;
    this.writes += 1;
    this.records.set(bundle.record.id, bundle.record);
    this.histories.set(bundle.record.id, [
      ...(this.histories.get(bundle.record.id) ?? []),
      bundle.historyEntry,
    ]);
    return true;
  }
}

function service(repository = new MemoryDraftRepository(), usePolicy = policy) {
  nextId = 100;
  return {
    repository,
    api: createDraftService({
      repository,
      policy: usePolicy,
      classification: "synthetic-test-only",
      now: () => now,
      uuid: nextUuid,
    }),
  };
}

test("creates an elaboration draft with exact money and immutable initial history", async () => {
  const { api, repository } = service();
  const saved = await api.create(actor, form);
  assert.equal(saved.status, "elaboration");
  assert.equal(saved.proposedAmount.amountMinorUnits, 125075);
  assert.equal(saved.proposedAmount.currency, "BRL");
  assert.equal(saved.version, 1);
  assert.equal(repository.histories.get(saved.id)?.length, 1);
  assert.equal(repository.histories.get(saved.id)?.[0].action, "created");
});

test("lists by text, exercise and page after checking read authorization", async () => {
  const { api } = service();
  const saved = await api.create(actor, form);
  const page = await api.list(actor, { q: "Beneficiário sintético", exerciseYear: 2026 });
  assert.deepEqual(page.items.map((item) => item.id), [saved.id]);
  assert.equal(page.total, 1);
  assert.equal((await api.list(actor, { q: "no match" })).total, 0);
});

test("updates only elaboration drafts with optimistic versioning and appends history", async () => {
  const { api, repository } = service();
  const saved = await api.create(actor, form);
  const updated = await api.update(actor, saved.id, 1, {
    ...form,
    description: "Descrição revisada em teste sintético.",
    proposedAmount: "2000.00",
  });
  assert.equal(updated.version, 2);
  assert.equal(updated.proposedAmount.amountMinorUnits, 200000);
  assert.equal(repository.histories.get(saved.id)?.length, 2);
  await assert.rejects(
    api.update(actor, saved.id, 1, form),
    (error: unknown) => error instanceof DraftApplicationError && error.code === "CONFLICT",
  );
});

test("denies unconfigured permissions before any repository write or read", async () => {
  const repository = new MemoryDraftRepository();
  const { api } = service(repository, {});
  await assert.rejects(
    api.create(actor, form),
    (error: unknown) => error instanceof DraftApplicationError && error.code === "FORBIDDEN",
  );
  await assert.rejects(
    api.list(actor, {}),
    (error: unknown) => error instanceof DraftApplicationError && error.code === "FORBIDDEN",
  );
  assert.equal(repository.writes, 0);
  assert.equal(repository.records.size, 0);
});

test("legislative draft test policy does not grant writing to institutional admins or executive profiles", async () => {
  const { api, repository } = service();
  const saved = await api.create(actor, form);
  const institutionalAdmin: DraftActor = {
    ...actor,
    context: { ...actor.context, role: "institutional_admin" },
  };
  await assert.rejects(
    api.create(institutionalAdmin, form),
    (error: unknown) => error instanceof DraftApplicationError && error.code === "FORBIDDEN",
  );
  await assert.rejects(
    api.update(institutionalAdmin, saved.id, 1, form),
    (error: unknown) => error instanceof DraftApplicationError && error.code === "FORBIDDEN",
  );

  const executiveOrganizationId = uuid(8);
  const executiveMembershipId = uuid(9);
  const executiveActor: DraftActor = {
    ...actor,
    context: {
      ...actor.context,
      membershipId: executiveMembershipId,
      organizationId: executiveOrganizationId,
      role: "executive_manager",
    },
    membership: {
      ...actor.membership,
      id: executiveMembershipId,
      organizationId: executiveOrganizationId,
    },
    organization: {
      ...actor.organization,
      id: executiveOrganizationId,
      kind: "executive",
      name: "Órgão executivo sintético",
    },
  };
  await assert.rejects(
    api.list(executiveActor, {}),
    (error: unknown) => error instanceof DraftApplicationError && error.code === "FORBIDDEN",
  );
  assert.equal(repository.writes, 1);
});

test("rejects malformed money, missing authors, repeated authors, and implicit currency", async () => {
  const { api, repository } = service();
  await assert.rejects(api.create(actor, { ...form, proposedAmount: "1.005" }));
  await assert.rejects(api.create(actor, { ...form, authorIds: [] }));
  await assert.rejects(api.create(actor, { ...form, authorIds: ["same", "same"] }));
  const { currency: _currency, ...withoutCurrency } = form;
  await assert.rejects(api.create(actor, withoutCurrency));
  assert.equal(repository.writes, 0);
});

test("scopes detail lookup to the selected municipality and organization", async () => {
  const { api } = service();
  const saved = await api.create(actor, form);
  await assert.rejects(
    api.detail({
      ...actor,
      context: { ...actor.context, municipalityId: uuid(5) },
      municipality: { id: uuid(5), name: "Outro município sintético", stateCode: "SP" },
    }, saved.id),
    (error: unknown) => error instanceof DraftApplicationError && error.code === "NOT_FOUND",
  );
});
