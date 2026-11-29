import assert from "node:assert/strict";
import test from "node:test";
import {
  canUseSessionAgendaPermission,
  defaultSessionAgendaPermissions,
  permissionForSessionAgendaTransition,
  sessionAgendaPermissionsSchema,
  sessionAgendaSectionsSchema,
  sessionAgendaTransitionSchema,
  targetStatusForAgendaAction,
} from "../../shared/sessionAgendas";

test("agenda permissions are profile-based and administrators remain authorized", () => {
  const settings = sessionAgendaPermissionsSchema.parse({
    prepareRoles: ["admin", "councilor"],
    reviewRoles: ["admin", "executive"],
    publishRoles: ["admin"],
  });
  assert.equal(canUseSessionAgendaPermission("councilor", "prepareRoles", settings), true);
  assert.equal(canUseSessionAgendaPermission("councilor", "reviewRoles", settings), false);
  assert.equal(canUseSessionAgendaPermission("executive", "reviewRoles", settings), true);
  assert.equal(canUseSessionAgendaPermission("executive", "publishRoles", settings), false);
  assert.equal(canUseSessionAgendaPermission("admin", "publishRoles", settings), true);
  assert.equal(canUseSessionAgendaPermission("unknown", "prepareRoles", settings), false);
  assert.deepEqual(defaultSessionAgendaPermissions, {
    prepareRoles: ["admin"],
    reviewRoles: ["admin"],
    publishRoles: ["admin"],
  });
  assert.equal(sessionAgendaPermissionsSchema.safeParse({
    prepareRoles: ["councilor"],
    reviewRoles: ["admin"],
    publishRoles: ["admin"],
  }).success, false);
  assert.equal(sessionAgendaPermissionsSchema.safeParse({
    prepareRoles: ["admin", "admin"],
    reviewRoles: ["admin"],
    publishRoles: ["admin"],
  }).success, false);
});

test("each agenda transition is assigned to preparation or review authorization", () => {
  assert.equal(permissionForSessionAgendaTransition("submit_review"), "prepareRoles");
  for (const action of ["return_to_draft", "cancel", "start_execution", "complete", "archive"]) {
    assert.equal(permissionForSessionAgendaTransition(action), "reviewRoles");
  }
  assert.equal(permissionForSessionAgendaTransition("unknown"), null);
});

test("sections preserve configured order and accept activity, document and standalone items", () => {
  const parsed = sessionAgendaSectionsSchema.parse([
    {
      id: "ordem",
      title: "Ordem do Dia",
      items: [
        { id: "activity", kind: "activity", activityId: 3, appreciationType: "votacao" },
        { id: "document", kind: "document", documentId: 8, appreciationType: "leitura" },
        { id: "standalone", kind: "avulso", title: "Explicação pessoal", appreciationType: "discussao" },
      ],
    },
    { id: "expediente", title: "Expediente", items: [] },
  ]);
  assert.deepEqual(parsed.map((section) => section.title), ["Ordem do Dia", "Expediente"]);
  assert.deepEqual(parsed[0].items.map((item) => item.id), ["activity", "document", "standalone"]);
});

test("sections reject duplicate ids and unlinked or incomplete sources", () => {
  assert.equal(sessionAgendaSectionsSchema.safeParse([
    { id: "one", title: "Expediente", items: [{ id: "same", kind: "avulso", title: "Item" }] },
    { id: "one", title: "Ordem do Dia", items: [{ id: "same", kind: "document", documentId: 2 }] },
  ]).success, false);
  assert.equal(sessionAgendaSectionsSchema.safeParse([
    { id: "one", title: "Ordem do Dia", items: [{ id: "item", kind: "activity" }] },
  ]).success, false);
  assert.equal(sessionAgendaSectionsSchema.safeParse([
    { id: "one", title: "Ordem do Dia", items: [{ id: "item", kind: "document" }] },
  ]).success, false);
  assert.equal(sessionAgendaSectionsSchema.safeParse([
    { id: "one", title: "Ordem do Dia", items: [{ id: "item", kind: "avulso" }] },
  ]).success, false);
  assert.equal(sessionAgendaSectionsSchema.safeParse([
    { id: "one", title: "Ordem do Dia", items: [{ id: "item", kind: "avulso", title: "Item", documentId: 2 }] },
  ]).success, false);
});

test("agenda state transitions follow the configured lifecycle and require justification", () => {
  assert.equal(targetStatusForAgendaAction("rascunho", "submit_review"), "revisao");
  assert.equal(targetStatusForAgendaAction("revisao", "return_to_draft"), "rascunho");
  assert.equal(targetStatusForAgendaAction("publicada", "start_execution"), "execucao");
  assert.equal(targetStatusForAgendaAction("execucao", "complete"), "concluida");
  assert.equal(targetStatusForAgendaAction("concluida", "archive"), "arquivada");
  assert.equal(targetStatusForAgendaAction("publicada", "archive"), null);
  assert.equal(sessionAgendaTransitionSchema.safeParse({ action: "cancel", expectedRevision: 0 }).success, false);
  assert.equal(sessionAgendaTransitionSchema.safeParse({ action: "cancel", expectedRevision: 0, justification: "Deliberação suspensa" }).success, true);
});
