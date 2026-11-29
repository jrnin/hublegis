import assert from "node:assert/strict";
import { test } from "node:test";
import { transitionVoting } from "./voting";
import { canOpenConfiguredRound } from "../../shared/sessionElectronicVoting";
test("opening control is enabled before a round exists, not after one is already open", () => {
  const state: VotingState = {
    phase: "quorum", policy: { mode: "nominal", turn: "Único", versionDocumentId: null, rule: "Regra", basis: "Base", abstentionAllowed: false, abstentionBasis: "", correctionAllowed: false, correctionBasis: "" },
    quorum: { minimum: 2, present: 2, eligible: 3, rule: "Regra", basis: "Base", verifiedAt: new Date().toISOString() },
  };
  assert.equal(canOpenConfiguredRound(state, true, false), true);
  assert.equal(canOpenConfiguredRound(state, true, true), false);
  assert.equal(canOpenConfiguredRound(state, false, false), false);
  assert.equal(canOpenConfiguredRound({ ...state, quorum: { ...state.quorum!, present: 1 } }, true, false), false);
  assert.equal(canOpenConfiguredRound({ ...state, policy: undefined }, true, false), false);
});
import { votingCommandSchema, votingPhaseLabels, votingTransitions, type VotingCommand, type VotingPhase, type VotingState } from "../../shared/sessionVoting";

test("every voting action rejects states outside its explicit transition table", () => {
  for (const action of Object.keys(votingTransitions) as VotingCommand["action"][]) {
    for (const phase of Object.keys(votingPhaseLabels) as VotingPhase[]) {
      const state: VotingState = {
        phase, quorum: { minimum: 2, rule: "Regra informada", basis: "Base informada", present: 2, eligible: 3, verifiedAt: new Date().toISOString() },
        tally: { favor: 1, against: 1, total: 2, talliedAt: new Date().toISOString() },
      };
      const command = { action, expectedRevision: 1, minimum: 2, rule: "Regra informada", basis: "Base informada", reason: "Justificativa necessária", declaration: "Resultado confirmado" } as VotingCommand;
      if (votingTransitions[action].includes(phase)) assert.doesNotThrow(() => transitionVoting(state, command), `${phase} / ${action}`);
      else assert.throws(() => transitionVoting(state, command), `${phase} / ${action}`);
    }
  }
});

test("quorum must be explicitly verified and reached, without an assumed legal minimum", () => {
  assert.throws(() => transitionVoting({ phase: "quorum" }, { action: "open_vote", expectedRevision: 0 }));
  assert.throws(() => transitionVoting({ phase: "quorum", quorum: { minimum: 4, rule: "Regra", basis: "Base", present: 3, eligible: 5, verifiedAt: new Date().toISOString() } }, { action: "open_vote", expectedRevision: 0 }));
  assert.equal(votingCommandSchema.safeParse({ action: "verify_quorum", expectedRevision: 0 }).success, false);
});

test("proclamation requires a tally and an explicit declaration from the authority", () => {
  assert.throws(() => transitionVoting({ phase: "tallied" }, { action: "proclaim_result", expectedRevision: 0, declaration: "Resultado", basis: "Fundamento" }));
  assert.equal(votingCommandSchema.safeParse({ action: "proclaim_result", expectedRevision: 0, declaration: "", basis: "" }).success, false);
});

test("resuming an interrupted open round requires fresh quorum, never reuses its votes", () => {
  const suspended = transitionVoting({ phase: "open", roundId: "old-round", quorum: { minimum: 1, rule: "Regra", basis: "Base", present: 1, eligible: 3, verifiedAt: new Date().toISOString() } }, { action: "suspend_vote", reason: "Interrupção da sessão", expectedRevision: 0 });
  const resumed = transitionVoting(suspended, { action: "resume_vote", reason: "Retomada autorizada", expectedRevision: 1 });
  assert.equal(resumed.phase, "quorum");
  assert.equal(resumed.roundId, undefined);
  assert.equal(resumed.quorum, undefined);
});

test("exceptional changes require a reason", () => {
  for (const action of ["postpone_vote", "withdraw_vote", "suspend_vote", "annul_vote", "resume_vote"]) {
    assert.equal(votingCommandSchema.safeParse({ action, expectedRevision: 0, reason: "" }).success, false);
  }
});
