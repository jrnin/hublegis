import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { createManifestationRouter, type ManifestationStore } from "./manifestationApi";
import { ManifestationStoreError } from "./errors";
import type { ManifestationStatusChangedNotice } from "./notifications";

function testServer(
  store: ManifestationStore,
  hasStaffAccess = true,
  openPrivateAttachment?: (input: { manifestationId: string; attachmentId: string; privateObjectKey: string }) => Promise<AsyncIterable<Uint8Array>>,
  notifyStatusChanged?: (notice: ManifestationStatusChangedNotice) => Promise<boolean>,
) {
  const app = express();
  app.use(express.json());
  app.use("/api/ouvidoria-esic", createManifestationRouter(
    store,
    [(req, _res, next) => {
      (req as typeof req & { staffUser?: boolean }).staffUser = true;
      next();
    }],
    async (req) => hasStaffAccess && (req as typeof req & { staffUser?: boolean }).staffUser
      ? { userId: "staff-1", globalRole: "executive", roles: [{ roleName: "OUVIDORIA_ATENDENTE", unitId: "unit-1" }], assignedUnitIds: [] }
      : undefined,
    openPrivateAttachment,
    notifyStatusChanged,
  ));
  const server = app.listen(0);
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server did not bind a port");
  const baseUrl = `http://127.0.0.1:${address.port}/api/ouvidoria-esic`;
  return { server, baseUrl };
}

function fakeStore(overrides: Partial<ManifestationStore> = {}) {
  const calls: Record<string, unknown[]> = {};
  const store: ManifestationStore = {
    getPortalOptions: async () => ({ types: [], subjects: [] }),
    createManifestation: async (submission, accessKeyHash) => {
      calls.create = [submission, accessKeyHash];
      return {
        protocol: "OUV-2026-ABCDEF",
        domain: submission.domain,
        state: "RECEBIDA",
        legalDueAt: new Date("2026-11-01T00:00:00.000Z"),
        currentDueAt: new Date("2026-11-01T00:00:00.000Z"),
      };
    },
    trackManifestation: async (protocol, accessKeyHash) => {
      calls.track = [protocol, accessKeyHash];
      return { protocol, state: "RECEBIDA", history: [] };
    },
    listStaffManifestations: async (context) => {
      calls.list = [context];
      return [];
    },
    getStaffManifestation: async (id, context) => {
      calls.get = [id, context];
      return { id, title: "Request" };
    },
    getStaffAttachment: async (manifestationId, attachmentId, context) => {
      calls.getAttachment = [manifestationId, attachmentId, context];
      return { id: attachmentId, originalName: "document.pdf", verifiedMimeType: "application/pdf", byteLength: Buffer.byteLength("private PDF bytes"), privateObjectKey: "private/document" };
    },
    transitionManifestation: async (id, context, transition) => {
      calls.transition = [id, context, transition];
      return { id, state: transition.toState };
    },
    extendManifestationDeadline: async (id, context, extension) => {
      calls.extension = [id, context, extension];
      return { id, currentDueAt: "2026-11-06T00:00:00.000Z" };
    },
    ...overrides,
  };
  return { store, calls };
}

const anonymousRequest = {
  domain: "OUVIDORIA",
  manifestationTypeId: "8e4b0e08-3aac-49df-a37a-abcaf8412d55",
  title: "Iluminação pública",
  description: "Há uma lâmpada apagada na praça principal.",
  isAnonymous: true,
};

test("submission returns a one-time key while only its SHA-256 hash reaches persistence", async (t) => {
  const { store, calls } = fakeStore();
  const { server, baseUrl } = testServer(store);
  t.after(() => server.close());

  const response = await fetch(`${baseUrl}/manifestations`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(anonymousRequest),
  });
  const receipt = await response.json() as { protocol: string; accessKey: string; state: string };
  assert.equal(response.status, 201);
  assert.equal(receipt.protocol, "OUV-2026-ABCDEF");
  assert.equal(receipt.state, "RECEBIDA");
  assert.ok(receipt.accessKey.length >= 40);
  assert.equal("accessKeyHash" in receipt, false);
  const [, hash] = calls.create as [unknown, string];
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.notEqual(hash, receipt.accessKey);

  const track = await fetch(`${baseUrl}/track`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ protocol: receipt.protocol.toLowerCase(), accessKey: receipt.accessKey }),
  });
  assert.equal(track.status, 200);
  const [protocol, trackHash] = calls.track as [string, string];
  assert.equal(protocol, receipt.protocol);
  assert.equal(trackHash, hash);
});

