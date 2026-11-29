import assert from "node:assert/strict";
import test from "node:test";
import { defaultDraftService, DraftServiceUnavailableError, unavailableDraftService } from "./service";
import type { DraftForm } from "./types";

test("list access fails closed when institutional context is not available", async () => {
  await assert.rejects(
    unavailableDraftService.list({ q: "", page: 1, pageSize: 10 }),
    DraftServiceUnavailableError,
  );
});

test("detail access fails closed when institutional context is not available", async () => {
  await assert.rejects(
    unavailableDraftService.detail("synthetic-id"),
    DraftServiceUnavailableError,
  );
});

test("reference data is not invented when official catalogs are unavailable", async () => {
  await assert.rejects(unavailableDraftService.references(), DraftServiceUnavailableError);
});

test("summary indicators are unavailable instead of displaying invented zeros", async () => {
  await assert.rejects(unavailableDraftService.summary(), DraftServiceUnavailableError);
});

test("creation is blocked until institutional authorization is provided", async () => {
  await assert.rejects(
    unavailableDraftService.create({} as DraftForm),
    (error: unknown) => error instanceof DraftServiceUnavailableError &&
      error.message.includes("criação está bloqueada"),
  );
});

test("editing is blocked until institutional authorization is provided", async () => {
  await assert.rejects(
    unavailableDraftService.update("synthetic-id", 1, {} as DraftForm),
    (error: unknown) => error instanceof DraftServiceUnavailableError &&
      error.message.includes("edição está bloqueada"),
  );
});

test("Node and production builds default to the fail-closed service", async () => {
  await assert.rejects(defaultDraftService.references(), DraftServiceUnavailableError);
});
