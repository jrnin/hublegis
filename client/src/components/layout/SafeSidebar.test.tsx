import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import SafeSidebar from "./SafeSidebar";
import { accessModules } from "@shared/moduleAccess";

// tsx uses the project's classic JSX setting; Vite supplies React in the app.
Object.assign(globalThis, { React });

function renderSidebar(
  path: string,
  access: { role: string; modules: string[] } = {
    role: "admin",
    modules: accessModules.map((module) => module.id),
  },
) {
  const client = new QueryClient({
    defaultOptions: { queries: { queryFn: async () => null } },
  });
  client.setQueryData(["/api/auth/user"], { name: "Administrador de teste", role: "admin" });
  client.setQueryData(["/api/module-access/mine"], access);
  try {
    return renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Router ssrPath={path}>
          <SafeSidebar />
        </Router>
      </QueryClientProvider>,
    );
  } finally {
    client.clear();
  }
}

function linkMarkup(html: string, href: string) {
  const link = html.match(new RegExp(`<a\\b[^>]*href="${href}"[^>]*>[\\s\\S]*?</a>`));
  assert.ok(link, `Missing navigation link: ${href}`);
  return link[0];
}

test("the active sidebar has one entry for the consolidated module", () => {
  const html = renderSidebar("/dashboard");
  assert.match(linkMarkup(html, "/ouvidoria-esic"), /Ouvidoria &amp; e-SIC/);
  assert.doesNotMatch(html, /href="\/ouvidoria-esic\/atendimento"/);
  assert.match(html, /overflow-y-auto/);
});

test("configuration highlights only its own menu entry", () => {
  const html = renderSidebar("/ouvidoria-esic");
  assert.match(linkMarkup(html, "/ouvidoria-esic"), /aria-current="page"/);
});

test("the forms module links to its existing route and is highlighted there", () => {
  const html = renderSidebar("/formularios");
  const formsLink = linkMarkup(html, "/formularios");
  assert.match(formsLink, /Formulários/);
  assert.match(formsLink, /aria-current="page"/);
});

test("the Emendas entry opens its informational admin screen", () => {
  const html = renderSidebar("/emendas");
  const emendasLink = linkMarkup(html, "/emendas");
  assert.match(emendasLink, /Emendas Impositivas/);
  assert.match(emendasLink, /aria-current="page"/);
});

test("Gestão de Sessões exposes its submodules and highlights the selected one", () => {
  const html = renderSidebar("/gestao-sessoes/pautas");
  assert.match(linkMarkup(html, "/gestao-sessoes"), /Gestão de Sessões/);
  for (const [href, label] of [
    ["/gestao-sessoes/pautas", "Gestão de pautas"],
    ["/gestao-sessoes/presenca", "Gestão de presença"],
    ["/gestao-sessoes/mesa-diretora", "Mesa diretora"],
    ["/gestao-sessoes/painel-vereador", "Painel do vereador"],
    ["/gestao-sessoes/painel-publico", "Painel público do plenário"],
    ["/gestao-sessoes/resultados", "Resultados e transparência"],
    ["/gestao-sessoes/central-comando", "Central de Comando"],
    ["/gestao-sessoes/oradores", "Gestão de Oradores"],
    ["/gestao-sessoes/votacao-eletronica", "Votação Eletrônica"],
    ["/gestao-sessoes/atas-relatorios", "Atas e Relatórios"],
  ]) {
    assert.match(linkMarkup(html, href), new RegExp(label));
  }
  assert.match(linkMarkup(html, "/gestao-sessoes/pautas"), /aria-current="page"/);
});

test("both settings sections highlight the common settings entry", () => {
  for (const path of ["/settings", "/settings/ouvidoria", "/settings/activity-documents"]) {
    const html = renderSidebar(path);
    assert.match(linkMarkup(html, "/settings"), /aria-current="page"/);
    assert.doesNotMatch(linkMarkup(html, "/ouvidoria-esic"), /aria-current="page"/);
  }
});

test("navigation is organized in accessible collapsible groups and preserves dashboard access", () => {
  const html = renderSidebar("/gestao-sessoes/pautas");
  assert.match(linkMarkup(html, "/dashboard"), /Dashboard/);
  assert.match(linkMarkup(html, "/gestao-sessoes/pautas"), /aria-current="page"/);
  assert.match(html, /aria-expanded="true" aria-controls="sidebar-group-legislativo"/);
  assert.match(html, /Processo legislativo/);
  assert.match(html, /Atendimento ao cidadão/);
  assert.match(html, /Conteúdo do portal/);
  assert.match(html, /Administração/);
  assert.match(html, /Gestão institucional/);
  assert.match(html, /aria-controls="sidebar-session-routes"/);
});

test("the auth profile role alone does not grant links without module permission", () => {
  const html = renderSidebar("/dashboard", { role: "restricted", modules: [] });
  assert.doesNotMatch(html, /href="\/dashboard"/);
  assert.doesNotMatch(html, /href="\/users"/);
  assert.doesNotMatch(html, /Processo legislativo/);
  assert.doesNotMatch(html, /Atendimento ao cidadão/);
  assert.doesNotMatch(html, /Gestão institucional/);
});

test("sidebar only renders links included in the confirmed profile access", () => {
  const html = renderSidebar("/dashboard", { role: "restricted", modules: ["dashboard"] });
  assert.match(linkMarkup(html, "/dashboard"), /Dashboard/);
  assert.doesNotMatch(html, /href="\/gestao-sessoes"/);
  assert.doesNotMatch(html, /href="\/users"/);
});

test("session sidebar shows only the independently authorized submodules", () => {
  const html = renderSidebar("/gestao-sessoes/votacao-eletronica", { role: "restricted", modules: ["session-voting"] });
  assert.match(linkMarkup(html, "/gestao-sessoes"), /Gestão de Sessões/);
  assert.match(linkMarkup(html, "/gestao-sessoes/votacao-eletronica"), /Votação Eletrônica/);
  assert.doesNotMatch(html, /href="\/gestao-sessoes\/pautas"/);
  assert.doesNotMatch(html, /href="\/gestao-sessoes\/presenca"/);
});