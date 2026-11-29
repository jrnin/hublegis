import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("migração preserva exercícios antigos a partir da data e aplica padrão anual", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`
      CREATE TABLE events (
        id serial PRIMARY KEY,
        event_date timestamp NOT NULL
      );
      INSERT INTO events (event_date) VALUES ('2025-06-10'), ('2024-03-22');
    `);
    await pg.exec(await readFile("migrations/0012_event_exercise.sql", "utf8"));
    const existing = await pg.query("SELECT exercise_year FROM events ORDER BY id");
    assert.deepEqual(existing.rows.map((row: any) => Number(row.exercise_year)), [2025, 2024]);

    await pg.exec("INSERT INTO events (event_date) VALUES (CURRENT_DATE)");
    const added = await pg.query("SELECT exercise_year FROM events WHERE id = 3");
    assert.equal(Number((added.rows[0] as any).exercise_year), new Date().getFullYear());
    await assert.rejects(pg.exec("INSERT INTO events (event_date, exercise_year) VALUES ('2026-01-01', NULL)"));
  } finally { await pg.close(); }
});
