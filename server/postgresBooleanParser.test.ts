import assert from "node:assert/strict";
import test from "node:test";
import { types } from "@neondatabase/serverless";
import {
  configurePostgresBooleanParser,
  parsePostgresBoolean,
} from "./postgresBooleanParser";

test("preserves native HTTP booleans and nullable cells", () => {
  assert.equal(parsePostgresBoolean(true), true);
  assert.equal(parsePostgresBoolean(false), false);
  assert.equal(parsePostgresBoolean(null), null);
});

test("accepts PostgreSQL text boolean representations", () => {
  for (const value of ["t", "true", "TRUE", "y", "yes", "on", "1"]) {
    assert.equal(parsePostgresBoolean(value), true, value);
  }
  for (const value of ["f", "false", "FALSE", "n", "no", "off", "0"]) {
    assert.equal(parsePostgresBoolean(value), false, value);
  }
});

test("rejects malformed values instead of silently treating them as inactive", () => {
  for (const value of [undefined, "", "unknown", 1, 0, {}, []]) {
    assert.throws(() => parsePostgresBoolean(value), TypeError);
  }
});

test("registers a scalar decoder that keeps inactive users inactive", () => {
  const previous = types.getTypeParser(16, "text");
  try {
    configurePostgresBooleanParser();
    const decode = types.getTypeParser(16, "text");
    assert.equal(decode(true as unknown as string), true);
    assert.equal(decode(false as unknown as string), false);
    assert.equal(decode("t"), true);
    assert.equal(decode("f"), false);
  } finally {
    types.setTypeParser(16, "text", previous);
  }
});