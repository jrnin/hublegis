import assert from "node:assert/strict";
import { test } from "node:test";
import { reduceSpeech } from "./speakers";
import { speakerCommandSchema, type SpeakerRecord } from "../../shared/sessionSpeakers";

const id = "60000000-0000-4000-8000-000000000001";
const record: SpeakerRecord = { id, name: "Vereador", photo: null, itemId: null, requestedAt: "2026-11-26T10:00:00Z", status: "requested", state: { context: "tribuna", durationSeconds: 180 } };
const initial = { activeSpeakerRequestId: null, timerStartedAt: null, timerElapsedSeconds: 0 };
test("grant does not start timer; pause and resume count only actual speech time", () => {
  const granted = reduceSpeech(record, { action: "grant_speaker", requestId: id, expectedRevision: 1 }, initial, new Date("2026-11-26T10:00:00Z"));
  assert.equal(granted.started, null);
  assert.equal(granted.state.grantedAt, "2026-11-26T10:00:00.000Z");
  const active = { ...record, status: granted.status, state: granted.state };
  const started = reduceSpeech(active, { action: "start_speaker", requestId: id, expectedRevision: 2 }, { ...initial, activeSpeakerRequestId: id }, new Date("2026-11-26T10:00:10Z"));
  const paused = reduceSpeech({ ...active, state: started.state }, { action: "pause_speaker", requestId: id, expectedRevision: 3 }, { activeSpeakerRequestId: id, timerStartedAt: started.started, timerElapsedSeconds: 0 }, new Date("2026-11-26T10:00:40Z"));
  assert.equal(paused.elapsed, 30);
  const resumed = reduceSpeech({ ...active, state: paused.state }, { action: "start_speaker", requestId: id, expectedRevision: 4 }, { activeSpeakerRequestId: id, timerStartedAt: null, timerElapsedSeconds: 30 }, new Date("2026-11-26T10:02:00Z"));
  const finished = reduceSpeech({ ...active, state: resumed.state }, { action: "finish_speaker", requestId: id, expectedRevision: 5 }, { activeSpeakerRequestId: id, timerStartedAt: resumed.started, timerElapsedSeconds: 30 }, new Date("2026-11-26T10:02:20Z"));
  assert.equal(finished.state.elapsedSeconds, 50);
  assert.equal(finished.state.startedAt, "2026-11-26T10:00:10.000Z");
  assert.equal(finished.state.finishedAt, "2026-11-26T10:02:20.000Z");
  assert.equal(finished.active, null);
});
test("extensions preserve elapsed time and require a reason", () => {
  assert.equal(speakerCommandSchema.safeParse({ action: "extend_speaker", requestId: id, expectedRevision: 1, seconds: 60 }).success, false);
  const extended = reduceSpeech({ ...record, status: "speaking" }, { action: "extend_speaker", requestId: id, expectedRevision: 1, seconds: 60, reason: "Complementar exposição" }, { ...initial, activeSpeakerRequestId: id, timerElapsedSeconds: 20 }, new Date());
  assert.equal(extended.state.durationSeconds, 240);
  assert.equal(extended.elapsed, 20);
});
test("active speech cannot be replaced or configured; cancellation retains time", () => {
  assert.throws(() => reduceSpeech(record, { action: "grant_speaker", requestId: id, expectedRevision: 1 }, { ...initial, activeSpeakerRequestId: "other" }, new Date()));
  assert.throws(() => reduceSpeech({ ...record, status: "speaking" }, { action: "configure_speaker", requestId: id, expectedRevision: 1, context: "tribuna", durationSeconds: 60 }, { ...initial, activeSpeakerRequestId: id }, new Date()));
  const cancelled = reduceSpeech({ ...record, status: "speaking" }, { action: "cancel_speaker", requestId: id, expectedRevision: 1, reason: "Interrupção justificada" }, { activeSpeakerRequestId: id, timerStartedAt: "2026-11-26T10:00:00Z", timerElapsedSeconds: 10 }, new Date("2026-11-26T10:00:05Z"));
  assert.equal(cancelled.state.elapsedSeconds, 15);
  assert.equal(cancelled.status, "cancelled");
});
test("queue ordering requires justification and valid ids", () => {
  assert.equal(speakerCommandSchema.safeParse({ action: "reorder_speakers", requestIds: [id], expectedRevision: 0, reason: "" }).success, false);
  assert.equal(speakerCommandSchema.safeParse({ action: "configure_speaker", requestId: id, expectedRevision: 0, context: "inventado", durationSeconds: -1 }).success, false);
  assert.equal(speakerCommandSchema.safeParse({
    action: "assign_speaker", expectedRevision: 0, councilorId: "councilor-1",
    context: "tribuna", durationSeconds: 300,
  }).success, true);
  assert.equal(speakerCommandSchema.safeParse({
    action: "assign_speaker", expectedRevision: 0, councilorId: "councilor-1",
    context: "tribuna", durationSeconds: 0,
  }).success, false);
});
