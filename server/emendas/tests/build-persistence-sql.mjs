// OFFLINE builder only: no connection, credentials, external packages or automatic execution.
// Prints a complete rollback-only test transaction. Execution requires the B2-B exception.
import { readFileSync } from "node:fs";

const snapshot = JSON.parse(readFileSync(new URL("../persistence/migrations-review/meta/0000_snapshot.json", import.meta.url), "utf8"));
const fixture = readFileSync(new URL("./persistence-fixtures.sql", import.meta.url), "utf8");
const tables = Object.values(snapshot.tables);
const literal = value => "'" + String(value).replaceAll("'", "''") + "'";
const ident = value => {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error("Unapproved identifier");
  return `"${value}"`;
};
// Confirmed by the Development catalog. PostgreSQL truncates ASCII identifiers
// to 63 bytes, while the Drizzle snapshot may preserve the longer logical name.
const postgresConstraintName = value => {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error("Non-ASCII constraint name requires explicit mapping");
  return value.slice(0, 63);
};
for (const table of tables) {
  const normalized = Object.values(table.foreignKeys).map(key => postgresConstraintName(key.name));
  if (new Set(normalized).size !== normalized.length) throw new Error(`Truncated constraint collision: ${table.name}`);
}
const missingUuid = "'b2bfffff-ffff-4fff-8fff-ffffffffffff'::uuid";
const cases = [];
const clone = (table, overrides = {}, uniqueRevision = true) => {
  const expressions = Object.values(table.columns).map(column => {
    if (column.name in overrides) {
      const expression = overrides[column.name];
      if (column.notNull && /^\s*NULL\s*$/i.test(expression))
        throw new Error(`Invalid test mutation: ${table.name}.${column.name} is required`);
      return expression;
    }
    if (column.primaryKey) {
      return column.type === "uuid" ? "gen_random_uuid()" : "'__emendas_b2b_clone__'";
    }
    if (table.name === "emendas_amendment_revisions" && column.name === "version" && uniqueRevision) return "2";
    return ident(column.name);
  });
  // Join-table composite PK is not marked on individual columns in the snapshot.
  return `INSERT INTO public.${ident(table.name)} (${Object.keys(table.columns).map(ident).join(",")}) SELECT ${expressions.join(",")} FROM public.${ident(table.name)} ORDER BY ${ident(Object.keys(table.columns)[0])} LIMIT 1`;
};
for (const table of tables) {
  for (const fk of Object.values(table.foreignKeys)) {
    const column = fk.columnsFrom.find(name => /(?:source|target)_allocation_id$/.test(name))
      ?? (fk.columnsFrom.includes("allocation_id") ? "allocation_id" : fk.columnsFrom.at(-1));
    const type = table.columns[column].type;
    const value = type === "uuid" ? missingUuid : type === "integer" ? "2027" : "'__emendas_b2b_missing__'";
    const competing = Object.values(table.foreignKeys).filter(key => key.columnsFrom.includes(column));
    if (competing.length !== 1) throw new Error(`Ambiguous FK mutation: ${table.name}.${column}`);
    cases.push({ name: `FK:${fk.name}`, table: table.name, mutation_column: column, statement: clone(table, { [column]: value }), state: "23503", constraint_name: fk.name });
  }
}

const invalidChecks = {
  em_allocation_money_ck: ["amount_minor_units", "9007199254740992"],
  em_allocation_description_ck: ["description", "''"],
  em_amendment_number_ck: ["number", "''"],
  em_amendment_year_ck: ["exercise_year", "0"],
  em_amendment_version_ck: ["version", "0"],
  em_amendment_state_ck: ["status", "'invalid'"],
  em_audit_version_ck: ["version", "0"],
  em_audit_fields_ck: ["action", "''"],
  em_author_name_ck: ["display_name", "''"],
  em_author_id_ck: ["id", "''"],
  em_beneficiary_kind_ck: ["kind", "'invalid'"],
  em_beneficiary_name_ck: ["display_name", "''"],
  em_document_size_ck: ["size_bytes", "-1"],
  em_document_hash_ck: ["sha256", "'invalid'"],
  em_document_fields_ck: ["file_name", "''"],
  em_event_version_ck: ["version", "0"],
  em_event_payload_ck: ["payload", "'[]'::jsonb"],
  em_event_fields_ck: ["classification", "''"],
  em_execution_money_ck: ["fraction_digits", "10"],
  em_execution_stage_ck: ["stage", "''"],
  em_exercise_year_ck: ["year", "0"],
  em_impediment_fields_ck: ["reason_code", "''"],
  em_membership_state_ck: ["status", "'invalid'"],
  em_membership_dates_ck: ["valid_until", "'2020-01-01T00:00:00Z'::timestamptz"],
  em_mun_name_ck: ["name", "''"],
  em_mun_state_ck: ["state_code", "'xx'"],
  em_org_kind_ck: ["kind", "'invalid'"],
  em_org_name_ck: ["name", "''"],
  em_reassignment_distinct_ck: ["target_allocation_id", '"source_allocation_id"'],
  em_reassignment_money_ck: ["amount_minor_units", "-9007199254740992"],
  em_reassignment_status_ck: ["status", "''"],
  em_revision_version_ck: ["version", "0"],
  em_revision_snapshot_ck: ["snapshot", "'[]'::jsonb"],
};
for (const table of tables) {
  for (const name of Object.keys(table.checkConstraints)) {
    const invalid = invalidChecks[name];
    if (!invalid) throw new Error(`Missing negative check case: ${name}`);
    cases.push({ name: `CHECK:${name}`, statement: clone(table, { [invalid[0]]: invalid[1] }), state: "23514", constraint_name: name });
  }
}

