import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  decodeRegistrationRows,
  registrationMutationEnvelope,
  registrationSelectEnvelope,
} from "./resultRows.ts";

test("empty and populated catalog reads always retain a valid list envelope", async () => {
  const database = new PGlite();
  try {
    await database.exec("CREATE TABLE options (id uuid PRIMARY KEY, label text, is_active boolean)");
    const empty = await database.query(registrationSelectEnvelope("SELECT * FROM options"));
    assert.deepEqual(decodeRegistrationRows(empty), []);
    await database.exec("INSERT INTO options VALUES ('81000000-0000-4000-8000-000000000001','Municipal',true)");
    const populated = await database.query(registrationSelectEnvelope("SELECT id, label, is_active AS \"isActive\" FROM options"));
    assert.deepEqual(decodeRegistrationRows(populated), [{
      id: "81000000-0000-4000-8000-000000000001", label: "Municipal", isActive: true,
    }]);
  } finally {
    await database.close();
  }
});

test("writes distinguish committed creation, real duplicates and missing records", async () => {
  const database = new PGlite();
  try {
    await database.exec("CREATE TABLE exercises (year integer PRIMARY KEY, label text)");
    const statement = "INSERT INTO exercises VALUES ($1, $2) ON CONFLICT (year) DO NOTHING RETURNING year, label";
    const created = await database.query(registrationMutationEnvelope(statement), [2024, "2024"]);
    assert.deepEqual(decodeRegistrationRows(created), [{ year: 2024, label: "2024" }]);
    const duplicate = await database.query(registrationMutationEnvelope(statement), [2024, "duplicate"]);
    assert.deepEqual(decodeRegistrationRows(duplicate), []);
    const updated = await database.query(registrationMutationEnvelope("UPDATE exercises SET label='Atualizado' WHERE year=2024 RETURNING year, label"));
    assert.deepEqual(decodeRegistrationRows(updated), [{ year: 2024, label: "Atualizado" }]);
    const missing = await database.query(registrationMutationEnvelope("DELETE FROM exercises WHERE year=2025 RETURNING year"));
    assert.deepEqual(decodeRegistrationRows(missing), []);
  } finally {
    await database.close();
  }
});

test("accepts adapter rows and serialized JSON but rejects malformed responses", () => {
  assert.deepEqual(decodeRegistrationRows([{ records: '[{"year":2026}]' }]), [{ year: 2026 }]);
  assert.deepEqual(decodeRegistrationRows({ rows: [{ records: [] }] }), []);
  for (const result of [undefined, [], [{ year: 2026 }], [{ records: null }]]) {
    assert.throws(() => decodeRegistrationRows(result));
  }
});
