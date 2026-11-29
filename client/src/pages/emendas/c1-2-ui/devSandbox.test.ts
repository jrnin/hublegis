import assert from "node:assert/strict";
import test from "node:test";
import { createDevelopmentSandboxService } from "./devSandbox";
import type { DraftForm } from "./types";

const form: DraftForm = {
  exerciseYear: 2026,
  number: "TESTE-LOCAL-01",
  authorIds: ["sandbox-author-001"],
  description: "Registro sintético de teste.",
  justification: "Não representa proposta ou decisão real.",
  proposedAmount: "1234.56",
  currency: "BRL",
  fractionDigits: 2,
  recipient: {
    kind: "other",
    displayName: "Unidade destinatária sintética 01",
    externalReference: "sandbox-unit-ref-001",
  },
  applicationArea: "Área sintética",
  destinationObject: "Objeto fictício para teste da interface.",
};

const query = { q: "", page: 1, pageSize: 10 };

test("uses only clearly synthetic legislative references and draft status", async () => {
  const service = createDevelopmentSandboxService();
  const refs = await service.references();
  assert.match(refs.municipality.name, /fictício/);
  assert.match(refs.organization.name, /fictícia/);
  assert.ok(refs.authors.every((author) => author.displayName.includes("sintético")));
  assert.deepEqual(refs.statuses.map((status) => status.value), ["elaboration"]);
  assert.equal((await service.summary()).totalCount, 2);
});

test("supports local search, exercise filtering, and pagination", async () => {
  const service = createDevelopmentSandboxService();
  const byAuthor = await service.list({ ...query, q: "Parlamentar sintético 01" });
  assert.equal(byAuthor.total, 1);
  assert.equal(byAuthor.items[0]?.id, "sandbox-amendment-001");

  const byExercise = await service.list({ ...query, exerciseYear: 2025 });
  assert.equal(byExercise.total, 1);
  assert.equal(byExercise.items[0]?.number, "DEMO-002");

  const emptyPage = await service.list({ ...query, page: 3 });
  assert.equal(emptyPage.items.length, 0);
  assert.equal(emptyPage.total, 2);
});

test("creates an in-memory draft with exact money and initial history", async () => {
  const service = createDevelopmentSandboxService({
    now: () => "2026-11-10T12:00:00.000Z",
    idFactory: () => "sandbox-created-draft",
  });
  const created = await service.create(form);
  assert.equal(created.status, "elaboration");
  assert.equal(created.proposedAmount.amountMinorUnits, 123456);
  assert.equal(created.version, 1);
  assert.equal(created.municipalityId, "sandbox-municipality");

  const detail = await service.detail(created.id);
  assert.equal(detail.history.length, 1);
  assert.equal(detail.history[0]?.action, "created");
  assert.equal(detail.history[0]?.actorId, "sandbox-actor");
  assert.equal((await service.summary()).totalCount, 3);
});

test("updates only a current draft version and appends an in-memory snapshot", async () => {
  const service = createDevelopmentSandboxService({
    now: () => "2026-11-10T12:00:00.000Z",
    idFactory: () => "sandbox-created-draft",
  });
  const created = await service.create(form);
  const updated = await service.update(created.id, 1, {
    ...form,
    description: "Descrição revisada no sandbox.",
    proposedAmount: "2000.00",
  });
  assert.equal(updated.version, 2);
  assert.equal(updated.proposedAmount.amountMinorUnits, 200000);
  assert.equal((await service.detail(created.id)).history.length, 2);

  await assert.rejects(
    service.update(created.id, 1, form),
    /Conflito de versão/,
  );
});

test("rejects references not present in the synthetic catalogs without changing records", async () => {
  const service = createDevelopmentSandboxService();
  await assert.rejects(service.create({ ...form, authorIds: ["real-user-id"] }), /catálogo sintético/);
  await assert.rejects(
    service.create({ ...form, recipient: { ...form.recipient, externalReference: "real-unit-id" } }),
    /unidade destinatária sintética/,
  );
  await assert.rejects(service.create({ ...form, proposedAmount: "1.001" }), /decimal exato/);
  assert.equal((await service.summary()).totalCount, 2);
});

test("performs sandbox operations without network calls", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error("fetch must not be used by the sandbox");
  };
  try {
    const service = createDevelopmentSandboxService();
    await service.references();
    await service.list(query);
    await service.create(form);
    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a new sandbox service starts from synthetic seeds, not persisted writes", async () => {
  const firstSession = createDevelopmentSandboxService({
    idFactory: () => "sandbox-ephemeral",
  });
  await firstSession.create(form);
  assert.equal((await firstSession.summary()).totalCount, 3);

  const freshSession = createDevelopmentSandboxService();
  assert.equal((await freshSession.summary()).totalCount, 2);
});
