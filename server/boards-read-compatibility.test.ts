import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { getTableConfig } from "drizzle-orm/pg-core";
import { boards, boardMembers, legislatures, users } from "../shared/schema";
import { DatabaseStorage } from "./storage";

test("boards safely return empty lists, empty memberships, and registered members", async () => {
  const pg = new PGlite();
  try {
    for (const table of [boards, boardMembers, legislatures, users]) {
      const config = getTableConfig(table);
      const columns = config.columns.map(column => `"${column.name}" ${column.getSQLType()}`);
      await pg.exec(`CREATE TABLE "${config.name}" (${columns.join(", ")})`);
    }
    const storage = new DatabaseStorage(drizzle(pg) as any);
    assert.deepEqual(await storage.getAllBoards(), []);
    await pg.exec(`
      INSERT INTO legislatures (id, number) VALUES (1, 1);
      INSERT INTO boards (id, name, start_date, end_date, legislature_id)
        VALUES (1, 'Mesa cadastrada', '2026-01-01', '2026-12-31', 1);
    `);
    const emptyMembership = await storage.getAllBoards();
    assert.equal(emptyMembership.length, 1);
    assert.deepEqual(emptyMembership[0].members, []);
    await pg.exec(`
      INSERT INTO users (id, name) VALUES ('fixture-member', 'Membro de teste');
      INSERT INTO board_members (id, board_id, user_id, role) VALUES (1, 1, 'fixture-member', 'Presidente');
    `);
    const populated = await storage.getAllBoards();
    assert.equal(populated[0].members?.[0].role, "Presidente");
    assert.equal(populated[0].members?.[0].user?.name, "Membro de teste");
  } finally {
    await pg.close();
  }
});
