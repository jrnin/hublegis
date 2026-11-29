import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { getTableName } from "drizzle-orm";
import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import * as schema from "../persistence/schema";

const tables = Object.values(schema);
const configs = tables.map(getTableConfig);
const byName = new Map(configs.map(config => [config.name, config]));
const migration = readFileSync(new URL("../persistence/migrations-review/0000_emendas_foundation_review.sql", import.meta.url), "utf8");
const guards = readFileSync(new URL("../persistence/history-guards.review.sql", import.meta.url), "utf8");
const snapshot = JSON.parse(readFileSync(new URL("../persistence/migrations-review/meta/0000_snapshot.json", import.meta.url), "utf8"));
const dialect = new PgDialect();
const checkText = (name: string) => byName.get(name)!.checks.map(check => dialect.sqlToQuery(check.value).sql).join("\n");
const sameNames = (a: readonly { name: string }[], b: readonly { name: string }[]) =>
  a.length === b.length && a.every((column, i) => column.name === b[i].name);

test("only the 17 isolated module tables are exported and generated", () => {
  assert.equal(tables.length, 17);
  for (const config of configs) {
    assert.ok(config.name.startsWith("emendas_"));
    assert.ok(config.columns.some(column => column.primary) || config.primaryKeys.length > 0);
    assert.ok(config.columns.some(column => column.name === "municipality_id") || config.name === "emendas_municipalities");
    assert.ok(migration.includes(`CREATE TABLE "${config.name}"`), config.name);
  }
  assert.deepEqual(Object.keys(snapshot.tables).sort(), configs.map(config => `public.${config.name}`).sort());
});

test("all foreign keys reference actual unique/primary table keys with compatible SQL types", () => {
  let count = 0;
  for (const config of configs) {
    for (const fk of config.foreignKeys) {
      count++;
      assert.equal(fk.onDelete, "restrict");
      assert.equal(fk.onUpdate, "restrict");
      const ref = fk.reference();
      const target = getTableConfig(ref.foreignTable);
      assert.ok(target.name.startsWith("emendas_") || target.name === "users");
      const keys = [
        ...target.uniqueConstraints.map(key => key.columns),
        ...target.primaryKeys.map(key => key.columns),
        ...target.columns.filter(column => column.primary).map(column => [column]),
      ];
      assert.ok(keys.some(key => sameNames(key, ref.foreignColumns)), `${config.name}: ${fk.getName()} target not unique`);
      assert.equal(ref.columns.length, ref.foreignColumns.length);
      ref.columns.forEach((column, i) => {
        // users.id is unbounded varchar; B1 actor ID limit is 256.
        // Callback columns are ExtraConfigColumn proxies in this Drizzle version.
        const sourceColumn = config.columns.find(candidate => candidate.name === column.name)!;
        const targetColumn = target.columns.find(candidate => candidate.name === ref.foreignColumns[i].name)!;
        assert.equal(sourceColumn.getSQLType().replace(/\(\d+\)/g, ""), targetColumn.getSQLType().replace(/\(\d+\)/g, ""));
      });
      if (target.name !== "users" && target.name !== "emendas_municipalities") {
        assert.ok(ref.columns.some(column => column.name === "municipality_id"), fk.getName());
      }
    }
  }
  assert.ok(count >= 29);
});

test("foreign-key lookup columns have leading indexes, unique keys or primary keys", () => {
  for (const config of configs) {
    const candidates = [
      ...config.uniqueConstraints.map(key => key.columns.map(column => column.name)),
      ...config.primaryKeys.map(key => key.columns.map(column => column.name)),
      ...config.columns.filter(column => column.primary).map(column => [column.name]),
      ...config.indexes.map(index => index.config.columns.map(column => "name" in column ? column.name : "")),
    ];
    for (const fk of config.foreignKeys) {
      // Seven-column monetary references have a selective five-column prefix
      // ending in the allocation UUID; the final columns only validate the unit.
      const names = fk.reference().columns.slice(0, 5).map(column => column.name);
      assert.ok(candidates.some(candidate =>
        names.every((name, i) => candidate[i] === name)), `${config.name}: ${fk.getName()} missing lookup index`);
    }
  }
});

test("financial columns are exact integers with safe bounds and explicit currency precision", () => {
  for (const name of ["emendas_allocations", "emendas_reassignments", "emendas_executions"]) {
    const config = byName.get(name)!;
    assert.equal(config.columns.find(column => column.name === "amount_minor_units")!.getSQLType(), "bigint");
    assert.match(checkText(name), /9007199254740991/);
    assert.match(checkText(name), /between 0 and 9/);
    assert.match(checkText(name), /\^\[A-Z\]\{3\}\$/);
    for (const field of ["amount_minor_units", "currency", "fraction_digits"]) {
      const column = config.columns.find(column => column.name === field)!;
      assert.equal(column.notNull, true);
      assert.equal(column.hasDefault, false);
    }
  }
  for (const table of [schema.reassignments, schema.executions]) {
    for (const fk of getTableConfig(table).foreignKeys.filter(key => getTableName(key.reference().foreignTable) === "emendas_allocations")) {
      assert.deepEqual(fk.reference().columns.slice(-2).map(column => column.name), ["currency", "fraction_digits"]);
    }
  }
  assert.doesNotMatch(migration, /\b(?:real|double precision|float[48]?)\b/i);
});