test("anonymous submissions with identity data are rejected before persistence", async (t) => {
  const { store, calls } = fakeStore();
  const { server, baseUrl } = testServer(store);
  t.after(() => server.close());
  const response = await fetch(`${baseUrl}/manifestations`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...anonymousRequest,
      identity: { name: "Pessoa identificada", email: "person@example.org" },
    }),
  });
  assert.equal(response.status, 400);
  assert.equal(calls.create, undefined);
});

test("staff routes require an authorized staff context and pass it to scoped storage", async (t) => {
  const { store, calls } = fakeStore();
  const denied = testServer(store, false);
  t.after(() => denied.server.close());
  const deniedResponse = await fetch(`${denied.baseUrl}/staff/manifestations`);
  assert.equal(deniedResponse.status, 403);

  const allowed = testServer(store, true);
  t.after(() => allowed.server.close());
  const response = await fetch(`${allowed.baseUrl}/staff/manifestations`);
  assert.equal(response.status, 200);
  const [context] = calls.list as [{ userId: string; roles: { roleName: string }[] }];
  assert.equal(context.userId, "staff-1");
  assert.equal(context.roles[0]?.roleName, "OUVIDORIA_ATENDENTE");
});

test("staff attachment download streams only after scope authorization", async (t) => {
  const { store, calls } = fakeStore();
  let opened: unknown;
  const { server, baseUrl } = testServer(store, true, async (input) => {
    opened = input;
    return (async function* () { yield Buffer.from("private PDF bytes"); })();
  });
  t.after(() => server.close());
  const manifestationId = "d6b57ebd-466c-49dd-8dbd-47fa85730691";
  const attachmentId = "ca8393d9-d30a-4ee9-aad2-164ba7df8279";
  const response = await fetch(`${baseUrl}/staff/manifestations/${manifestationId}/attachments/${attachmentId}`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(await response.text(), "private PDF bytes");
  assert.deepEqual(opened, { manifestationId, attachmentId, privateObjectKey: "private/document" });
  assert.deepEqual(calls.getAttachment?.slice(0, 2), [manifestationId, attachmentId]);

  const denied = testServer(store, false, async () => { throw new Error("must not open"); });
  t.after(() => denied.server.close());
  const deniedResponse = await fetch(`${denied.baseUrl}/staff/manifestations/${manifestationId}/attachments/${attachmentId}`);
  assert.equal(deniedResponse.status, 403);
});

test("tracking does not reveal a request without its matching access key", async (t) => {
  const { store } = fakeStore({
    trackManifestation: async () => undefined,
  });
  const { server, baseUrl } = testServer(store);
  t.after(() => server.close());

  const response = await fetch(`${baseUrl}/track`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ protocol: "OUV-2026-ABCDEF", accessKey: "x".repeat(43) }),
  });
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { message: "Protocolo ou chave de consulta inválidos." });
});

test("staff transition endpoint validates and passes the transition with its authorized scope", async (t) => {
  const { store, calls } = fakeStore();
  const { server, baseUrl } = testServer(store);
  t.after(() => server.close());
  const id = "9e9117f8-ecf1-4f53-8e0d-1cc88457d94d";

  const response = await fetch(`${baseUrl}/staff/manifestations/${id}/transitions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      toState: "CONCLUIDO",
      internalNote: "Análise iniciada.",
      publicNote: "Sua manifestação está em análise.",
    }),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { id, state: "CONCLUIDO" });
  const [calledId, context, transition] = calls.transition as [
    string,
    { userId: string; roles: { roleName: string; unitId: string | null }[] },
    { toState: string; internalNote: string; publicNote: string },
  ];
  assert.equal(calledId, id);
  assert.equal(context.roles[0]?.unitId, "unit-1");
  assert.equal(transition.toState, "CONCLUIDO");
});

test("successful status changes notify the citizen email with only public information", async (t) => {
  const updatedAt = new Date("2026-10-04T15:30:00.000Z");
  const store = fakeStore({
    transitionManifestation: async () => ({
      id: "9e9117f8-ecf1-4f53-8e0d-1cc88457d94d",
      domain: "ESIC",
      protocol: "SIC-2026-ABCDEF",
      typeLabel: "Pedido de informação",
      unitName: "Secretaria Legislativa",
      identity: { name: "Cidadã", email: "cidada@example.org", phone: null },
      state: "EM_ANALISE",
      stateLabel: "Em análise",
      updatedAt,
    }),
  }).store;
  const notices: ManifestationStatusChangedNotice[] = [];
  const { server, baseUrl } = testServer(store, true, undefined, async (notice) => {
    notices.push(notice);
    return true;
  });
  t.after(() => server.close());
  const response = await fetch(`${baseUrl}/staff/manifestations/9e9117f8-ecf1-4f53-8e0d-1cc88457d94d/transitions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      toState: "EM_ANALISE",
      internalNote: "Não incluir no e-mail.",
      publicNote: "O pedido está em análise.",
    }),
  });
  assert.equal(response.status, 200);
  assert.equal(notices.length, 1);
  assert.equal(notices[0]?.to, "cidada@example.org");
  assert.equal(notices[0]?.domain, "ESIC");
  assert.equal(notices[0]?.statusLabel, "Em análise");
  assert.equal(notices[0]?.publicNote, "O pedido está em análise.");
  assert.equal("internalNote" in notices[0]!, false);
});

