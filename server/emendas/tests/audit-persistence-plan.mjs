// Offline only. The manifest is a read-only catalog capture, never a migration.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const plan = JSON.parse(execFileSync(process.execPath, [
  fileURLToPath(new URL("./build-persistence-sql.mjs", import.meta.url)), "--audit-json",
], { encoding: "utf8" }));
const manifest = JSON.parse(readFileSync(process.argv[2] ?? "generated-artifacts/emendas-b2b2/preflight-manifest.json", "utf8"));
assert.equal(manifest.database, "heliumdb");
assert.equal(manifest.identifierLimit, 63);
// Split SQL lists without splitting strings, JSON or function arguments.
function split(sql) {
  const parts = []; let start = 0, depth = 0, quoted = false;
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    if (c === "'") {
      if (quoted && sql[i + 1] === "'") { i++; continue; }
      quoted = !quoted;
    }
    if (quoted) continue;
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === "," && depth === 0) { parts.push(sql.slice(start, i).trim()); start = i + 1; }
  }
  parts.push(sql.slice(start).trim()); return parts;
}
const rows = {};
for (const match of plan.fixture.matchAll(/INSERT INTO public\.(\w+)\s*\(([^)]+)\)\s*VALUES\s*([\s\S]*?);/g)) {
  const [, table, columnList, values] = match;
  const columns = split(columnList);
  assert.ok(manifest.columns[table], table);
  for (const c of columns) assert.ok(manifest.columns[table].some(x => x.name === c), `${table}.${c}`);
  rows[table] = split(values).map(tuple => {
    const items = split(tuple.slice(1, -1));
    assert.equal(items.length, columns.length);
    const row = Object.fromEntries(columns.map((c, i) => [c, items[i]]));
    for (const c of manifest.columns[table])
      if (c.nullable === "NO" && !c.hasDefault) assert.ok(row[c.name] && row[c.name] !== "NULL", `${table}.${c.name} required`);
    return row;
  });
}
assert.equal(Object.keys(rows).length, 18);
const order = Object.keys(rows);
for (const c of manifest.constraints) {
  if (c.type === "f") {
    assert.ok(order.indexOf(c.foreignTable) < order.indexOf(c.table), `${c.name} creation order`);
    for (const row of rows[c.table]) {
      const values = c.columns.map(k => row[k]);
      if (values.some(v => !v || v === "NULL")) continue;
      assert.ok(rows[c.foreignTable].some(other => c.foreignColumns.every((k, i) => other[k] === values[i])), `${c.name} positive fixture`);
    }
  }
  if (["u", "p"].includes(c.type)) {
    const keys = rows[c.table].map(row => c.columns.map(k => row[k]));
    const populated = keys.filter(key => key.every(v => v && v !== "NULL")).map(JSON.stringify);
    assert.equal(new Set(populated).size, populated.length, `${c.name} duplicates`);
  }
}
for (const table of plan.tables) {
  for (const fk of Object.values(table.foreignKeys)) {
    const physical = manifest.constraints.find(c => c.table === table.name && c.name === fk.name.slice(0, 63));
    assert.ok(physical);
    assert.deepEqual(physical.columns, fk.columnsFrom);
    assert.deepEqual(physical.foreignColumns, fk.columnsTo);
    assert.equal(physical.foreignTable, fk.tableTo);
  }
}
const matrix = plan.cases.map(c => {
  if (c.constraint_name) {
    const physical = manifest.constraints.find(k => k.table === c.table && k.name === c.constraint_name);
    assert.ok(physical, c.name);
    assert.ok(({ "23503": ["f"], "23514": ["c"], "23505": ["u", "p"] })[c.state].includes(physical.type));
  }
  if (c.state === "23503") assert.doesNotMatch(c.statement, /\bNULL\b/);
  return { scenario: c.name, table: c.table, constraint: c.constraint_name ?? "type/trigger",
    required: manifest.columns[c.table].filter(x => x.nullable === "NO").map(x => x.name),
    precondition: "positive synthetic fixture; isolated mutation", state: c.state,
    rollback: "PL/pgSQL exception subtransaction + outer SAVEPOINT/ROLLBACK", review: "PASS" };
});
assert.equal(matrix.length, 88);
assert.doesNotMatch(plan.fixture, /https?:|CREATE |ALTER |COMMIT|COPY /i);
console.log(JSON.stringify({ status: "PASS", fixtureTables: 18, cases: matrix.length, matrix }, null, 2));
