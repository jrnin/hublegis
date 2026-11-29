import assert from "node:assert/strict";
import test from "node:test";
import { appendDictation, speechErrorMessage } from "./speech";

test("dictation appends without replacing typed text", () => {
  assert.deepEqual(appendDictation("Texto digitado.", " Nova fala. "), { text: "Texto digitado. Nova fala.", full: false });
  assert.equal(appendDictation("Texto\n", "Nova fala").text, "Texto\nNova fala");
  assert.equal(appendDictation("", " Primeira fala ").text, "Primeira fala");
});

test("dictation ignores empty results and enforces the description limit", () => {
  assert.equal(appendDictation("Original", "  ").text, "Original");
  const existing = "x".repeat(9995);
  const result = appendDictation(existing, "mais palavras");
  assert.equal(result.text.length, 10000);
  assert.ok(result.text.startsWith(existing));
  assert.equal(result.full, true);
});

test("microphone errors provide actionable Portuguese explanations", () => {
  assert.match(speechErrorMessage("not-allowed"), /negado/);
  assert.match(speechErrorMessage("audio-capture"), /microfone/);
  assert.match(speechErrorMessage("no-speech"), /Nenhuma fala/);
  assert.match(speechErrorMessage("network"), /internet/);
  assert.match(speechErrorMessage("language-not-supported"), /português/);
  assert.match(speechErrorMessage("unknown"), /continue digitando/);
});