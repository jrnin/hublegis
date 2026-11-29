import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import ModuleAccessBoundary from "./ModuleAccessBoundary";

// The direct tsx runner uses classic JSX; the Vite app supplies the automatic runtime.
Object.assign(globalThis, { React });

function render(path: string, role: string, modules: string[], seeded = true) {
  const client = new QueryClient({ defaultOptions: { queries: { queryFn: async () => null, retry: false, staleTime: Infinity } } });
  client.setQueryData(["/api/auth/user"], { id: "own", name: "Teste", role, isActive: true });
  if (seeded) client.setQueryData(["/api/module-access/mine"], { role, modules });
  let mounts = 0;
  function ProtectedContent() { mounts++; return <div>Conteúdo protegido</div>; }
  try {
    const html = renderToStaticMarkup(<QueryClientProvider client={client}><Router ssrPath={path}>
      <ModuleAccessBoundary><ProtectedContent /></ModuleAccessBoundary>
    </Router></QueryClientProvider>);
    return { html, mounts };
  } finally { client.clear(); }
}

test("unauthorized route children never mount, even when their URL is typed directly", () => {
  const blocked = render("/documents/new", "restricted", ["activities"]);
  assert.equal(blocked.mounts, 0);
  assert.doesNotMatch(blocked.html, /Conteúdo protegido/);
  assert.match(blocked.html, /href="\/activities"/);
});

test("profile configuration cannot be opened by a profile with ordinary settings access", () => {
  assert.equal(render("/settings/profiles", "restricted", ["settings"]).mounts, 0);
  assert.equal(render("/settings/profiles", "admin", []).mounts, 1);
});

test("permitted modules include their detail pages and sessions submodules", () => {
  assert.equal(render("/documents/123/edit", "restricted", ["documents"]).mounts, 1);
  assert.equal(render("/gestao-sessoes/votacao-eletronica", "councilor", ["sessions"]).mounts, 1);
  assert.equal(render("/news", "executive", ["news"]).mounts, 1);
});

test("session submodule grants are independent and permit the group landing page", () => {
  assert.equal(render("/gestao-sessoes/votacao-eletronica", "councilor", ["session-voting"]).mounts, 1);
  assert.equal(render("/gestao-sessoes", "councilor", ["session-voting"]).mounts, 1);
  assert.equal(render("/gestao-sessoes/pautas", "councilor", ["session-voting"]).mounts, 0);
});

test("a profile with no modules can edit itself but cannot open other profiles or the user directory", () => {
  assert.equal(render("/users/own", "restricted", []).mounts, 1);
  assert.equal(render("/users/own/edit", "restricted", []).mounts, 1);
  assert.equal(render("/users/other", "restricted", []).mounts, 0);
  assert.equal(render("/users", "restricted", []).mounts, 0);
  assert.equal(render("/unregistered-page", "restricted", []).mounts, 0);
});

test("while the access response is unavailable no protected content mounts", () => {
  assert.equal(render("/documents", "restricted", [], false).mounts, 0);
});
