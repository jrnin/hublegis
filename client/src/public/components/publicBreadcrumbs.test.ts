import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { getPublicBreadcrumbs } from "./publicBreadcrumbs";

test("homepage aliases never render breadcrumbs", () => {
  for (const path of ["/", "/public", "/public/", "/?busca=teste", "/public/#inicio"]) {
    assert.deepEqual(getPublicBreadcrumbs(path), [], path);
  }
});

test("every registered public page has a readable current page and a home link", async () => {
  const source = await readFile(new URL("../PublicRoutes.tsx", import.meta.url), "utf8");
  const routes = [...source.matchAll(/<Route path="([^"]+)"/g)].map(match => match[1]);
  assert.ok(routes.length > 30);
  for (const route of routes.filter(route => route !== "/" && route !== "/public")) {
    const url = route.replace(":id", "999123").replace(":slug", "vereador-teste");
    const crumbs = getPublicBreadcrumbs(url);
    assert.ok(crumbs.length >= 2, route);
    assert.equal(crumbs[0].label, "Início", route);
    assert.ok(crumbs[0].href, route);
    assert.ok(crumbs.at(-1)?.label, route);
    assert.equal(crumbs.at(-1)?.href, undefined, route);
    assert.equal(JSON.stringify(crumbs.map(c => c.label)).includes("999123"), false, route);
    assert.equal(JSON.stringify(crumbs.map(c => c.label)).includes("vereador-teste"), false, route);
  }
});

test("details have working parent listings instead of fabricated paths", () => {
  const cases = [
    ["/documentos/123", "/public/documentos"],
    ["/public/documentos/123", "/public/documentos"],
    ["/noticias/123", "/public/noticias"],
    ["/vereadores/fulano", "/public/vereadores"],
    ["/licitacoes/123", "/licitacoes"],
    ["/emendas-publicas/123", "/emendas-publicas"],
    ["/public/formularios/123", "/public/formularios"],
    ["/eventos/123", "/public/sessoes"],
    ["/public/eventos/123", "/public/sessoes"],
    ["/ouvidoria/nova/OUVIDORIA", "/ouvidoria"],
    ["/ouvidoria/nova/ESIC", "/ouvidoria"],
    ["/ouvidoria/consultar", "/ouvidoria"],
  ];
  for (const [url, parent] of cases) {
    assert.equal(getPublicBreadcrumbs(url).at(-2)?.href, parent, url);
  }
});

test("query strings and trailing slashes do not change the displayed path", () => {
  assert.deepEqual(getPublicBreadcrumbs("/public/documentos/?categoria=Concurso#lista"), getPublicBreadcrumbs("/public/documentos"));
  assert.deepEqual(getPublicBreadcrumbs("/ouvidoria/consultar?protocolo=privado"), getPublicBreadcrumbs("/ouvidoria/consultar"));
});
