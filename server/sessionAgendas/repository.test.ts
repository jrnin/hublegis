import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { SessionAgendaSection } from "../../shared/sessionAgendas";
import { SessionAgendaRepository } from "./repository";
import { SessionAgendaNotifications } from "./notifications";

async function setup() {
  const pg = new PGlite();
  await pg.exec(`
    CREATE TABLE events (
      id serial PRIMARY KEY, event_number integer NOT NULL, event_date timestamp NOT NULL,
      event_time varchar NOT NULL, category varchar NOT NULL, status varchar NOT NULL,
      description text NOT NULL, location varchar NOT NULL, legislature_id integer NOT NULL DEFAULT 5
    );
    CREATE TABLE users (
      id varchar PRIMARY KEY, name varchar NOT NULL, email varchar,
      role varchar NOT NULL DEFAULT 'councilor', is_active boolean NOT NULL DEFAULT true,
      legislature_id integer
    );
    CREATE TABLE documents (
      id serial PRIMARY KEY, document_number integer NOT NULL, document_type varchar NOT NULL,
      exercicio varchar NOT NULL,
      document_date timestamp NOT NULL, author_type varchar NOT NULL, description text NOT NULL,
      file_path varchar, file_name varchar, file_type varchar, status varchar NOT NULL,
      event_id integer, parent_document_id integer, updated_at timestamp DEFAULT now()
    );
  `);
  await pg.exec(await readFile("migrations/0018_session_agendas.sql", "utf8"));
  await pg.exec(await readFile("migrations/0019_session_agenda_permissions.sql", "utf8"));
  await pg.exec(await readFile("migrations/0030_session_agenda_notifications.sql", "utf8"));
  await pg.exec(`
    INSERT INTO users(id, name, email, role, legislature_id) VALUES
      ('admin-1', 'Admin de teste', NULL, 'admin', NULL),
      ('councilor-1', 'Vereador Um', 'um@example.invalid', 'councilor', 5),
      ('councilor-2', 'Vereador Dois', NULL, 'councilor', 5),
      ('councilor-other', 'Outra Legislatura', 'outro@example.invalid', 'councilor', 6),
      ('councilor-inactive', 'Inativo', 'inativo@example.invalid', 'councilor', 5);
    UPDATE users SET is_active=false WHERE id='councilor-inactive';
  `);
  const sql = async (query: string, params: unknown[] = []) =>
    (await pg.query(query, params as any[])).rows;
  const repository = new SessionAgendaRepository(sql);
  const event = await pg.query(`
    INSERT INTO events(event_number,event_date,event_time,category,status,description,location)
    VALUES (7,'2026-11-26 18:00','18h','Sessão Ordinária','Aberto','Sessão de teste','Plenário')
    RETURNING id
  `);
  return { pg, repository, sql, eventId: Number(event.rows[0].id) };
}

const sections: SessionAgendaSection[] = [
  {
    id: "ordem",
    title: "Ordem do Dia",
    items: [{
      id: "item",
      kind: "avulso",
      title: "Discussão de matéria",
      appreciationType: "votacao",
      turn: "1º turno",
      quorumRule: "Maioria simples",
      author: "Mesa Diretora",
      ementa: "Texto demonstrativo",
      legalBasis: "Regimento Interno",
    }],
  },
];

