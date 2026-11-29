import assert from "node:assert/strict";
import test from "node:test";
import {
  type DraftBundle,
} from "../application/drafts";
import {
  PostgresDraftRepository,
  type DraftSql,
} from "./draftRepository";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

class RecordingSql implements DraftSql {
  readonly calls: Array<{ text: string; params: unknown[] }> = [];
  response: unknown = [{ records: [] }];
  async query(text: string, params: unknown[] = []) {
    this.calls.push({ text, params });
    return this.response;
  }
}

const record = {
  id: uuid(1),
  allocationId: uuid(2),
  municipalityId: uuid(3),
  organizationId: uuid(4),
  exerciseYear: 2026,
  number: "SYN-01",
  status: "elaboration" as const,
  authorIds: ["synthetic-author"],
  description: "Descrição sintética.",
  justification: "Justificativa sintética.",
  proposedAmount: { amountMinorUnits: 125075, currency: "BRL", fractionDigits: 2 },
  recipient: { id: uuid(5), kind: "legal_entity" as const, displayName: "Beneficiário sintético" },
  applicationArea: "Área sintética",
  destinationObject: "Objeto sintético.",
  version: 1,
  createdAt: "2026-11-06T15:00:00.000Z",
  updatedAt: "2026-11-06T15:00:00.000Z",
};

const bundle: DraftBundle = {
  record,
  revisionId: uuid(6),
  event: {
    eventId: uuid(7),
    type: "emendas.draft.created",
    version: 1,
    municipalityId: record.municipalityId,
    sourceOrganizationId: record.organizationId,
    destinationOrganizationId: record.organizationId,
    occurredAt: record.createdAt,
    correlationId: uuid(8),
    payload: { amendmentId: record.id, action: "created" },
    classification: "synthetic-test-only",
  },
  audit: {
    id: uuid(9),
    municipalityId: record.municipalityId,
    organizationId: record.organizationId,
    actorId: "synthetic-user",
    action: "amendment.draft.created",
    resourceType: "amendment",
    resourceId: record.id,
    occurredAt: record.createdAt,
    correlationId: uuid(8),
    version: 1,
  },
  historyEntry: {
    version: 1,
    action: "created",
    recordedAt: record.createdAt,
    actorId: "synthetic-user",
    snapshot: record,
  },
};

test("list and detail queries require the selected municipality and organization scope", async () => {
  const sql = new RecordingSql();
  const repo = new PostgresDraftRepository(sql);
  sql.response = [{
    records: [{
      value: {
        items: [record],
        total: 1,
      },
    }],
  }];
  const list = await repo.list({
    municipalityId: record.municipalityId,
    organizationId: record.organizationId,
  }, {
    q: "síntética",
    exerciseYear: 2026,
    page: 2,
    pageSize: 10,
  });
  assert.equal(list.total, 1);
  assert.equal(list.items[0].id, record.id);
  assert.match(sql.calls[0].text, /a\.municipality_id = \$1::uuid/);
  assert.match(sql.calls[0].text, /a\.organization_id = \$2::uuid/);
  assert.equal(sql.calls[0].params[5], 10);
  assert.equal(sql.calls[0].params[6], 10);

  sql.response = [{
    records: [{
      value: {
        record,
        history: [bundle.historyEntry],
      },
    }],
  }];
  const detail = await repo.get({
    municipalityId: record.municipalityId,
    organizationId: record.organizationId,
  }, record.id);
  assert.equal(detail?.record.id, record.id);
  assert.equal(detail?.history.length, 1);
  assert.match(sql.calls[1].text, /municipality_id = \$1::uuid/);
  assert.match(sql.calls[1].text, /organization_id = \$2::uuid/);
});

test("create uses one atomic statement for the draft, relations, revision, event, and audit", async () => {
  const sql = new RecordingSql();
  const repo = new PostgresDraftRepository(sql);
  sql.response = [{ records: [{ id: record.id }] }];
  await repo.createAtomic(bundle);
  const query = sql.calls[0].text;
  for (const table of [
    "emendas_amendments",
    "emendas_beneficiaries",
    "emendas_allocations",
    "emendas_amendment_authors",
    "emendas_amendment_revisions",
    "emendas_domain_events",
    "emendas_audit_events",
  ]) assert.match(query, new RegExp(`INSERT INTO ${table}`));
  assert.match(query, /emendas_exercises/);
  assert.match(query, /emendas_authors/);
  assert.match(query, /AS records/);
  assert.equal(sql.calls[0].params[0], record.id);
});

test("update is version-checked and never mutates append-only history tables", async () => {
  const sql = new RecordingSql();
  const repo = new PostgresDraftRepository(sql);
  sql.response = [{ records: [{ id: record.id }] }];
  const updated = {
    ...bundle,
    record: { ...record, version: 2 },
    expectedVersion: 1,
  };
  assert.equal(await repo.updateAtomic(updated), true);
  const query = sql.calls[0].text;
  assert.match(query, /a\.version = v\.expected_version/);
  assert.match(query, /a\.status = 'elaboration'/);
  assert.match(query, /INSERT INTO emendas_amendment_revisions/);
  assert.doesNotMatch(query, /(?:UPDATE|DELETE FROM)\s+emendas_(?:domain_events|audit_events|amendment_revisions)/i);
});
