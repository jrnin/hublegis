import assert from "node:assert/strict";
import test from "node:test";
import {
  buildManifestationOpenedEmail,
  buildManifestationStaffOpenedEmail,
  buildManifestationStatusChangedEmail,
} from "./notifications";

test("opening email includes protocol and basic service details but no private consultation credential", () => {
  const email = buildManifestationOpenedEmail({
    to: "cidada@example.org",
    domain: "OUVIDORIA",
    receipt: {
      protocol: "OUV-2026-ABCDEF",
      openedAt: "2026-10-04T15:30:00.000Z",
      typeLabel: "Denúncia",
      unitName: "Secretaria Legislativa",
      legalDueAt: "2026-11-03T15:30:00.000Z",
      currentDueAt: "2026-11-03T15:30:00.000Z",
      statusLabel: "Recebida",
    },
  });
  assert.match(email.subject, /OUV-2026-ABCDEF/);
  assert.match(email.text, /Denúncia/);
  assert.match(email.text, /Secretaria Legislativa/);
  assert.match(email.text, /Protocolo: OUV-2026-ABCDEF/);
  assert.match(email.text, /04\/10\/2026/);
  assert.doesNotMatch(email.text, /access.?key|chave de acesso|senha/i);
});

test("staff opening email goes to the responsible address and omits citizen data", () => {
  const email = buildManifestationStaffOpenedEmail({
    domain: "ESIC",
    receipt: {
      protocol: "SIC-2026-ABCDEF",
      openedAt: "2026-10-04T15:30:00.000Z",
      typeLabel: "Pedido de informação",
      unitName: "Secretaria Legislativa",
      legalDueAt: "2026-11-03T15:30:00.000Z",
      currentDueAt: "2026-11-03T15:30:00.000Z",
      statusLabel: "Recebida",
    },
  });
  assert.equal(email.to, "esic@cmurania.sp.gov.br");
  assert.match(email.subject, /e-SIC/);
  assert.match(email.text, /SIC-2026-ABCDEF/);
  assert.match(email.text, /Pedido de informação/);
  assert.match(email.text, /Unidade responsável: Secretaria Legislativa/);
  assert.doesNotMatch(email.text, /access.?key|chave de acesso|senha|Pessoa cidadã|@example/i);
});

test("status email includes only the citizen-facing update", () => {
  const email = buildManifestationStatusChangedEmail({
    to: "cidada@example.org",
    domain: "ESIC",
    protocol: "SIC-2026-ABCDEF",
    typeLabel: "Pedido de informação",
    unitName: "Secretaria Legislativa",
    statusLabel: "Em análise",
    updatedAt: "2026-10-04T15:30:00.000Z",
    publicNote: "O pedido está em análise.",
  });
  assert.match(email.subject, /e-SIC/);
  assert.match(email.text, /Nova situação: Em análise/);
  assert.match(email.text, /O pedido está em análise/);
  assert.doesNotMatch(email.text, /nota interna|confidencial/i);
});