test("agenda content, lifecycle, PDF registration and retification persist with document history", async () => {
  const { pg, repository, eventId } = await setup();
  try {
    const created = await repository.create(eventId, "admin-1");
    assert.equal((created as any).agenda.status, "rascunho");
    assert.deepEqual((created as any).agenda.sections.map((section: any) => section.title), ["Expediente", "Ordem do Dia"]);

    const saved = await repository.save((created as any).agenda.id, 0, sections, "admin-1");
    assert.equal((saved as any).agenda.revision, 1);
    assert.equal((saved as any).agenda.sections[0].items[0].quorumRule, "Maioria simples");

    await repository.transition((saved as any).agenda.id, 1, "rascunho", "revisao", "submit_review", "", "admin-1");
    assert.equal(Number((await pg.query("SELECT count(*)::integer AS count FROM session_agenda_notifications")).rows[0].count), 0,
      "Drafts and review submissions do not send a preview link before publication.");
    const published = await repository.publish(
      (saved as any).agenda.id, 2, "admin-1",
      { path: "r2/12345678901234567890123456789012/bucket/documents/2026/11/00000000-0000-4000-8000-000000000001", name: "pauta.pdf", mimeType: "application/pdf" },
      "publish",
    );
    assert.equal((published as any).agenda.status, "publicada");
    assert.equal((published as any).publishedDocument.documentType, "Pauta");
    assert.equal((published as any).publishedDocument.fileName, "pauta.pdf");
    let notificationRows = await pg.query(`
      SELECT recipient_user_id, email_status, message, link_path
      FROM session_agenda_notifications ORDER BY recipient_user_id
    `);
    assert.deepEqual(notificationRows.rows, [
      {
        recipient_user_id: "councilor-1", email_status: "pending",
        message: "A pauta da Sessão Ordinária nº 7, em 26/11/2026, foi publicada e está disponível para leitura prévia.",
        link_path: `/eventos/${eventId}#pauta`,
      },
      {
        recipient_user_id: "councilor-2", email_status: "skipped",
        message: "A pauta da Sessão Ordinária nº 7, em 26/11/2026, foi publicada e está disponível para leitura prévia.",
        link_path: `/eventos/${eventId}#pauta`,
      },
    ]);

    const retified = await repository.publish(
      (saved as any).agenda.id, 3, "admin-1",
      { path: "r2/12345678901234567890123456789012/bucket/documents/2026/11/00000000-0000-4000-8000-000000000002", name: "pauta-retificada.pdf", mimeType: "application/pdf" },
      "retify", "Correção da ementa", sections,
    );
    assert.equal((retified as any).agenda.status, "publicada");
    assert.equal((retified as any).agenda.revision, 4);
    assert.equal((retified as any).publishedDocument.fileName, "pauta-retificada.pdf");
    notificationRows = await pg.query("SELECT recipient_user_id, published_document_id FROM session_agenda_notifications ORDER BY published_document_id, recipient_user_id");
    assert.equal(notificationRows.rows.length, 4, "Each published version gets one in-app notice for each matching active councilor.");
    const retificationMessages = await pg.query(`
      SELECT DISTINCT message FROM session_agenda_notifications
      WHERE published_document_id = $1::integer
    `, [(retified as any).publishedDocument.id]);
    assert.deepEqual(retificationMessages.rows, [{
      message: "A pauta da Sessão Ordinária nº 7, em 26/11/2026, foi retificada e está disponível para leitura prévia.",
    }]);
    await assert.rejects(() => repository.publish(
      (saved as any).agenda.id, 3, "admin-1",
      { path: "r2/12345678901234567890123456789012/bucket/documents/2026/11/00000000-0000-4000-8000-000000000003", name: "repetida.pdf", mimeType: "application/pdf" },
      "retify", "Repetição da mesma revisão", sections,
    ));
    assert.equal(Number((await pg.query("SELECT count(*)::integer AS count FROM session_agenda_notifications")).rows[0].count), 4,
      "Retrying the same stale revision cannot create another notice.");
    const docs = await pg.query("SELECT id, status, parent_document_id FROM documents ORDER BY id");
    assert.equal(docs.rows[0].status, "Alterada");
    assert.equal(Number(docs.rows[1].parent_document_id), Number(docs.rows[0].id));

    await repository.transition((saved as any).agenda.id, 4, "publicada", "cancelada", "cancel", "Sessão cancelada por motivo administrativo", "admin-1");
    assert.equal((await repository.get((saved as any).agenda.id) as any).publishedDocument.status, "Suspenso");
    const history = await repository.history((saved as any).agenda.id);
    assert.deepEqual(history.map((entry: any) => entry.action).reverse(), ["created", "saved", "submit_review", "publish", "retify", "cancel"]);
    assert.equal(history[0].justification, "Sessão cancelada por motivo administrativo");
    assert.equal(history[0].actorName, "Admin de teste");
    assert.ok(history.every((entry: any) => entry.actorId === "admin-1" && entry.actorName === "Admin de teste"));
    await assert.rejects(() => repository.save((saved as any).agenda.id, 3, sections, "admin-1"));
  } finally {
    await pg.close();
  }
});

test("one agenda per event and stale revisions are rejected", async () => {
  const { pg, repository, eventId } = await setup();
  try {
    const permissions = await pg.query(`
      SELECT prepare_roles, review_roles, publish_roles
      FROM session_agenda_permissions WHERE id = 1
    `);
    assert.deepEqual(permissions.rows[0], {
      prepare_roles: ["admin"],
      review_roles: ["admin"],
      publish_roles: ["admin"],
    });
    await repository.create(eventId, "admin-1");
    await assert.rejects(() => repository.create(eventId, "admin-2"));
    await assert.rejects(() => repository.save(1, 4, sections, "admin-1"));
  } finally {
    await pg.close();
  }
});

