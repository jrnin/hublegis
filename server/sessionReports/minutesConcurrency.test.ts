import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import type { Client } from "pg";
import { localPostgres } from "../../scripts/fixtures/localPostgres";
import { seedMinutesFixture } from "../../scripts/fixtures/sessionMinutes";
import type { CreateMinutes, MinutesCommand, MinutesVersion } from "../../shared/sessionMinutes";
import { SessionReportConflictError } from "./domain";
import { contentHash } from "./dossier";
import { SessionMinutesRepository } from "./minutes";

const eventId = 901, actor = "admin-test";
const files = {
  minutes: { path: "r2/fixture/ata", name: "ata.pdf" },
  report: { path: "r2/fixture/relatorio", name: "relatorio.pdf" },
};
const sqlFor = (client: Client) => async (query: string, params: unknown[] = []) =>
  (await client.query(query, params)).rows;
const command = (v: MinutesVersion, action: MinutesCommand["action"]): MinutesCommand => ({
  action, requestId: randomUUID(), expectedRevision: v.revision, reason: "Conferência institucional de teste",
});

async function fixture() {
  const pg = await localPostgres();
  try {
    const observer = await pg.connect(), blocker = await pg.connect();
    const clients = await Promise.all(Array.from({ length: 3 }, () => pg.connect()));
    await seedMinutesFixture(async text => { await observer.query(text); });
    const repos = clients.map(c => new SessionMinutesRepository(sqlFor(c)));
    const repo = new SessionMinutesRepository(sqlFor(observer));
    const pids = await Promise.all(clients.map(async c => (await c.query("SELECT pg_backend_pid() AS pid")).rows[0].pid));
    assert.equal(new Set(pids).size, clients.length, "Each contender must have a different PostgreSQL backend.");
    const dossier = await repo.dossiers.load(eventId);
    assert.ok(dossier);
    const input = (expectedVersion = 1): CreateMinutes => ({
      requestId: randomUUID(), expectedVersion, sourceHash: dossier.sourceHash,
      body: `Conteúdo institucional conferido da versão ${expectedVersion}.`, reason: expectedVersion > 1 ? "Retificação de redação" : "",
    });
    const create = () => repo.create(eventId, actor, input());
    const advance = async (v: MinutesVersion, action: MinutesCommand["action"]) =>
      repo.command(eventId, v.version, actor, command(v, action), action === "publish" ? files : undefined);

    // All contenders must demonstrably wait in PostgreSQL before the lock is released.
    async function race<T>(operations: Array<(repo: SessionMinutesRepository) => Promise<T>>) {
      await blocker.query("BEGIN");
      await blocker.query("SELECT * FROM session_minutes_heads WHERE event_id=$1 FOR UPDATE", [eventId]);
      const pending = operations.map((op, i) => op(repos[i]).then(
        value => ({ status: "fulfilled" as const, value }),
        reason => ({ status: "rejected" as const, reason }),
      ));
      try {
        const deadline = Date.now() + 5000;
        while (true) {
          const rows = await observer.query(`SELECT pid FROM pg_stat_activity
            WHERE pid=ANY($1::int[]) AND wait_event_type='Lock' AND cardinality(pg_blocking_pids(pid))>0`,
          [pids.slice(0, operations.length)]);
          if (rows.rowCount === operations.length) break;
          assert.ok(Date.now() < deadline, "Contenders did not simultaneously reach a real PostgreSQL lock.");
          await delay(10);
        }
      } finally {
        await blocker.query("ROLLBACK");
      }
      return Promise.all(pending);
    }
    const assertPair = async (v: MinutesVersion, total: number) => {
      const { rows } = await observer.query("SELECT * FROM documents ORDER BY id");
      assert.equal(rows.length, total);
      const pair = rows.filter(d => d.id === v.documentId || d.id === v.reportDocumentId);
      assert.equal(pair.length, 2);
      assert.deepEqual(pair.map(d => d.document_type).sort(), ["Ata de Sessão", "Relatório de Sessão"]);
      assert.ok(pair.every(d => d.event_id === eventId));
      assert.equal(new Set(pair.map(d => d.file_path)).size, 2);
      assert.equal(v.signedHash, contentHash({ eventId, version: v.version, body: v.body, snapshot: v.snapshot }));
    };
    return { ...pg, repo, repos, clients, observer, blocker, race, input, create, advance, assertPair };
  } catch (error) { await pg.close(); throw error; }
}

