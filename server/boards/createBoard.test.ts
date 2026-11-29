import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { DatabaseStorage } from "../storage";

test("criação de Mesa Diretora persiste o cadastro e os membros atomicamente", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(`
      CREATE TABLE users (
        id varchar PRIMARY KEY, email varchar UNIQUE, name varchar NOT NULL,
        slug varchar UNIQUE, profile_image_url varchar, cpf varchar UNIQUE,
        birth_date timestamp, zip_code varchar, address varchar, neighborhood varchar,
        number varchar, city varchar, state varchar, role varchar NOT NULL DEFAULT 'councilor',
        legislature_id integer, marital_status varchar, occupation varchar, education varchar,
        partido varchar, password varchar, email_verified boolean DEFAULT false,
        verification_token varchar, email_verification_sent_at timestamp,
        is_active boolean NOT NULL DEFAULT true, created_at timestamp DEFAULT now(),
        updated_at timestamp DEFAULT now()
      );
      CREATE TABLE legislatures (
        id serial PRIMARY KEY, number integer NOT NULL UNIQUE,
        start_date timestamp NOT NULL, end_date timestamp NOT NULL,
        created_at timestamp DEFAULT now(), updated_at timestamp DEFAULT now()
      );
      CREATE TABLE boards (
        id serial PRIMARY KEY, name varchar(255) NOT NULL,
        start_date date NOT NULL, end_date date NOT NULL,
        legislature_id integer NOT NULL REFERENCES legislatures(id),
        description text, created_at timestamp DEFAULT now(), updated_at timestamp DEFAULT now()
      );
      CREATE TABLE board_members (
        id serial PRIMARY KEY, board_id integer NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
        user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role varchar(50) NOT NULL, created_at timestamp DEFAULT now(), updated_at timestamp DEFAULT now()
      );
      INSERT INTO users (id, name) VALUES
        ('councilor-1', 'Vereador de teste'),
        ('councilor-2', 'Segunda vereadora');
      INSERT INTO legislatures (number, start_date, end_date) VALUES (1, '2025-01-01', '2028-12-31');
    `);
    const store = new DatabaseStorage(drizzle(pg) as unknown as ConstructorParameters<typeof DatabaseStorage>[0]);
    const board = await store.createBoard({
      name: "Mesa de teste", startDate: "2025-01-01", endDate: "2028-12-31",
      legislatureId: 1, description: null,
    }, [{ userId: "councilor-1", role: "Presidente" }]);

    const updatedBoard = await store.updateBoard(board.id, {
      name: "Mesa atualizada",
      description: "Composição renovada",
    }, [{ userId: "councilor-2", role: "Presidente" }]);
    assert.equal(updatedBoard?.name, "Mesa atualizada");
    assert.equal(updatedBoard?.description, "Composição renovada");
    assert.equal(updatedBoard?.members?.length, 1);
    assert.equal(updatedBoard?.members?.[0].userId, "councilor-2");
    assert.equal(updatedBoard?.members?.[0].role, "Presidente");
    assert.equal(board.id, 1);
    assert.equal(board.name, "Mesa de teste");
    assert.equal(board.members?.length, 1);
    assert.equal(board.members?.[0].userId, "councilor-1");
    assert.equal(board.members?.[0].role, "Presidente");

    const updated = await store.updateBoard(board.id, { name: "Mesa atualizada" }, [
      { userId: "councilor-1", role: "1º Vice-Presidente" },
    ]);
    assert.equal(updated?.name, "Mesa atualizada");
    assert.equal(updated?.members?.length, 1);
    assert.equal(updated?.members?.[0].role, "1º Vice-Presidente");
    await assert.rejects(store.updateBoard(board.id, { name: "Não salvar" }, [
      { userId: "missing-user", role: "Presidente" },
    ]));
    const afterInvalidUpdate = await store.getBoardById(board.id);
    assert.equal(afterInvalidUpdate?.name, "Mesa atualizada");
    assert.equal(afterInvalidUpdate?.members?.[0].role, "1º Vice-Presidente");
    assert.equal(afterInvalidUpdate?.members?.[0].userId, "councilor-1");

    const cleared = await store.updateBoard(board.id, {}, []);
    assert.equal(cleared?.members?.length, 0);

    const withoutMembers = await store.createBoard({
      name: "Mesa sem integrantes", startDate: "2025-01-01", endDate: "2028-12-31",
      legislatureId: 1, description: null,
    }, []);
    assert.equal(withoutMembers.members?.length, 0);

    await assert.rejects(store.createBoard({
      name: "Cadastro inválido", startDate: "2025-01-01", endDate: "2028-12-31",
      legislatureId: 1, description: null,
    }, [{ userId: "missing-user", role: "Presidente" }]));
    const allBoards = await store.getAllBoards();
    assert.equal(allBoards.length, 2, "a falha ao incluir membro não deve deixar uma mesa incompleta");
  } finally { await pg.close(); }
});
