import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import OuvidoriaEsicCases from "./OuvidoriaEsicCases";
import { manifestationSituations, manifestationSituationLabel } from "@shared/manifestationWorkflow";
import { workflowStateOptions, type WorkflowState } from "./ouvidoriaWorkflow";

Object.assign(globalThis, { React });
const catalog: WorkflowState[] = (["OUVIDORIA", "ESIC"] as const).flatMap((domain) =>
  manifestationSituations.map((state, index) => ({ domain, ...state, sortOrder: index + 1 })));

test("filter has just three situations, shared by both services, independent of queue data", () => {
  assert.deepEqual(workflowStateOptions(catalog), [
    { value: "EM_ANALISE", label: "Em análise" },
    { value: "CONCLUIDO", label: "Concluído" },
    { value: "CANCELADO", label: "Cancelado" },
  ]);
  assert.deepEqual(workflowStateOptions([...catalog].reverse()), workflowStateOptions(catalog));
  assert.deepEqual(workflowStateOptions([]), []);
});

test("historical situations are simplified without confusing denied information with cancellation", () => {
  assert.equal(manifestationSituationLabel("EM_TRIAGEM"), "Em análise");
  assert.equal(manifestationSituationLabel("AGUARDANDO_COMPLEMENTACAO"), "Em análise");
  assert.equal(manifestationSituationLabel("CONCLUIDA"), "Concluído");
  assert.equal(manifestationSituationLabel("ACESSO_NEGADO"), "Concluído");
  assert.equal(manifestationSituationLabel("ARQUIVADA"), "Cancelado");
  assert.equal(manifestationSituationLabel("CUSTOM"), "Situação anterior");
});

test("administrator queue renders all three situations even without manifestations", () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(["/api/ouvidoria-esic/staff/manifestations"], []);
  client.setQueryData(["/api/admin/ouvidoria-esic/workflow-states"], catalog);
  try {
    const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
      React.createElement(OuvidoriaEsicCases)));
    for (const state of manifestationSituations) assert.ok(html.includes(`value="${state.code}"`));
    assert.equal((html.match(/value="EM_ANALISE"/g) ?? []).length, 1);
    assert.ok(html.includes("Concluído"));
    assert.ok(html.includes("Cancelado"));
  } finally { client.clear(); }
});
