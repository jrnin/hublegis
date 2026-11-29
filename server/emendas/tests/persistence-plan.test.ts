import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const plan = execFileSync(process.execPath, [
  fileURLToPath(new URL("./build-persistence-sql.mjs", import.meta.url)),
], { encoding: "utf8" });
const casesLine = plan.match(/jsonb_to_recordset\('(.*)'::jsonb\)/);
assert.ok(casesLine);
const cases = JSON.parse(casesLine[1].replace(/''/g, "'")) as {
  name: string; statement: string; state: string; constraint_name: string | null;
}[];

test("offline persistence plan cannot commit fixtures and guards the Development target", () => {
  assert.match(plan, /BEGIN;/);
  assert.match(plan, /current_database\(\) <> 'heliumdb'/);
  assert.match(plan, /ROLLBACK TO SAVEPOINT before_fixtures;/);
  assert.match(plan, /ROLLBACK;\s*$/);
  assert.doesNotMatch(plan, /\bCOMMIT\b/);
});

test("legacy exception creates only a synthetic inactive user without credentials", () => {
  assert.match(plan, /INSERT INTO public\.users \(id, name, role, is_active, email, password\)/);
  assert.match(plan, /'councilor', false, NULL, NULL/);
  assert.doesNotMatch(plan, /"isActive"/);
  assert.match(plan, /Unexpected legacy-table write/);
});

test("offline plan covers all reviewed FKs, CHECKs and both history mutation operations", () => {
  assert.equal((plan.match(/"name":"FK:/g) ?? []).length, 29);
  assert.equal((plan.match(/"name":"CHECK:/g) ?? []).length, 33);
  assert.equal((plan.match(/"name":"append-only:/g) ?? []).length, 6);
  assert.equal((plan.match(/"name":"UNIQUE(?:-covered-by-PK)?:/g) ?? []).length, 14);
});

test("constraint assertions use the confirmed PostgreSQL identifier limit without changing schema", () => {
  assert.match(plan, /current_setting\('max_identifier_length'\)::integer <> 63/);
  assert.match(plan, /"constraint_name":"emendas_organizations_municipality_id_emendas_municipalities_id"/);
  assert.doesNotMatch(plan, /"constraint_name":"emendas_organizations_municipality_id_emendas_municipalities_id_fk"/);
});

test("fixtures cover all 17 new tables, with rollback assertions and no storage or OIDC", () => {
  const names = new Set(Array.from(plan.matchAll(/INSERT INTO public\.(emendas_[a-z_]+)/g), match => match[1]));
  assert.equal(names.size, 17);
  assert.match(plan, /Fixture rollback failed/);
  assert.match(plan, /Actor rollback failed/);
  assert.doesNotMatch(plan, /https?:\/\/|COPY\s|CREATE\s|ALTER\s/);
});

test("every FK rejection targets a specific constraint instead of accepting a generic error", () => {
  const foreignKeys = cases.filter(item => item.state === "23503");
  assert.ok(foreignKeys.length >= 29);
  assert.ok(foreignKeys.every(item => item.constraint_name));
  assert.match(plan, /observed_constraint <> t\.constraint_name/);
  assert.match(plan, /emendas_reject_history_mutation' IN observed_context/);
});

test("cross-municipality test preserves the mandatory destination and isolates the source FK", () => {
  const scenario = cases.find(item => item.name === "scope:other-existing-municipality");
  assert.ok(scenario);
  assert.equal(scenario.constraint_name, "em_event_source_fk");
  assert.match(scenario.statement, /'b2b00000-0000-4000-8000-000000000013'::uuid/);
  assert.doesNotMatch(scenario.statement, /\bNULL\b/);
  const builder = readFileSync(new URL("./build-persistence-sql.mjs", import.meta.url), "utf8");
  assert.match(builder, /column\.notNull/);
  assert.match(builder, /Invalid test mutation/);
});

test("positive territorial fixture contains a valid destination in municipality B", () => {
  const fixture = readFileSync(new URL("./persistence-fixtures.sql", import.meta.url), "utf8");
  assert.match(fixture, /'b2b00000-0000-4000-8000-000000000013', 'b2b00000-0000-4000-8000-000000000002', 'chamber'/);
});

test("FK mutations cannot ambiguously target two relationships", () => {
  const builder = readFileSync(new URL("./build-persistence-sql.mjs", import.meta.url), "utf8");
  assert.match(builder, /competing\.length !== 1/);
  assert.ok(cases.filter(c => c.name.startsWith("FK:")).every(c => c.state === "23503"));
});

test("concurrency runner is manual, guarded, rollback-only and has bounded waits", () => {
  const source = readFileSync(new URL("./run-persistence-concurrency.ts", import.meta.url), "utf8");
  assert.match(source, /--run-authorized/);
  assert.match(source, /--preflight-only/);
  assert.match(source, /assertDatabaseConnection/);
  assert.match(source, /heliumdb/);
  assert.match(source, /lock_timeout='800ms'/);
  assert.match(source, /pg_blocking_pids/);
  assert.match(source, /finally/);
  assert.doesNotMatch(source, /\bCOMMIT\b|INSERT INTO public\.users|from ["'].*(?:auth|storage|db)["']/);
});
