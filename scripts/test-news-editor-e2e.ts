import assert from "node:assert/strict";
import { chromium } from "playwright-core";

// Browser fixtures exercise authoring without signing into or changing real accounts.
// Persistence and real uploads are separately verified by test-news-editor-live.ts.
const browser = await chromium.launch({ headless: true, executablePath: "/repl/tools/bin/chromium", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors: string[] = [];
page.on("pageerror", error => errors.push(error.message));
page.on("console", message => { if (message.type() === "error") console.error("Browser:", message.text()); });
const people = [
  { id: "fixture-one", slug: "ana-silva", name: "Ana Silva", partido: "ABC", profileImageUrl: null },
  { id: "fixture-two", slug: "paulo-souza", name: "Paulo Souza", partido: "DEF", profileImageUrl: null },
];
const event = { id: 71, eventNumber: 7, eventDate: "2026-10-22T19:00:00Z", eventTime: "19:00", category: "Sessão ordinária", description: "Discussão do orçamento", location: "Plenário" };
let saved: any = null;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=", "base64");
await page.route("**/public-objects/fixture/**", route => route.fulfill({ contentType: "image/png", body: png }));
await page.route("**/api/**", route => {
  const request = route.request();
  const path = new URL(request.url()).pathname;
  let body: any = [];
  if (path === "/api/auth/user") body = { id: "fixture-admin", name: "Editora", email: "editor@example.org", role: "admin", isActive: true };
  else if (path === "/api/news/categories") body = [{ id: 1, name: "Institucional", slug: "institucional", color: "#315f4a" }];
  else if (path === "/api/news-link-options") body = { councilors: people, events: [event] };
  else if (path === "/api/news/media") {
    const gallery = request.postDataBuffer()?.toString().includes("\r\n\r\ngallery\r\n");
    body = { files: gallery
      ? [1, 2].map(index => ({ url: `/public-objects/fixture/photo-${index}`, name: `Imagem ${index}`, mimeType: "image/png", size: png.length }))
      : [{ url: "/public-objects/fixture/document", name: "Documento.pdf", mimeType: "application/pdf", size: 20 }] };
  } else if (path === "/api/news" && request.method() === "POST") {
    saved = { ...request.postDataJSON(), id: 900, createdAt: "2026-10-22T12:00:00Z", publishedAt: "2026-10-22T12:00:00Z", category: { id: 1, name: "Institucional" }, author: { id: "fixture-admin", name: "Editora" } };
    body = saved;
  } else if (path === "/api/news/900" && request.method() === "PUT") {
    saved = { ...saved, ...request.postDataJSON() };
    body = saved;
  } else if (path === "/api/news") body = saved ? [saved] : [];
  else if (path === "/api/news/900" || path === "/api/public/news/900") body = saved;
  else if (path === "/api/public/news/900/links") body = { councilors: people.filter(person => saved.councilorIds.includes(person.id)), event: saved.eventId ? event : null };
  else if (path === "/api/public/news") body = { articles: [], pagination: {} };
  else if (path === "/api/public/councilors/ana-silva") body = { ...people[0], email: "", role: "councilor", active: true };
  else if (path.endsWith("/fixture-one/news")) body = saved?.councilorIds.includes("fixture-one") ? [saved] : [];
  else if (path.includes("/metrics")) body = null;
  else if (path.includes("/access")) body = { canManage: true, canView: true, isAdmin: true };
  return route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
});
const base = process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : "http://127.0.0.1:5000";
try {
  await page.goto(`${base}/news/new`, { waitUntil: "domcontentloaded" });
  await page.locator("#title").waitFor();
  assert.equal(await page.getByRole("dialog").count(), 0, "Authoring must not be a modal");
  assert.equal(await page.getByText("SEO", { exact: true }).count(), 0, "Creation must not show SEO card");
  await page.locator("#title").fill("Câmara debate melhorias para a cidade");
  await page.locator("#excerpt").fill("Resumo de uma reportagem com documentos, imagens e pessoas relacionadas.");
  const editor = page.locator("[contenteditable=true]");
  await editor.fill("Texto inicial da notícia.");
  await editor.press("End");
  await page.getByLabel("Selecionar documentos", { exact: true }).setInputFiles({
    name: "documento.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF"),
  });
  await page.getByRole("link", { name: "Documento: Documento.pdf", exact: true }).waitFor();
  await editor.click();
  await editor.press("Control+End");
  await page.getByLabel("Selecionar imagens da galeria", { exact: true }).setInputFiles([
    { name: "primeira.png", mimeType: "image/png", buffer: png },
    { name: "segunda.png", mimeType: "image/png", buffer: png },
  ]);
  await page.waitForFunction(() => document.querySelectorAll("[data-news-gallery] img").length === 2);
  await page.getByRole("button", { name: /Ana Silva.*ABC/ }).click();
  await page.getByRole("button", { name: /Paulo Souza.*DEF/ }).click();
  await page.getByRole("button", { name: /Sessão ordinária nº 7/ }).click();
  const status = page.getByRole("combobox").filter({ hasText: "Rascunho" });
  await status.click();
  await page.getByRole("option", { name: "Publicado", exact: true }).click();
  await page.locator("main[data-route-scroll-container]").evaluate(element => { element.scrollTop = 0; });
  await page.screenshot({ path: "/tmp/news-authoring-desktop.png" });
  await page.getByRole("button", { name: "Criar notícia", exact: true }).click();
  await page.waitForURL("**/news", { waitUntil: "commit" });
  assert.deepEqual(saved.councilorIds, ["fixture-one", "fixture-two"]);
  assert.equal(saved.eventId, 71);
  assert.match(saved.content, /Documento: Documento.pdf/);
  assert.match(saved.content, /data-news-gallery/);
  assert.match(saved.content, /Texto inicial da notícia/);

  await page.goto(`${base}/news/900/edit`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Remover evento relacionado" }).waitFor();
  await page.getByRole("button", { name: "Remover Ana Silva", exact: true }).click();
  await page.getByRole("button", { name: "Remover evento relacionado" }).click();
  await page.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await page.waitForURL("**/news", { waitUntil: "commit" });
  assert.deepEqual(saved.councilorIds, ["fixture-two"]);
  assert.equal(saved.eventId, null);
  saved.councilorIds = people.map(person => person.id);
  saved.eventId = event.id;
  await page.goto(`${base}/noticias/900`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Pessoas e evento relacionados" }).waitFor();
  assert.equal(await page.getByRole("link", { name: /Ana Silva/ }).count(), 1);
  assert.ok(await page.getByRole("link", { name: /Evento relacionado.*Sessão ordinária/ }).count());
  assert.equal(await page.locator("[data-news-gallery] img").count(), 2);
  await page.goto(`${base}/vereadores/ana-silva`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Notícias relacionadas" }).waitFor();
  await page.getByRole("link").filter({ hasText: "Câmara debate melhorias para a cidade" }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/news/new`, { waitUntil: "domcontentloaded" });
  await page.locator("#title").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.screenshot({ path: "/tmp/news-authoring-mobile.png" });
  assert.equal(await page.locator('label[for="excerpt"]').innerText(), "Resumo");
  await page.locator("#title").fill("Notícia sem resumo");
  await page.locator("[contenteditable=true]").fill("Conteúdo completo da notícia sem resumo.");
  await page.getByRole("button", { name: "Criar notícia", exact: true }).click();
  await page.waitForURL("**/news", { waitUntil: "commit" });
  assert.equal(saved.excerpt, "", "Summary must be optional when saving a news article");
  assert.deepEqual(errors, []);
  console.log("PASS: dedicated editor, upload insertion, multi-councilor/event saves and removal, public links, profile news and mobile layout (API fixtures).");
} catch (error) {
  await page.screenshot({ path: "/tmp/news-authoring-failure.png" });
  console.error("UI diagnostics:", JSON.stringify({
    errors, alerts: await page.locator('[role="alert"],[data-radix-collection-item]').allTextContents(),
    savingDisabled: await page.getByRole("button", { name: "Salvar alterações", exact: true }).isDisabled().catch(() => null),
    savedStatus: saved?.status, savedKeys: saved ? Object.keys(saved) : [],
    tail: (await page.locator("form").innerText().catch(() => "")).slice(-1800),
    invalid: await page.locator("input:invalid").evaluateAll(inputs => inputs.map(input => ({ id: input.id, message: (input as HTMLInputElement).validationMessage }))),
  }));
  throw error;
} finally { await browser.close(); }
