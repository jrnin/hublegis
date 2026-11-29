/**
 * Manual Development-only homologation. Never imported by the application.
 * Both modes use ROLLBACK; no DDL, committed fixtures or real identities.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { Client, type DatabaseError } from "pg";
import { assertDatabaseConnection, runtimeMode } from "../../environment/policy";

const mode = process.argv[2];
assert.ok(mode === "--preflight-only" || mode === "--run-authorized", "Explicit manual mode required");
assert.equal(process.env.APP_RUNTIME_MODE, "development");
assert.equal(runtimeMode(), "development");
assert.equal(process.env.DEV_DATABASE_NAME, "heliumdb");
assert.ok(process.env.DATABASE_URL, "Development connection required");
assertDatabaseConnection(process.env.DATABASE_URL);

const municipality = "b2b20000-0000-4000-8000-000000000001";
const organization = "b2b20000-0000-4000-8000-000000000002";
const clients = [new Client({
  connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 2000,
  query_timeout: 5000, application_name: "emendas-b2b2-concurrency",
}), new Client({
  connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 2000,
  query_timeout: 5000, application_name: "emendas-b2b2-concurrency",
})];
const [a, b] = clients;
const result: Record<string, unknown> = { database: "heliumdb", mode };
let cleanupFailed = false;
let stage = "connect";

async function begin(client: Client, readOnly: boolean) {
  await client.query(`BEGIN ISOLATION LEVEL READ COMMITTED${readOnly ? " READ ONLY" : ""}`);
  await client.query("SET LOCAL lock_timeout='800ms'");
  await client.query("SET LOCAL statement_timeout='4s'");
  await client.query("SET LOCAL idle_in_transaction_session_timeout='10s'");
}

async function rejectAtSavepoint(
  name: "fk_visibility" | "duplicate_key",
  sql: string, values: string[], code: string, constraint: string,
) {
  await b.query(`SAVEPOINT ${name}`);
  const outcome = await b.query(sql, values).then(
    () => ({ error: null }), error => ({ error: error as DatabaseError }),
  );
  assert.equal(outcome.error?.code, code, `Wrong SQLSTATE for ${name}`);
  assert.equal(outcome.error?.constraint, constraint, `Wrong physical constraint for ${name}`);
  await b.query(`ROLLBACK TO SAVEPOINT ${name}`);
  return { expectedState: code, observedState: outcome.error.code, constraint: outcome.error.constraint };
}

async function main() {
  await Promise.all(clients.map(client => client.connect()));
  const identities = await Promise.all(clients.map(async client => {
    const row = (await client.query("SELECT current_database() AS db,pg_backend_pid() AS pid")).rows[0];
    assert.equal(row.db, "heliumdb");
    return row;
  }));
  assert.notEqual(identities[0].pid, identities[1].pid, "Independent PostgreSQL sessions required");
  await Promise.all(clients.map(client => begin(client, true)));
  const sessions = (await a.query(
    "SELECT count(*)::integer AS n FROM pg_stat_activity WHERE pid=ANY($1::integer[]) AND xact_start IS NOT NULL",
    [identities.map(row => row.pid)],
  )).rows[0].n;
  assert.equal(sessions, 2, "Both isolated transactions must be open");
  await Promise.all(clients.map(client => client.query("ROLLBACK")));
  result.independentSessions = true;
  result.simultaneousTransactions = true;
  result.isolation = "read committed";
  if (mode === "--preflight-only") return;

  stage = "catalog guard";
  const manifest = JSON.parse(readFileSync("generated-artifacts/emendas-b2b2/preflight-manifest.json", "utf8"));
  assert.equal(manifest.database, "heliumdb");
  const fk = manifest.constraints.find((item: { table: string; type: string; columns: string[] }) =>
    item.table === "emendas_organizations" && item.type === "f" &&
    JSON.stringify(item.columns) === JSON.stringify(["municipality_id"]));
  const pk = manifest.constraints.find((item: { table: string; type: string }) =>
    item.table === "emendas_municipalities" && item.type === "p");
  assert.ok(fk && pk, "Physical constraints must have been inspected");
  for (const key of [fk, pk]) {
    const installed = (await a.query(
      `SELECT pg_get_constraintdef(k.oid,true) AS definition FROM pg_constraint k
       JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
       WHERE n.nspname='public' AND c.relname=$1 AND k.conname=$2`, [key.table, key.name],
    )).rows;
    assert.equal(installed.length, 1);
    assert.equal(installed[0].definition, key.definition);
  }
  const baseline = (await a.query(
    `SELECT (SELECT count(*) FROM public.emendas_municipalities)::integer AS municipalities,
      (SELECT count(*) FROM public.emendas_organizations)::integer AS organizations`,
  )).rows[0];
  assert.deepEqual(baseline, { municipalities: 0, organizations: 0 });

  stage = "unique contention";
  await Promise.all(clients.map(client => begin(client, false)));
  const insertMunicipality = "INSERT INTO public.emendas_municipalities(id,name,state_code) VALUES($1,$2,$3)";
  const municipalityValues = [municipality, "Synthetic B2B2 concurrency", "SP"];
  await a.query(insertMunicipality, municipalityValues);
  assert.equal((await b.query("SELECT count(*)::integer AS n FROM public.emendas_municipalities WHERE id=$1",
    [municipality])).rows[0].n, 0, "Uncommitted A row must be invisible to B");
  await b.query("SAVEPOINT unique_wait");
  const pending = b.query(insertMunicipality, municipalityValues).then(
    () => ({ error: null }), error => ({ error: error as DatabaseError }),
  );
  let peerLockObserved = false;
  for (let attempt = 0; attempt < 20; attempt++) {
    const blockers = (await a.query("SELECT pg_blocking_pids($1) AS blockers", [identities[1].pid])).rows[0].blockers;
    if (blockers.includes(identities[0].pid)) { peerLockObserved = true; break; }
    await delay(20);
  }
  const contention = await pending;
  assert.equal(peerLockObserved, true, "Actual blocking peer must be observed");
  assert.equal(contention.error?.code, "55P03", "Only controlled lock_timeout is expected");
  await b.query("ROLLBACK TO SAVEPOINT unique_wait");
  result.uniqueContention = { peerLockObserved, expectedState: "55P03", observedState: contention.error.code, lockTimeoutMs: 800 };

  stage = "foreign-key visibility";
  const insertOrganization = "INSERT INTO public.emendas_organizations(id,municipality_id,kind,name) VALUES($1,$2,$3,$4)";
  const organizationValues = [organization, municipality, "chamber", "Synthetic B2B2 organization"];
  result.foreignKeyVisibility = await rejectAtSavepoint(
    "fk_visibility", insertOrganization, organizationValues, "23503", fk.name,
  );
  await a.query("ROLLBACK");

  stage = "rollback recovery";
  await b.query(insertMunicipality, municipalityValues);
  await b.query(insertOrganization, organizationValues);
  result.duplicateKey = await rejectAtSavepoint(
    "duplicate_key", insertMunicipality, municipalityValues, "23505", pk.name,
  );
  result.keyReusableAfterPeerRollback = true;
  await b.query("ROLLBACK");
  const after = (await a.query(
    `SELECT (SELECT count(*) FROM public.emendas_municipalities)::integer AS municipalities,
      (SELECT count(*) FROM public.emendas_organizations)::integer AS organizations`,
  )).rows[0];
  assert.deepEqual(after, baseline, "Rollback must remove all concurrency fixtures");
  result.rollbackConfirmed = true;
}

async function run() {
try {
  await main();
} catch (error) {
  // Do not print connection errors, connection strings or credential-bearing objects.
  result.status = "FAIL";
  result.stage = stage;
  result.code = error && typeof error === "object" && "code" in error ? error.code : "ASSERTION";
  process.exitCode = 1;
} finally {
  for (const client of clients) {
    try { await client.query("ROLLBACK"); } catch { cleanupFailed = true; }
    try { await client.end(); } catch { cleanupFailed = true; }
  }
  if (cleanupFailed) { result.cleanupFailed = true; process.exitCode = 1; }
  result.status ??= cleanupFailed ? "FAIL" : "PASS";
  console.log(JSON.stringify(result, null, 2));
}
}

void run();