for (const table of tables) {
  for (const [name, key] of Object.entries(table.uniqueConstraints)) {
    // The reference-code unique keys are nullable; fixtures must populate the key.
    const setup = key.columns.includes("external_code")
      ? `UPDATE public.${ident(table.name)} SET external_code='__B2B_UNIQUE__' WHERE id=(SELECT id FROM public.${ident(table.name)} ORDER BY id LIMIT 1)`
      : null;
    const primaryInKey = key.columns.find(name => table.columns[name].primaryKey);
    const overrides = primaryInKey ? { [primaryInKey]: ident(primaryInKey) } : {};
    // Revisions need the existing version for duplicate-key tests, unlike FK/CHECK clones.
    // A UNIQUE containing a globally unique PK is necessarily covered by the stronger PK.
    cases.push({
      name: primaryInKey ? `UNIQUE-covered-by-PK:${name}` : `UNIQUE:${name}`,
      setup,
      statement: clone(table, overrides, false),
      state: "23505",
      constraint_name: primaryInKey ? `${table.name}_pkey` : name,
    });
  }
}
cases.push({ name: "dedup:event-id", statement: "INSERT INTO public.emendas_domain_events SELECT * FROM public.emendas_domain_events LIMIT 1", state: "23505", constraint_name: "emendas_domain_events_pkey" });
cases.push({ name: "money:fractional-text", statement: clone(tables.find(table => table.name === "emendas_allocations"), { amount_minor_units: "'1.5'" }), state: "22P02", constraint_name: null });
cases.push({ name: "money:currency-unit-mismatch", statement: clone(tables.find(table => table.name === "emendas_executions"), { currency: "'USD'" }), state: "23503", constraint_name: "em_execution_allocation_fk" });
cases.push({ name: "scope:cross-municipality", statement: clone(tables.find(table => table.name === "emendas_organizations"), { municipality_id: missingUuid }), state: "23503", constraint_name: "emendas_organizations_municipality_id_emendas_municipalities_id_fk" });
cases.push({ name: "scope:wrong-origin-organization", statement: clone(tables.find(table => table.name === "emendas_impediments"), { amendment_organization_id: "'b2b00000-0000-4000-8000-000000000012'::uuid" }), state: "23503", constraint_name: "em_impediment_amendment_fk" });
cases.push({ name: "scope:other-existing-municipality", statement: clone(tables.find(table => table.name === "emendas_domain_events"), {
  municipality_id: "'b2b00000-0000-4000-8000-000000000002'::uuid",
  destination_organization_id: "'b2b00000-0000-4000-8000-000000000013'::uuid",
}), state: "23503", constraint_name: "em_event_source_fk" });
for (const table of ["emendas_domain_events", "emendas_audit_events", "emendas_amendment_revisions"]) {
  for (const operation of ["UPDATE", "DELETE"]) {
    const statement = operation === "UPDATE"
      ? `UPDATE public.${ident(table)} SET version=version+1`
      : `DELETE FROM public.${ident(table)}`;
    cases.push({ name: `append-only:${table}:${operation}`, statement, state: "55000", constraint_name: null });
  }
}
if (tables.length !== 17 || cases.filter(test => test.name.startsWith("FK:")).length !== 29 ||
    cases.filter(test => test.name.startsWith("CHECK:")).length !== 33)
  throw new Error("Unexpected schema/test inventory");
