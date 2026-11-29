import assert from "node:assert/strict";
import test from "node:test";
import { sql, type SQLWrapper } from "drizzle-orm";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { DatabaseStorage } from "./storage";
import { decodeUtcTimestamp, selectRows } from "./db";

type SelectQuery<Row> = SQLWrapper & PromiseLike<Row[]>;

function makeQuery<Row>(rows: Row[]) {
  let executions = 0;
  const query = {
    getSQL: () => sql`SELECT 1`,
    then: (resolve?: (value: Row[]) => unknown, reject?: (reason: unknown) => unknown) => {
      executions++;
      return Promise.resolve(rows).then(resolve, reject);
    },
  } as SelectQuery<Row>;
  return { query, get executions() { return executions; } };
}

function fakeDatabase(rowCount: number | string) {
  return {
    execute: async () => ({ rows: [{ row_count: rowCount }] }),
  } as any;
}

test("returns a normal empty list when the row-count query confirms no matches", async () => {
  const source = makeQuery([{ id: 1 }]);
  const rows = await selectRows(source.query, fakeDatabase(0));

  assert.deepEqual(rows, []);
  assert.equal(source.executions, 0, "the broken empty-result query should not be executed");
});

test("executes and returns a nonempty select after validating its count", async () => {
  const source = makeQuery([{ id: 1 }, { id: 2 }]);
  const rows = await selectRows(source.query, fakeDatabase("2"));

  assert.deepEqual(rows, [{ id: 1 }, { id: 2 }]);
  assert.equal(source.executions, 1);
});

test("does not treat malformed row-count responses as empty results", async () => {
  const source = makeQuery([{ id: 1 }]);

  await assert.rejects(selectRows(source.query, fakeDatabase("not-a-count")), /invalid row count/i);
  assert.equal(source.executions, 0);
});

test("decodes PostgreSQL timestamp text as UTC without losing the stored instant", () => {
  const timestamp = decodeUtcTimestamp("2026-10-04 17:32:11.987654");

  assert.equal(timestamp.toISOString(), "2026-10-04T17:32:11.987Z");
});

test("accepts ISO timestamps already carrying a timezone without appending UTC twice", () => {
  const isoTimestamp = decodeUtcTimestamp("2026-10-04T17:32:11.987Z");
  const offsetTimestamp = decodeUtcTimestamp("2026-10-04T19:32:11.987+02:00");

  assert.equal(isoTimestamp.toISOString(), "2026-10-04T17:32:11.987Z");
  assert.equal(offsetTimestamp.toISOString(), "2026-10-04T17:32:11.987Z");
});

test("rejects malformed timestamps instead of allowing invalid dates to serialize as null", () => {
  assert.throws(() => decodeUtcTimestamp("not a timestamp"), /invalid timestamp/i);
});

test("dashboard list storage returns empty arrays and preserves populated event/activity dates", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`
      CREATE TABLE events (
        id integer PRIMARY KEY, event_number integer NOT NULL, event_date timestamp NOT NULL,
        event_time varchar NOT NULL, location varchar NOT NULL, map_url varchar, video_url varchar,
        category varchar NOT NULL, exercise_year integer NOT NULL DEFAULT 2026,
        legislature_id integer NOT NULL, description text NOT NULL,
        status varchar NOT NULL, created_at timestamp, updated_at timestamp
      );
      CREATE TABLE legislative_activities (
        id integer PRIMARY KEY, activity_number integer NOT NULL, activity_date timestamp NOT NULL,
        description text NOT NULL, event_id integer, activity_type varchar NOT NULL,
        situacao varchar NOT NULL, regime_tramitacao varchar NOT NULL, exercicio varchar NOT NULL,
        file_path varchar, file_name varchar, file_type varchar, approval_type varchar,
        approved boolean, approved_by varchar, approved_at timestamp, approval_comment text,
        created_at timestamp, updated_at timestamp
      );
      CREATE TABLE users (
        id varchar PRIMARY KEY, email varchar NOT NULL, name varchar NOT NULL, slug varchar,
        profile_image_url varchar, cpf varchar, birth_date timestamp, zip_code varchar,
        address varchar, neighborhood varchar, number varchar, city varchar, state varchar,
        role varchar NOT NULL, legislature_id integer, marital_status varchar, occupation varchar,
        education varchar, partido varchar, password varchar, email_verified boolean,
        verification_token varchar, email_verification_sent_at timestamp, is_active boolean NOT NULL,
        created_at timestamp, updated_at timestamp
      );
      CREATE TABLE legislative_activities_authors (
        activity_id integer NOT NULL, user_id varchar NOT NULL
      );
    `);

    const pgliteDatabase = drizzlePglite(pg) as any;
    const storage = new DatabaseStorage(pgliteDatabase);
    assert.deepEqual(await storage.getAllEvents(), []);
    assert.deepEqual(await storage.getUpcomingEvents(), []);
    assert.deepEqual(await storage.getRecentLegislativeActivities(), []);
    assert.deepEqual(await storage.getAllLegislativeActivities(), []);
    assert.deepEqual(await storage.getFilteredLegislativeActivities({ type: "Indicação" }), []);
    assert.deepEqual(await storage.getLegislativeActivitiesByAuthor("missing-user"), []);
    assert.equal(await storage.getLegislativeActivity(404), undefined);

    await pg.exec(`
      INSERT INTO events (id, event_number, event_date, event_time, location, map_url, video_url,
        category, legislature_id, description, status, created_at, updated_at) VALUES (
        1, 10, '2099-01-02 03:04:05.123456', '03:04', 'Plenário', NULL, NULL,
        'Sessão Ordinária', 1, 'Descrição', 'Aberto', '2099-01-01 00:00:00', '2099-01-01 00:00:00'
      );
      INSERT INTO legislative_activities VALUES (
        1, 20, '2026-10-04 17:32:11.987654', 'Descrição', NULL, 'Indicação',
        'Aguardando Análise', 'Ordinária', '2026', NULL, NULL, NULL, NULL, NULL, NULL,
        NULL, '2026-10-04 17:32:11.987654', '2026-10-04 17:32:11.987654'
      );
    `);

    const upcoming = await storage.getUpcomingEvents();
    assert.equal(upcoming.length, 1);
    assert.ok(upcoming[0].eventDate instanceof Date);
    assert.equal(upcoming[0].eventDate.toISOString(), "2099-01-02T03:04:05.123Z");
    assert.equal((await storage.getAllEvents())[0].eventDate as unknown as string, "2099-01-02");

    const recent = await storage.getRecentLegislativeActivities();
    assert.equal(recent.length, 1);
    assert.ok(recent[0].activityDate instanceof Date);
    assert.equal(recent[0].activityDate.toISOString(), "2026-10-04T17:32:11.987Z");
    assert.deepEqual(recent[0].authors, []);
    assert.equal((await storage.getAllLegislativeActivities())[0].activityDate.toISOString(), "2026-10-04T17:32:11.987Z");
  } finally {
    await pg.close();
  }
});