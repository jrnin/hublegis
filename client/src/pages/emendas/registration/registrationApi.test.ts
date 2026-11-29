import assert from "node:assert/strict";
import { test } from "node:test";
import { emendasPublicApi, emendasRegistrationApi } from "../registrationApi.ts";

test("createOption sends only the fields accepted by the create endpoint", async () => {
  const originalFetch = globalThis.fetch;
  let capturedBody = "";
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    capturedBody = String(init?.body ?? "");
    return new Response(JSON.stringify({
      id: "d0e3d40a-8a46-4db8-b550-b4ebed443f21",
      code: "municipal",
      label: "Municipal",
      isActive: true,
      sortOrder: 10,
    }), { status: 201, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;

  try {
    await emendasRegistrationApi.createOption("sphere", {
      label: "Municipal",
      code: "municipal",
      sortOrder: 10,
      isActive: true,
    } as { label: string; code?: string; sortOrder: number });
    assert.deepEqual(JSON.parse(capturedBody), {
      label: "Municipal",
      code: "municipal",
      sortOrder: 10,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("public consultation uses GET-only public endpoints and encodes its filters", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body: unknown }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      body: init?.body,
    });
    const payload = calls.length === 1
      ? { exercises: [2026], authors: ["Ana Silva"] }
      : calls.length === 2
        ? []
        : { id: "d0e3d40a-8a46-4db8-b550-b4ebed443f21" };
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    await emendasPublicApi.filters();
    await emendasPublicApi.list({ exerciseYear: 2026, author: "Ana & João" });
    await emendasPublicApi.detail("d0e3d40a-8a46-4db8-b550-b4ebed443f21");

    assert.deepEqual(calls.map(({ url, method, body }) => ({ url, method, body })), [
      { url: "/api/public/emendas/filters", method: "GET", body: undefined },
      { url: "/api/public/emendas?exerciseYear=2026&author=Ana+%26+Jo%C3%A3o", method: "GET", body: undefined },
      { url: "/api/public/emendas/d0e3d40a-8a46-4db8-b550-b4ebed443f21", method: "GET", body: undefined },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
