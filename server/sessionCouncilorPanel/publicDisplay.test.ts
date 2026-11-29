import assert from "node:assert/strict";
import { test } from "node:test";
import { publicDisplayMode, type PublicDisplaySession } from "../../shared/sessionPublicDisplay";
import { initialExecution } from "../../shared/sessionExecution";

function session(): PublicDisplaySession {
  return {
    event: { eventNumber: 1, eventDate: "2030-01-01", eventTime: "19:00", category: "Sessão Ordinária", status: "Andamento", location: "Plenário" },
    agendaStatus: "execucao", currentItem: null,
    attendance: { callOpen: false, total: 9, present: 0, minimum: null, quorumReached: null },
    runtime: { currentItemId: null, timerStartedAt: null, timerElapsedSeconds: 0, activeVotingRound: null },
  };
}

test("display switches between confirmed attendance, matter, speaker and waiting", () => {
  const state = session();
  assert.equal(publicDisplayMode(null), "waiting");
  assert.equal(publicDisplayMode(state), "waiting");
  state.attendance!.callOpen = true;
  assert.equal(publicDisplayMode(state), "attendance");
  state.attendance!.callOpen = false;
  state.currentItem = { id: "item", title: "Matéria", sectionTitle: "Ordem do Dia", appreciationType: "votacao" };
  state.runtime.currentItemId = "item";
  assert.equal(publicDisplayMode(state), "matter");
  state.activeSpeaker = { name: "Parlamentar", photo: null, context: "discussao", durationSeconds: 300 };
  assert.equal(publicDisplayMode(state), "speaker");
  state.activeSpeaker = null;
  assert.equal(publicDisplayMode(state), "matter");
});

test("display never selects results before proclamation AND explicit disclosure", () => {
  const state = session();
  state.currentItem = { id: "item", title: "Matéria", sectionTitle: "Ordem do Dia", appreciationType: "votacao" };
  state.runtime.currentItemId = "item";
  for (const phase of ["open", "closed", "tallied", "proclaimed"] as const) {
    state.runtime.votingState = {
      phase, disclosureAuthorized: false,
      tally: { favor: 6, against: 2, total: 8, talliedAt: "2030-01-01T19:00:00Z" },
      proclamation: { declaration: "Decisão da Presidência", basis: "Fundamento", proclaimedAt: "2030-01-01T19:00:00Z" },
    };
    assert.equal(publicDisplayMode(state), "voting");
  }
  state.runtime.votingState!.disclosureAuthorized = true;
  assert.equal(publicDisplayMode(state), "result");
  state.runtime.currentItemId = "other-item";
  assert.notEqual(publicDisplayMode(state), "result", "An old item's result cannot become the current result.");
});

test("suspended or finished sessions override stale live matter and speaker state", () => {
  const state = session();
  state.attendance!.callOpen = true;
  state.activeSpeaker = { name: "Parlamentar", photo: null, context: "tribuna", durationSeconds: 300 };
  state.runtime.execution = { ...initialExecution(), status: "suspended" };
  assert.equal(publicDisplayMode(state), "suspended");
  state.runtime.execution.status = "finished";
  assert.equal(publicDisplayMode(state), "finished");
  state.runtime.execution = null;
  state.agendaStatus = "concluida";
  assert.equal(publicDisplayMode(state), "finished");
});

test("attendance execution stage stays visible after closing the call until the operator advances", () => {
  const state = session();
  state.runtime.execution = { ...initialExecution(), status: "running", step: 1 };
  assert.equal(publicDisplayMode(state), "attendance");
  state.runtime.execution.step = 2;
  assert.equal(publicDisplayMode(state), "waiting");
});