function oneWinner<T>(results: PromiseSettledResult<T>[]): T {
  const won = results.filter(r => r.status === "fulfilled");
  assert.equal(won.length, 1, "Exactly one distinct command may advance the revision.");
  for (const r of results) if (r.status === "rejected") assert.ok(r.reason instanceof SessionReportConflictError);
  return (won[0] as PromiseFulfilledResult<T>).value;
}

test("independent PostgreSQL connections allow one approval, signature and document pair; lost responses are safely replayed", { timeout: 30000 }, async () => {
  const f = await fixture();
  try {
    let v = await f.advance(await f.create(), "review");
    for (const action of ["approve", "sign", "publish"] as const) {
      const before = v;
      const commands = f.repos.map(() => command(before, action));
      v = oneWinner(await f.race(commands.map(c => repo => repo.command(eventId, 1, actor, c, files))));
      assert.equal(v.revision, before.revision + 1);
      assert.equal(v.contentHash, before.contentHash);
      assert.equal(v.body, before.body);
      assert.deepEqual(v.snapshot, before.snapshot);
      assert.equal(v.history.filter(h => h.action === action).length, 1);
      // Discard the original result and replay from another independent connection.
      const original = commands.find(c => v.history.some(h => h.requestId === c.requestId))!;
      const replay = await f.repos[2].command(eventId, 1, actor, original, files);
      assert.equal(replay.revision, v.revision);
      assert.deepEqual(replay.history, v.history);
      if (action === "sign") {
        assert.equal(v.signedHash, before.contentHash);
        assert.ok(v.approvedBy); assert.ok(v.signedBy);
        assert.equal(v.documentId, null);
      }
      if (action === "publish") {
        await f.assertPair(v, 2);
        assert.equal(replay.documentId, v.documentId);
        assert.equal(replay.reportDocumentId, v.reportDocumentId);
      }
    }
    const head = (await f.observer.query("SELECT * FROM session_minutes_heads")).rows[0];
    assert.equal(head.version, v.version); assert.equal(head.revision, v.revision);
  } finally { await f.close(); }
});

test("simultaneous identical publication requests and reconnect retries create exactly one pair", { timeout: 30000 }, async () => {
  const f = await fixture();
  try {
    let v = await f.create();
    for (const action of ["review", "approve", "sign"] as const) v = await f.advance(v, action);
    const c = command(v, "publish");
    const results = await f.race(f.repos.map(() => repo => repo.command(eventId, 1, actor, c, files)));
    // A waiting statement can retain a pre-commit snapshot and return a conflict.
    assert.ok(results.some(r => r.status === "fulfilled"));
    for (const r of results) if (r.status === "rejected") assert.ok(r.reason instanceof SessionReportConflictError);
    const reconnected = new SessionMinutesRepository(sqlFor(await f.connect()));
    v = await reconnected.command(eventId, 1, actor, c, files);
    for (const repo of f.repos) {
      const retry = await repo.command(eventId, 1, actor, c, files);
      assert.equal(retry.documentId, v.documentId);
      assert.equal(retry.reportDocumentId, v.reportDocumentId);
    }
    assert.equal(v.revision, 5); assert.equal(v.history.length, 5);
    await f.assertPair(v, 2);
    await assert.rejects(reconnected.command(eventId, 1, actor, { ...c, reason: "Payload alterado" }, files), SessionReportConflictError);
    await f.assertPair(v, 2);
  } finally { await f.close(); }
});

