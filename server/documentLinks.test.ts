import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import type { Document } from "../shared/schema";
import { registerDocumentLinkRoutes } from "./documentLinks";

test("linked-document endpoints enforce authentication, target and relationship type", async () => {
  const calls: Array<[string, number]> = [];
  const linked = [{ id: 30, activityId: 4, parentDocumentId: 8, description: "Parecer vinculado" }] as Document[];
  const app = express();
  registerDocumentLinkRoutes(app, (req, res, next) => {
    if (req.headers.authorization !== "test-session") return res.sendStatus(401);
    next();
  }, {
    getDocument: async (id) => id === 8 ? { id } : undefined,
    getLegislativeActivity: async (id) => id === 4 ? { id } : undefined,
    getLinkedDocuments: async (kind, id) => {
      calls.push([kind, id]);
      return linked.filter((document) => (kind === "activity" ? document.activityId : document.parentDocumentId) === id);
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const get = (path: string, authenticated = true) => fetch(`${base}${path}`, {
    headers: authenticated ? { authorization: "test-session" } : {},
  });
  try {
    assert.equal((await get("/api/activities/4/documents", false)).status, 401);
    assert.deepEqual(calls, []);
    assert.deepEqual(await (await get("/api/activities/4/documents")).json(), linked);
    assert.deepEqual(await (await get("/api/documents/8/linked-documents")).json(), linked);
    assert.deepEqual(calls, [["activity", 4], ["document", 8]]);
    for (const id of ["0", "-1", "invalid", "1.5"]) {
      assert.equal((await get(`/api/documents/${id}/linked-documents`)).status, 400);
    }
    assert.equal((await get("/api/documents/99/linked-documents")).status, 404);
    assert.equal((await get("/api/activities/99/documents")).status, 404);
    assert.equal(calls.length, 2);
    linked.splice(0);
    assert.deepEqual(await (await get("/api/activities/4/documents")).json(), []);
    assert.deepEqual(await (await get("/api/documents/8/linked-documents")).json(), []);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("linked-document loading reports database failures instead of claiming an empty list", async () => {
  const app = express();
  registerDocumentLinkRoutes(app, (_req, _res, next) => next(), {
    getDocument: async () => ({ id: 8 }),
    getLegislativeActivity: async () => ({ id: 4 }),
    getLinkedDocuments: async () => { throw new Error("Database unavailable"); },
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/documents/8/linked-documents`);
    assert.equal(response.status, 500);
    assert.match((await response.json()).message, /Não foi possível carregar/);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("public timelines expose chronological descendants and download links without private storage metadata", async () => {
  const records = [
    { id: 30, parentDocumentId: 8, documentDate: "2026-02-01", filePath: "private/storage", createdBy: "internal-user" },
    { id: 31, parentDocumentId: 30, documentDate: "2026-01-01", filePath: null },
  ] as unknown as Document[];
  const app = express();
  registerDocumentLinkRoutes(app, (_req, res) => { res.sendStatus(401); }, {
    getDocument: async (id) => id === 8 ? { id } : undefined,
    getLegislativeActivity: async (id) => id === 4 ? { id, approved: true } : id === 5 ? { id, approved: false } : undefined,
    getLinkedDocuments: async (kind, id) => kind === "activity" ? [records[0]]
      : id === 31 ? [records[0]] // Legacy cycle must not repeat entries.
      : records.filter((record) => record.parentDocumentId === id),
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    for (const path of ["/api/public/documents/8/linked-documents", "/api/public/legislative-activities/4/documents"]) {
      const response = await fetch(base + path);
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.deepEqual(data.map((record: { id: number }) => record.id), [31, 30]);
      assert.equal(data[0].hasFile, false);
      assert.equal(data[0].downloadUrl, null);
      assert.equal(data[1].downloadUrl, "/api/public/document-download/30");
      assert.equal("filePath" in data[1], false);
      assert.equal("createdBy" in data[1], false);
    }
    assert.equal((await fetch(base + "/api/public/legislative-activities/5/documents")).status, 404);
    assert.equal((await fetch(base + "/api/public/documents/99/linked-documents")).status, 404);
    assert.equal((await fetch(base + "/api/public/documents/invalid/linked-documents")).status, 400);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