test("institutional scope retains separate owner and amendment origin within one municipality", () => {
  for (const name of ["emendas_allocations", "emendas_impediments", "emendas_reassignments", "emendas_executions"]) {
    const config = byName.get(name)!;
    assert.ok(config.columns.some(column => column.name === "organization_id"));
    assert.ok(config.columns.some(column => column.name === "amendment_organization_id"));
    assert.ok(config.foreignKeys.some(key => getTableName(key.reference().foreignTable) === "emendas_organizations"));
  }
  assert.equal(getTableConfig(schema.domainEvents).foreignKeys.length, 2);
  assert.match(checkText("emendas_amendments"), /elaboration/);
  assert.match(checkText("emendas_memberships"), /revoked/);
  assert.match(checkText("emendas_memberships"), />=/);
});

test("history versions, document references and event identity have keys and consistent timestamps", () => {
  assert.ok(getTableConfig(schema.amendmentRevisions).uniqueConstraints.some(key => sameNames(key.columns, [schema.amendmentRevisions.amendmentId, schema.amendmentRevisions.version])));
  assert.equal(schema.domainEvents.eventId.primary, true);
  assert.match(checkText("emendas_domain_events"), /jsonb_typeof/);
  assert.match(checkText("emendas_amendment_revisions"), /jsonb_typeof/);
  assert.match(checkText("emendas_documents"), /\^\[a-f0-9\]\{64\}\$/);
  assert.equal(getTableConfig(schema.documentReferences).foreignKeys.length, 2);
  for (const config of configs) {
    for (const column of config.columns) {
      if (/timestamp/i.test(column.getSQLType())) assert.equal(column.getSQLType(), "timestamp with time zone");
    }
  }
});

test("generated migration creates only module objects, with no data changes or legacy alterations", () => {
  const creates = Array.from(migration.matchAll(/CREATE TABLE "([^"]+)"/g), match => match[1]);
  assert.equal(creates.length, 17);
  assert.ok(creates.every(name => name.startsWith("emendas_")));
  for (const match of migration.matchAll(/ALTER TABLE "([^"]+)"/g)) assert.ok(match[1].startsWith("emendas_"));
  assert.doesNotMatch(migration, /\b(?:DROP|TRUNCATE|INSERT INTO|UPDATE\s+"|DELETE FROM|CASCADE|RENAME)\b/i);
  assert.doesNotMatch(migration, /ALTER TABLE "(?:users|documents|sessions|legislative_activities)"/);
  assert.match(migration, /REFERENCES "public"\."users"\("id"\)/);
  // Tables and table-level UNIQUE keys must exist before generated ADD FOREIGN KEY.
  assert.ok(migration.lastIndexOf("CREATE TABLE") < migration.indexOf("ALTER TABLE"));
});

test("all declared constraints and indexes exist in the generated SQL and snapshot", () => {
  for (const config of configs) {
    const table = snapshot.tables[`public.${config.name}`];
    assert.deepEqual(Object.keys(table.columns).sort(), config.columns.map(column => column.name).sort());
    for (const column of config.columns) {
      assert.equal(table.columns[column.name].type, column.getSQLType());
      assert.equal(table.columns[column.name].notNull, column.notNull);
    }
    for (const fk of config.foreignKeys) {
      assert.ok(migration.includes(`CONSTRAINT "${fk.getName()}"`));
      assert.ok(table.foreignKeys[fk.getName()]);
    }
    for (const constraint of [...config.checks, ...config.uniqueConstraints]) {
      assert.ok(migration.includes(`CONSTRAINT "${constraint.name}"`), constraint.name);
    }
    for (const index of config.indexes) {
      assert.ok(migration.includes(`INDEX "${index.config.name}"`));
      assert.ok(table.indexes[index.config.name!]);
    }
    for (const named of [...config.checks, ...config.uniqueConstraints]) {
      const name = named.name;
      assert.ok(name);
      assert.ok(name.length <= 63, name);
    }
  }
});

test("append-only supplement targets only three new history tables and never runs in these tests", () => {
  for (const name of ["emendas_domain_events", "emendas_audit_events", "emendas_amendment_revisions"]) {
    assert.ok(guards.includes(`BEFORE UPDATE OR DELETE ON public.${name}`));
    assert.ok(guards.includes(`BEFORE TRUNCATE ON public.${name}`));
  }
  assert.match(guards, /RAISE EXCEPTION/);
  assert.doesNotMatch(guards, /SECURITY DEFINER|ON public\.(?:users|documents|sessions)\b/);
});

test("review config is credential-free and the active schema/config do not include this module", () => {
  const config = readFileSync(new URL("../persistence/drizzle.review.config.ts", import.meta.url), "utf8");
  assert.doesNotMatch(config, /dbCredentials|process\.env|DATABASE_URL|server\/db/);
  for (const path of ["../../../shared/schema.ts", "../../../drizzle.config.ts", "../../../server/index.ts"]) {
    assert.doesNotMatch(readFileSync(new URL(path, import.meta.url), "utf8"), /emendas\/persistence/);
  }
});
