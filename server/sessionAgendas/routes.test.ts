import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { registerSessionAgendaRoutes } from "./routes";

const statuses = ["rascunho", "revisao", "publicada", "execucao", "concluida", "arquivada", "cancelada"] as const;

function makeRecord(status: typeof statuses[number], id: number) {
  return {
    agenda: {
      id,
      eventId: id,
      status,
      sections: [{ id: "ordem-do-dia", title: `Conteúdo ${status}`, items: [] }],
    },
    event: { id },
    publishedDocument: {
      id: id + 100,
      fileName: `pauta-${status}.pdf`,
      status: "Ativo",
      parentDocumentId: null,
    },
  };
}

test("public agenda routes hide drafts and reviews while preserving published and cancelled agendas", async () => {
  const records = statuses.map((status, index) => makeRecord(status, index + 1));
  const byEvent = new Map(records.map((record) => [record.agenda.eventId, record]));
  const app = express();
  registerSessionAgendaRoutes(app, {
    repository: {
      async list() { return records; },
      async getByEvent(eventId) { return byEvent.get(eventId) ?? null; },
    },
    async sql() {
      return [{ activities: [], documents: [] }];
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    const listingResponse = await fetch(`${baseUrl}/api/public/session-agendas`);
    assert.equal(listingResponse.status, 200);
    const privateNotifications = await fetch(`${baseUrl}/api/session-agenda-notifications`);
    assert.equal(privateNotifications.status, 401, "Internal notices must never be readable without an authenticated account.");
    const listing = await listingResponse.json();
    assert.deepEqual(listing.map((row: { status: string }) => row.status), [
      "publicada", "execucao", "concluida", "arquivada", "cancelada",
    ]);
    assert.equal(listing.some((row: { status: string }) => ["rascunho", "revisao"].includes(row.status)), false);

    for (const id of [1, 2]) {
      const response = await fetch(`${baseUrl}/api/public/events/${id}/agenda`);
      assert.equal(response.status, 200);
      assert.equal(await response.json(), null, `event ${id} must not expose an unpublished agenda`);
    }

    for (const [id, status, label, cancelled] of [
      [3, "publicada", "Publicada", false],
      [7, "cancelada", "Cancelada", true],
    ] as const) {
      const response = await fetch(`${baseUrl}/api/public/events/${id}/agenda`);
      assert.equal(response.status, 200);
      const detail = await response.json();
      assert.equal(detail.status, status);
      assert.equal(detail.statusLabel, label);
      assert.equal(detail.cancelled, cancelled);
      assert.equal(detail.publishedDocument.fileName, `pauta-${status}.pdf`);
      assert.equal(detail.publishedDocument.downloadUrl, `/api/public/document-download/${id + 100}`);
      assert.equal(detail.sections[0].title, `Conteúdo ${status}`);
    }
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
