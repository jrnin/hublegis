import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { DatabaseStorage } from "./storage";
import { formatLegislatureDate, legislatureDateKey, legislatureDuration } from "../shared/legislatureDates";

test("datas civis de 2026 não recuam um dia no fuso de São Paulo", () => {
  assert.equal(formatLegislatureDate("2026-01-01T00:00:00.000Z"), "01/01/2026");
  assert.equal(formatLegislatureDate("2026-12-31T00:00:00.000Z"), "31/12/2026");
  assert.equal(legislatureDateKey(new Date("2026-01-01T00:00:00Z")), "2026-01-01");
  for (const invalid of [null, undefined, "", "2026-02-31", new Date(NaN), 0]) {
    assert.equal(legislatureDateKey(invalid), null);
    assert.equal(formatLegislatureDate(invalid), "Data não informada");
  }
  assert.equal(legislatureDuration(null, null), "Período não informado");
  assert.equal(legislatureDuration("2026-01-01", "2026-12-31"), "0 anos e 11 meses");
  assert.equal(legislatureDuration("2026-07-01", "2030-03-01"), "3 anos e 8 meses");
});

test("cadastro, listagem, reabertura e edição preservam datas da legislatura", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`CREATE TABLE legislatures (
      id serial PRIMARY KEY, number integer NOT NULL UNIQUE,
      start_date timestamp NOT NULL, end_date timestamp NOT NULL,
      created_at timestamp DEFAULT now(), updated_at timestamp DEFAULT now()
    )`);
    const store = new DatabaseStorage(drizzle(pg) as unknown as ConstructorParameters<typeof DatabaseStorage>[0]);
    assert.deepEqual(await store.getAllLegislatures(), []);
    assert.equal(await store.getLegislature(999), undefined);
    const created = await store.createLegislature({ number: 1, startDate: new Date("2026-01-01"), endDate: new Date("2026-12-31") });
    assert.equal(created.startDate.toISOString(), "2026-01-01T00:00:00.000Z");
    assert.equal(created.endDate.toISOString(), "2026-12-31T00:00:00.000Z");
    assert.equal((await store.getAllLegislatures())[0].startDate.toISOString(), created.startDate.toISOString());
    const updated = await store.updateLegislature(created.id, { endDate: new Date("2027-12-31") });
    assert.equal(updated!.endDate.toISOString(), "2027-12-31T00:00:00.000Z");
    assert.equal((await store.getLegislature(created.id))!.startDate.toISOString(), created.startDate.toISOString());
    assert.equal(await store.updateLegislature(999, { number: 2 }), undefined);
  } finally { await pg.close(); }
});
