import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import OuvidoriaEsicAdmin from "./OuvidoriaEsicAdmin";

Object.assign(globalThis, { React });

function renderModule(canManage: boolean, canViewCases = true, canViewAudit = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { queryFn: async () => null } },
  });
  client.setQueryData(["/api/admin/ouvidoria-esic/access"], {
    canManage,
    canViewAudit,
    canViewCases,
  });
  client.setQueryData(["/api/ouvidoria-esic/staff/manifestations"], [{
    id: "case-1",
    protocol: "OUV-2026-ABC123",
    domain: "OUVIDORIA",
    title: "Iluminação pública",
    state: "RECEBIDA",
    stateLabel: "Recebida",
    isTerminal: false,
    unitId: "unit-obras",
    unitName: "Obras",
    isAnonymous: true,
    receivedAt: "2026-10-01T12:00:00.000Z",
    currentDueAt: "2026-10-15T12:00:00.000Z",
  }]);
  if (canManage) {
    client.setQueryData(["/api/admin/ouvidoria-esic/config"], {
      types: [],
      units: [],
      subjects: [],
      categories: [],
      subjectCategories: [],
      unitSubjects: [],
      unitUsers: [],
      roles: [],
      availableUsers: [],
      deadlineRules: [],
      protocols: [],
      states: [],
      transitions: [],
      permissions: { canManage: true, canViewAudit: false },
    });
  }

  try {
    return renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Router ssrPath="/ouvidoria-esic"><OuvidoriaEsicAdmin /></Router>
      </QueryClientProvider>,
    );
  } finally {
    client.clear();
  }
}

test("staff see the case queue inside the consolidated module page", () => {
  const html = renderModule(false);
  assert.match(html, /Atendimento de manifestações/);
  assert.match(html, /Métricas da fila autorizada/);
  assert.match(html, /OUV-2026-ABC123/);
  assert.doesNotMatch(html, /href="\/ouvidoria-esic\/atendimento"/);
});

test("administrators see the case relation directly, without configuration tabs", () => {
  const html = renderModule(true);
  assert.match(html, /Manifestações/);
  assert.match(html, /Métricas da fila autorizada/);
  assert.match(html, /OUV-2026-ABC123/);
  assert.doesNotMatch(html, /href="\/ouvidoria-esic\/atendimento"/);
  assert.doesNotMatch(html, /role="tab"/);
  assert.match(html, /href="\/settings\/ouvidoria"/);
});

test("auditors without case permission receive the dedicated settings link, not citizen records", () => {
  const html = renderModule(false, false, true);
  assert.match(html, /href="\/settings\/ouvidoria"/);
  assert.doesNotMatch(html, /OUV-2026-ABC123/);
  assert.doesNotMatch(html, /Auditoria do módulo/);
});