import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { defaultMenuItems } from "../../shared/siteMenuDefaults";
import { menuDocumentSchema, orderedMenuChildren, publicMenuItems } from "../../shared/siteMenus";
import { MenuConflictError, SiteMenuRepository } from "./repository";

test("original menus retain real destinations, hierarchy and ordering", () => {
  const document = menuDocumentSchema.parse({ revision: 0, items: defaultMenuItems });
  assert.equal(orderedMenuChildren(document.items, null).length, 6);
  assert.equal(document.items.find(item => item.id === "licitacoes")?.href, "/licitacoes");
  assert.equal(document.items.find(item => item.id === "leis")?.external, true);
  assert.equal(document.items.find(item => item.id === "projeto-lei")?.href, "/atividades?tipo=Projeto%20de%20Lei");
});

test("reject unsafe links, unknown icons, orphan nodes, duplicate IDs and invalid nesting", () => {
  const base = defaultMenuItems.find(item => item.id === "inicio")!;
  for (const change of [
    { href: "javascript:alert(1)", external: true },
    { href: "data:text/html,test", external: true },
    { href: "//evil.test", external: false },
    { href: "/\\evil.test", external: false },
    { href: "https://u:pass@example.org", external: true },
    { href: "/example\n", external: true },
    { href: "" }, { icon: "Unknown" }, { parentId: "missing" },
    { parentId: base.id }, { kind: "group" },
  ]) {
    assert.equal(menuDocumentSchema.safeParse({ revision: 0, items: [{ ...base, ...change }] }).success, false, JSON.stringify(change));
  }
  assert.equal(menuDocumentSchema.safeParse({ revision: 0, items: [base, base] }).success, false);
  assert.equal(menuDocumentSchema.safeParse({ revision: 0, items: [base, { ...base, id: "duplicate-label" }] }).success, false);
  assert.equal(menuDocumentSchema.safeParse({ revision: 0, items: [base, { ...base, id: "child", parentId: base.id }] }).success, false);
  assert.equal(menuDocumentSchema.safeParse({ revision: 0, items: [
    { ...base, id: "a", parentId: "b", kind: "submenu" },
    { ...base, id: "b", parentId: "a", kind: "submenu" },
  ] }).success, false);
});

test("disabled menu hides its descendants; disabled categories hide their links", () => {
  const items = defaultMenuItems.map(item => ({ ...item, enabled: !["atividades", "estrutura"].includes(item.id) }));
  const visible = publicMenuItems(items);
  assert.equal(visible.some(item => item.id === "indicacoes"), false);
  assert.equal(visible.some(item => item.id === "radar"), false);
  assert.equal(visible.some(item => item.id === "licitacoes"), true);
});

test("CRUD persists atomically without integer-casting text user IDs, and rejects stale writes", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(await readFile("migrations/0015_site_menus.sql", "utf8"));
    const repository = new SiteMenuRepository(async (text, params) => (await pg.query(text, params)).rows);
    await repository.initialize();
    const original = await repository.read();
    assert.equal(original.items.length, defaultMenuItems.length);
    const draft = structuredClone(original);
    draft.items[0].label = "Página inicial";
    draft.items[0].icon = "Home";
    draft.items[0].order = 10;
    draft.items.push({ ...draft.items[0], id: "new-link", label: "Notícias", href: "/noticias", order: 0 });
    const saved = await repository.save(draft);
    assert.equal(saved.revision, 1);
    assert.equal(saved.items.find(item => item.id === "inicio")?.label, "Página inicial");
    assert.equal(orderedMenuChildren(saved.items, null)[0].id, "new-link");
    const metadata = await pg.query("SELECT updated_by FROM site_menu_configuration WHERE id=1");
    assert.equal(metadata.rows[0].updated_by, null);
    await assert.rejects(() => repository.save(draft), MenuConflictError);
    assert.deepEqual(await repository.read(), saved);
    await assert.rejects(() => repository.save({ ...saved, items: [{ ...saved.items[0], href: "javascript:test", external: true }] }));
    assert.deepEqual(await repository.read(), saved);
    const empty = await repository.save({ ...saved, items: [] });
    assert.equal(empty.revision, 2);
    await repository.initialize();
    assert.deepEqual(await repository.read(), empty);
  } finally { await pg.close(); }
});