for (const testCase of cases) {
  testCase.table ??= testCase.statement.match(/(?:INTO|UPDATE|FROM) public\."?([a-z_]+)/)?.[1];
  if (!testCase.table) throw new Error("Test table not identified");
  if (testCase.constraint_name) testCase.constraint_name = postgresConstraintName(testCase.constraint_name);
  if (testCase.state === "23503" && !testCase.constraint_name) throw new Error("FK case requires a specific physical constraint");
}

const query = `
-- Generated OFFLINE from the approved snapshot and synthetic fixtures.
-- B2-B ONLY. Never execute as a startup task, migration journal or seed.
BEGIN;
SET LOCAL search_path = public, pg_catalog;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
DO $target$ BEGIN
  IF current_database() <> 'heliumdb' THEN RAISE EXCEPTION 'Development target mismatch'; END IF;
  IF current_setting('max_identifier_length')::integer <> 63 THEN
    RAISE EXCEPTION 'Identifier limit differs from the reviewed Development catalog';
  END IF;
  IF EXISTS (SELECT 1 FROM public.users WHERE id='__emendas_b2b_synthetic_actor__') THEN
    RAISE EXCEPTION 'Synthetic actor ID already occupied';
  END IF;
END $target$;
SAVEPOINT before_fixtures;
${fixture}
DO $assertions$
DECLARE
  t record;
  observed_state text;
  observed_constraint text;
  observed_message text;
  observed_context text;
  passed jsonb := '[]'::jsonb;
  populated integer := 0;
  n bigint;
BEGIN
  FOR t IN SELECT * FROM jsonb_to_recordset(${literal(JSON.stringify(cases))}::jsonb)
      AS x(name text, statement text, state text, constraint_name text, setup text)
  LOOP
    BEGIN
      IF t.setup IS NOT NULL THEN EXECUTE t.setup; END IF;
      EXECUTE t.statement;
      RAISE EXCEPTION 'Expected rejection missing: %', t.name USING ERRCODE='P0001';
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS observed_state = RETURNED_SQLSTATE, observed_constraint = CONSTRAINT_NAME,
        observed_message = MESSAGE_TEXT, observed_context = PG_EXCEPTION_CONTEXT;
      IF observed_state <> t.state OR
         (t.constraint_name IS NOT NULL AND observed_constraint <> t.constraint_name) THEN
        RAISE EXCEPTION 'Assertion % failed: state %, constraint %, expected % / %',
          t.name, observed_state, observed_constraint, t.state, t.constraint_name;
      END IF;
      IF t.name LIKE 'append-only:%' AND
         (observed_message NOT LIKE 'Emendas history is append-only; operation % rejected'
          OR position('emendas_reject_history_mutation' IN observed_context)=0) THEN
        RAISE EXCEPTION 'Unexpected source for history rejection: %', t.name;
      END IF;
    END;
    passed := passed || jsonb_build_array(jsonb_build_object(
      'name',t.name,'expected_state',t.state,'observed_state',observed_state,
      'expected_constraint',t.constraint_name,'observed_constraint',nullif(observed_constraint,'')));
  END LOOP;
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'emendas_%'
  LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', t.tablename) INTO n;
    IF n < 1 THEN RAISE EXCEPTION 'Fixture not populated: %', t.tablename; END IF;
    populated := populated + 1;
  END LOOP;
  IF populated <> 17 THEN RAISE EXCEPTION 'Unexpected fixture table count'; END IF;
  IF (SELECT amount_minor_units::text FROM public.emendas_allocations WHERE id='b2b00000-0000-4000-8000-000000000051') <> '9007199254740991' THEN
    RAISE EXCEPTION 'Exact monetary representation lost';
  END IF;
  IF (SELECT count(*) FROM public.emendas_amendments WHERE number='B2B-SYNTHETIC') <> 2 THEN
    RAISE EXCEPTION 'Organization-scoped numbering failed';
  END IF;
  IF (SELECT occurred_at FROM public.emendas_domain_events LIMIT 1) <> '2026-11-06T15:00:00Z'::timestamptz THEN
    RAISE EXCEPTION 'Timestamp offset was not preserved';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id='__emendas_b2b_synthetic_actor__' AND is_active=false AND email IS NULL AND password IS NULL) THEN
    RAISE EXCEPTION 'Synthetic actor safety conditions failed';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind='r' AND c.relname NOT LIKE 'emendas_%' AND c.relname <> 'users'
      AND (pg_stat_get_xact_tuples_inserted(c.oid)>0 OR pg_stat_get_xact_tuples_updated(c.oid)>0 OR pg_stat_get_xact_tuples_deleted(c.oid)>0)
  ) THEN RAISE EXCEPTION 'Unexpected legacy-table write'; END IF;
  PERFORM set_config('emendas.b2b_result', jsonb_build_object(
    'expected_failure_assertions',jsonb_array_length(passed),'passed',passed,
    'fixture_tables',populated,'exact_money',true,'timezone',true,
    'same_number_different_organizations',true,'inactive_actor_without_credentials',true,
    'unexpected_legacy_writes',false)::text,true);
END $assertions$;
SELECT current_database() AS database_name, current_setting('emendas.b2b_result') AS test_result;
ROLLBACK TO SAVEPOINT before_fixtures;
DO $cleanup$
DECLARE t record; n bigint;
BEGIN
  IF EXISTS (SELECT 1 FROM public.users WHERE id='__emendas_b2b_synthetic_actor__') THEN RAISE EXCEPTION 'Actor rollback failed'; END IF;
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'emendas_%'
  LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', t.tablename) INTO n;
    IF n <> 0 THEN RAISE EXCEPTION 'Fixture rollback failed: %', t.tablename; END IF;
  END LOOP;
END $cleanup$;
ROLLBACK;
`;
if (process.argv[2] === "--audit-json") {
  console.log(JSON.stringify({ target: "heliumdb", tables, cases, fixture }));
} else {
  if (process.argv.length !== 2) throw new Error("Unknown offline output mode");
  console.log(query.trim());
}