test("published agenda email outbox uses a configured sender, retries with the same idempotency key and scopes notices", async () => {
  const { pg, repository, sql, eventId } = await setup();
  try {
    const created = await repository.create(eventId, "admin-1");
    await repository.transition((created as any).agenda.id, 0, "rascunho", "revisao", "submit_review", "", "admin-1");
    await repository.publish(
      (created as any).agenda.id, 1, "admin-1",
      { path: "r2/test/pauta.pdf", name: "pauta.pdf", mimeType: "application/pdf" },
      "publish",
    );

    const env: NodeJS.ProcessEnv = {};
    const attempts: Array<{ to: string; from: string; idempotencyKey: string }> = [];
    let shouldFail = true;
    const service = new SessionAgendaNotifications(sql, async (message) => {
      attempts.push({ to: message.to, from: message.from, idempotencyKey: message.idempotencyKey });
      if (shouldFail) { shouldFail = false; return false; }
      return true;
    }, env, () => false);

    await service.dispatchDue();
    let states = await pg.query("SELECT recipient_user_id, email_status FROM session_agenda_notifications ORDER BY recipient_user_id");
    assert.deepEqual(states.rows, [
      { recipient_user_id: "councilor-1", email_status: "blocked" },
      { recipient_user_id: "councilor-2", email_status: "skipped" },
    ]);
    assert.equal(attempts.length, 0, "Never fall back to a sender address for another institution.");

    env.SESSION_AGENDA_NOTICE_FROM_EMAIL = "avisos@camara.example";
    await service.dispatchDue();
    assert.equal(attempts.length, 1);
    assert.equal(attempts[0].to, "um@example.invalid");
    assert.equal(attempts[0].from, "Câmara Municipal de Urânia <avisos@camara.example>");
    await pg.exec("UPDATE session_agenda_notifications SET email_next_attempt_at=now()");
    await service.dispatchDue();
    assert.equal(attempts.length, 2);
    assert.equal(attempts[0].idempotencyKey, attempts[1].idempotencyKey);
    states = await pg.query("SELECT recipient_user_id, email_status FROM session_agenda_notifications ORDER BY recipient_user_id");
    assert.deepEqual(states.rows, [
      { recipient_user_id: "councilor-1", email_status: "sent" },
      { recipient_user_id: "councilor-2", email_status: "skipped" },
    ]);

    const notices = await service.listForUser("councilor-1");
    assert.equal(notices.length, 1);
    assert.equal(notices[0].link, `/eventos/${eventId}#pauta`);
    assert.equal(notices[0].agenda.eventDate, "2026-11-26");
    assert.match(notices[0].message, /26\/11\/2026/);
    assert.equal(await service.markRead("councilor-other", Number(notices[0].id)), false);
    assert.equal(await service.markRead("councilor-1", Number(notices[0].id)), true);
    assert.equal((await service.listForUser("councilor-1"))[0].read, true);
    assert.equal((await service.listForUser("councilor-other")).length, 0);
    assert.equal(await service.remove("councilor-other", Number(notices[0].id)), false);
    assert.equal(await service.remove("councilor-1", Number(notices[0].id)), true);
    assert.equal((await service.listForUser("councilor-1")).length, 0);
  } finally {
    await pg.close();
  }
});

test("Development mail simulation never performs external sends", async () => {
  const { pg, repository, sql, eventId } = await setup();
  try {
    const created = await repository.create(eventId, "admin-1");
    await repository.transition((created as any).agenda.id, 0, "rascunho", "revisao", "submit_review", "", "admin-1");
    await repository.publish(
      (created as any).agenda.id, 1, "admin-1",
      { path: "r2/test/pauta.pdf", name: "pauta.pdf", mimeType: "application/pdf" },
      "publish",
    );
    let calls = 0;
    const service = new SessionAgendaNotifications(sql, async () => { calls++; return true; }, {}, () => true);
    await service.dispatchDue();
    assert.equal(calls, 0);
    const states = await pg.query("SELECT DISTINCT email_status FROM session_agenda_notifications WHERE recipient_email IS NOT NULL");
    assert.deepEqual(states.rows, [{ email_status: "simulated" }]);
  } finally {
    await pg.close();
  }
});