test("competing rectifications produce one new draft and preserve the old signed publication and document lineage", { timeout: 30000 }, async () => {
  const f = await fixture();
  try {
    let old = await f.create();
    for (const action of ["review", "approve", "sign", "publish"] as const) old = await f.advance(old, action);
    const inputs = f.repos.map(() => f.input(2));
    let next = oneWinner(await f.race(inputs.map(i => repo => repo.create(eventId, actor, i))));
    assert.equal(next.version, 2); assert.equal(next.revision, 1); assert.equal(next.status, "draft");
    assert.equal(next.approvedBy, null); assert.equal(next.signedBy, null); assert.equal(next.signedHash, null);
    const original = inputs.find(i => next.history.some(h => h.requestId === i.requestId))!;
    assert.equal((await f.repos[2].create(eventId, actor, original)).id, next.id);
    assert.equal((await f.repo.versions(eventId)).length, 2);
    assert.deepEqual(await f.repo.get(eventId, 1), old);
    for (const action of ["review", "approve", "sign", "publish"] as const) next = await f.advance(next, action);
    await f.assertPair(next, 4);
    const { rows } = await f.observer.query("SELECT id,parent_document_id FROM documents WHERE id=ANY($1::int[])", [[next.documentId, next.reportDocumentId]]);
    assert.equal(rows.find(d => d.id === next.documentId).parent_document_id, old.documentId);
    assert.equal(rows.find(d => d.id === next.reportDocumentId).parent_document_id, old.reportDocumentId);
    assert.deepEqual(await f.repo.get(eventId, 1), old);
  } finally { await f.close(); }
});

for (const action of ["approve", "sign", "publish"] as const) {
  for (const winner of ["rectification", "command"] as const) {
    test(`rectification versus ${action}: ${winner} commits first on independent backends`, { timeout: 30000 }, async () => {
      const f = await fixture();
      try {
        let old = await f.advance(await f.create(), "review");
        if (action !== "approve") old = await f.advance(old, "approve");
        if (action === "publish") old = await f.advance(old, "sign");
        const c = command(old, action), input = f.input(2);
        const first = f.clients[0], second = f.clients[1];
        await first.query("BEGIN");
        const committed = winner === "rectification"
          ? await f.repos[0].create(eventId, actor, input)
          : await f.repos[0].command(eventId, 1, actor, c, files);
        const pending = (winner === "rectification"
          ? f.repos[1].command(eventId, 1, actor, c, files)
          : f.repos[1].create(eventId, actor, input)).then(
          value => ({ status: "fulfilled" as const, value }),
          reason => ({ status: "rejected" as const, reason }),
        );
        try {
          const pid = (await first.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
          const deadline = Date.now() + 5000;
          while (!(await f.observer.query("SELECT 1 FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))", [pid])).rowCount) {
            assert.ok(Date.now() < deadline, "The competing operation must wait for the first transaction.");
            await delay(10);
          }
        } finally { await first.query("COMMIT"); }
        const result = await pending;
        if (winner === "rectification") {
          assert.equal(result.status, "rejected");
          if (result.status === "rejected") assert.ok(result.reason instanceof SessionReportConflictError);
          assert.deepEqual(await f.repo.get(eventId, 1), old);
        } else {
          assert.equal(result.status, "fulfilled");
          assert.deepEqual(await f.repo.get(eventId, 1), committed);
        }
        const next = await f.repo.get(eventId, 2); assert.ok(next);
        assert.equal(next.status, "draft"); assert.equal(next.signedHash, null);
        // Old revision and even its latest revision must not advance after the new head exists.
        const previous = (await f.repo.get(eventId, 1))!;
        const nextAction = action === "approve" ? "sign" : action === "sign" ? "publish" : "publish";
        await assert.rejects(f.repos[1].command(eventId, 1, actor, command(previous, nextAction), files), SessionReportConflictError);
        const head = (await second.query("SELECT * FROM session_minutes_heads")).rows[0];
        assert.equal(head.version, 2); assert.equal(head.revision, 1);
        const count = (await f.observer.query("SELECT count(*)::int AS n FROM documents")).rows[0].n;
        assert.equal(count, winner === "command" && action === "publish" ? 2 : 0);
        if (count) await f.assertPair(previous, 2);
      } finally { await f.close(); }
    });
  }
}
