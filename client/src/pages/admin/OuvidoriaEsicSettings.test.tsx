import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import OuvidoriaEsicSettings from "./OuvidoriaEsicSettings";
import SettingsHome from "./SettingsHome";

Object.assign(globalThis, { React });
function renderSettings(canManage: boolean, canViewAudit: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { queryFn: async () => null, staleTime: Infinity } } });
  client.setQueryData(["/api/admin/ouvidoria-esic/access"], { canManage, canViewAudit, canViewCases: true });
  if (canManage) client.setQueryData(["/api/admin/ouvidoria-esic/config"], {
    types: [], units: [], subjects: [], categories: [], subjectCategories: [], unitSubjects: [],
    unitUsers: [], roles: [], availableUsers: [], deadlineRules: [], protocols: [], states: [],
    transitions: [], permissions: { canManage, canViewAudit },
  });
  client.setQueryData(["/api/admin/ouvidoria-esic/audit"], []);
  try {
    return renderToStaticMarkup(<QueryClientProvider client={client}><Router ssrPath="/settings/ouvidoria"><OuvidoriaEsicSettings /></Router></QueryClientProvider>);
  } finally { client.clear(); }
}

test("administrators have all eight configuration sections at dedicated settings page", () => {
  const html = renderSettings(true, true);
  for (const title of ["Tipos", "Unidades", "Assuntos e categorias", "Vínculos", "Responsáveis e RBAC", "Prazos e protocolo", "Estados base", "Auditoria"]) assert.ok(html.includes(title), title);
  assert.match(html, /href="\/settings"/);
  assert.match(html, /href="\/ouvidoria-esic"/);
  assert.doesNotMatch(html, /Atendimento de manifestações<\/h1>/);
});

test("attendants cannot access configuration controls; auditors retain audit-only access", () => {
  const staff = renderSettings(false, false);
  assert.match(staff, /Configurações restritas/);
  assert.doesNotMatch(staff, /role="tab"/);
  const auditor = renderSettings(false, true);
  assert.match(auditor, /Auditoria do módulo/);
  assert.doesNotMatch(auditor, /role="tab"/);
});

test("settings hub provides dedicated module and existing legislative settings destinations", () => {
  const html = renderToStaticMarkup(<Router ssrPath="/settings"><SettingsHome /></Router>);
  assert.match(html, /href="\/settings\/ouvidoria"/);
  assert.match(html, /href="\/settings\/activity-documents"/);
});