test("status changes do not send citizen emails when no email is recorded", async (t) => {
  let sent = false;
  const { store } = fakeStore();
  const { server, baseUrl } = testServer(store, true, undefined, async () => {
    sent = true;
    return true;
  });
  t.after(() => server.close());
  const response = await fetch(`${baseUrl}/staff/manifestations/9e9117f8-ecf1-4f53-8e0d-1cc88457d94d/transitions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ toState: "CANCELADO" }),
  });
  assert.equal(response.status, 200);
  assert.equal(sent, false);
});

test("unexpected server errors do not expose database details", async (t) => {
  const { store } = fakeStore({
    getPortalOptions: async () => {
      throw new Error('relation "ouvidoria_subject_categories" does not exist');
    },
  });
  const { server, baseUrl } = testServer(store);
  t.after(() => server.close());

  const response = await fetch(`${baseUrl}/options`);
  const body = await response.json() as { message: string };
  assert.equal(response.status, 500);
  assert.equal(body.message, "Não foi possível concluir a operação. Tente novamente em alguns minutos.");
  assert.equal(body.message.includes("ouvidoria_subject_categories"), false);
});

test("configured service errors remain clear without exposing unexpected server errors", async (t) => {
  const { store } = fakeStore({
    createManifestation: async () => {
      throw new ManifestationStoreError( "O recebimento está temporariamente indisponível porque não há prazo vigente configurado para este tipo.", 503);
    },
  });
  const { server, baseUrl } = testServer(store);
  t.after(() => server.close());

  const response = await fetch(`${baseUrl}/manifestations`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(anonymousRequest),
  });
  const body = await response.json() as { message: string };
  assert.equal(response.status, 503);
  assert.match(body.message, /não há prazo vigente configurado/);
});

test("extension endpoint validates days, required reason and mass assignment before writing", async (t) => {
  const { store, calls } = fakeStore();
  const { server, baseUrl } = testServer(store);
  t.after(() => server.close());
  const id = "9e9117f8-ecf1-4f53-8e0d-1cc88457d94d";
  for (const body of [
    { days: 0, reason: "Teste" }, { days: 1.5, reason: "Teste" },
    { days: 1, reason: "  " }, { days: 1 }, { days: 1, reason: "a".repeat(5001) },
    { days: 1, reason: "Teste", currentDueAt: "2099-01-01" },
    { days: 1, reason: "Teste", actorId: "another-user" },
  ]) {
    const response = await fetch(`${baseUrl}/staff/manifestations/${id}/extensions`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
    assert.equal(response.status, 400);
  }
  assert.equal(calls.extension, undefined);
  const response = await fetch(`${baseUrl}/staff/manifestations/${id}/extensions`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ days: 5, reason: " Justificativa interna " }),
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(calls.extension?.[2], { days: 5, reason: "Justificativa interna" });
});

test("extension endpoint rejects missing staff access and preserves permission/conflict errors", async (t) => {
  const id = "9e9117f8-ecf1-4f53-8e0d-1cc88457d94d";
  for (const status of [403, 404, 409]) {
    const { store } = fakeStore({
      extendManifestationDeadline: async () => {
        if (status === 404) return undefined;
        throw new ManifestationStoreError("Operação não permitida.", status);
      },
    });
    const { server, baseUrl } = testServer(store);
    t.after(() => server.close());
    const response = await fetch(`${baseUrl}/staff/manifestations/${id}/extensions`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ days: 5, reason: "Teste" }),
    });
    assert.equal(response.status, status);
  }
  const { store, calls } = fakeStore();
  const { server, baseUrl } = testServer(store, false);
  t.after(() => server.close());
  const response = await fetch(`${baseUrl}/staff/manifestations/${id}/extensions`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ days: 5, reason: "Teste" }),
  });
  assert.equal(response.status, 403);
  assert.equal(calls.extension, undefined);
});