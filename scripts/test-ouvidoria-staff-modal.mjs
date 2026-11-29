import assert from "node:assert/strict";
import path from "node:path";
import express from "express";
import { chromium } from "playwright-core";

// Built application with isolated fixture APIs. No real session, database,
// citizen data or application authentication is modified.
const API = "/api/ouvidoria-esic/staff/manifestations";
const first = {
  id: "00000000-0000-4000-8000-000000000001",
  protocol: "OUV-TESTE-1", domain: "OUVIDORIA",
  title: "Solicitação de teste", state: "EM_ANALISE", stateLabel: "Em análise",
  isTerminal: false, unitId: "unit-test", unitName: "Contabilidade",
  isAnonymous: false, receivedAt: "2026-10-03T12:00:00Z",
  currentDueAt: "2026-11-02T12:00:00Z",
};
const second = {
  ...first, id: "00000000-0000-4000-8000-000000000002",
  protocol: "OUV-TESTE-2", title: "Manifestação anônima de teste", isAnonymous: true,
};
let failSecond = true;
let submittedTransition;
let releaseTransition;
let notifyTransitionStarted;
const transitionStarted = new Promise((resolve) => { notifyTransitionStarted = resolve; });
function details(row) {
  return {
    ...row, description: "Descrição completa para validar a abertura dos detalhes.\n".repeat(12),
    typeLabel: "Solicitação", subjectName: "Informações", categoryName: null,
    identity: row.isAnonymous ? null : { name: "Pessoa de teste", email: "teste@example.invalid", phone: null },
    attachments: row.isAnonymous ? [] : [{ id: "attachment-test", originalName: "documento-teste.pdf", verifiedMimeType: "application/pdf", byteLength: 1024 }],
    availableTransitions: row.isAnonymous ? [] : [
      { toState: "CONCLUIDO", action: "Concluído" },
      { toState: "CANCELADO", action: "Cancelado" },
      { toState: "EM_ANALISE", action: "Em análise" },
    ].filter((option) => option.toState !== row.state),
    extension: { allowed: !row.isAnonymous && row.state === "EM_ANALISE", remainingDays: 10 },
    history: [{ fromState: null, toState: row.state, internalNote: null, publicNote: "Manifestação recebida.", actorId: null, createdAt: row.receivedAt }],
  };
}
const app = express();
app.use(express.json());
app.get("/api/auth/user", (_req, res) => res.json({ id: "fixture-user", name: "Equipe de teste", role: "admin", email: "staff@example.invalid", isActive: true }));
app.get("/api/admin/ouvidoria-esic/access", (_req, res) => res.json({ canManage: true, canViewCases: true, canViewAudit: true }));
app.get(API, (_req, res) => res.json([first, second]));
app.get(`${API}/:id`, async (req, res) => {
  await new Promise((resolve) => setTimeout(resolve, 150));
  if (req.params.id === second.id && failSecond) return res.status(500).json({ message: "Falha de teste no carregamento." });
  const row = [first, second].find((item) => item.id === req.params.id);
  if (!row) return res.status(404).json({ message: "Manifestação não encontrada." });
  res.json(details(row));
});
app.post(`${API}/:id/transitions`, async (req, res) => {
  submittedTransition = req.body;
  await new Promise((resolve) => {
    releaseTransition = resolve;
    notifyTransitionStarted();
  });
  first.state = req.body.toState;
  first.stateLabel = ({ EM_ANALISE: "Em análise", CONCLUIDO: "Concluído", CANCELADO: "Cancelado" })[first.state];
  first.isTerminal = first.state !== "EM_ANALISE";
  res.json(details(first));
});
app.use("/api", (_req, res) => res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? "/repl/tools/bin/chromium", headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const dialog = () => page.getByRole("dialog", { name: "Detalhes e tramitação" });
const row = (protocol) => page.getByRole("button", { name: new RegExp(protocol) });
const overlay = () => page.locator('.fixed.inset-0[data-state="open"]');
let stage = "opening staff page";
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/ouvidoria-esic`, { waitUntil: "networkidle" });
  await row(first.protocol).waitFor({ state: "visible" });
  assert.equal(await dialog().count(), 0);
  stage = "details, overlay and focus";
  await row(first.protocol).click();
  await dialog().waitFor({ state: "visible" });
  await dialog().getByText("Pessoa de teste", { exact: true }).waitFor();
   assert.equal(await dialog().getByRole("button", { name: "Visualizar documento: documento-teste.pdf", exact: true }).count(), 1);
   const attachmentsHeading = dialog().getByRole("heading", { name: "Documentos anexados", exact: true });
   const responseHeading = dialog().getByRole("heading", { name: "Responder ao cidadão", exact: true });
   const historyHeading = dialog().getByRole("heading", { name: "Histórico", exact: true });
   const forwardButton = dialog().getByRole("button", { name: "Encaminhar para outra unidade", exact: true });
   assert.equal(await responseHeading.count(), 1);
   assert.equal(await dialog().evaluate((element) => {
     const headings = [...element.querySelectorAll("h3")];
     const attachments = headings.find((heading) => heading.textContent === "Documentos anexados").closest("section");
     const response = headings.find((heading) => heading.textContent === "Responder ao cidadão").closest("form");
     const history = headings.find((heading) => heading.textContent === "Histórico").closest("section");
     const forwarding = [...element.querySelectorAll("button")].find((button) => button.textContent === "Encaminhar para outra unidade").closest("section");
     return attachments.nextElementSibling === response && forwarding.nextElementSibling === history &&
       attachments.parentElement !== history.parentElement;
   }), true, "Response follows attachments on the left; history follows forwarding on the right.");
   const [attachmentsRect, responseRect, forwardingRect, historyRect] = await Promise.all(
     [attachmentsHeading, responseHeading, forwardButton, historyHeading].map((locator) => locator.boundingBox()),
   );
   assert.ok(responseRect.y > attachmentsRect.y && historyRect.y > forwardingRect.y && historyRect.x > responseRect.x);
   for (const title of ["Prorrogar prazo", "Alterar situação", "Encaminhar para outra unidade"]) {
     assert.equal(await dialog().getByRole("button", { name: title, exact: true }).getAttribute("aria-expanded"), "false");
   }
   assert.equal(await dialog().getByLabel("Dias adicionais").isVisible(), false);
   assert.equal(await dialog().getByLabel("Nota interna").isVisible(), false);
   assert.equal(await dialog().getByLabel("Unidade de destino").isVisible(), false);
  assert.equal(await dialog().getByRole("heading", { name: "Histórico", exact: true }).count(), 1);
  const backdrop = await overlay().evaluate((element) => ({ color: getComputedStyle(element).backgroundColor, blur: getComputedStyle(element).backdropFilter }));
  assert.match(backdrop.color, /0\.35\)/);
  assert.notEqual(backdrop.blur, "none");
  await page.screenshot({ path: "/tmp/ouvidoria-staff-modal-desktop.png", animations: "disabled" });
  await page.keyboard.press("Tab");
  assert.ok(await dialog().evaluate((element) => element.contains(document.activeElement)), "Focus stays inside the modal.");
  await page.keyboard.press("Escape");
  await dialog().waitFor({ state: "hidden" });
  await page.waitForFunction((protocol) => document.activeElement?.textContent?.includes(protocol), first.protocol);
  stage = "mutation close protection";
  await row(first.protocol).click();
   const extensionTrigger = dialog().getByRole("button", { name: "Prorrogar prazo", exact: true });
   const transitionTrigger = dialog().getByRole("button", { name: "Alterar situação", exact: true });
   await extensionTrigger.click();
   await dialog().getByLabel("Dias adicionais").fill("2");
   await extensionTrigger.click();
   assert.equal(await dialog().getByLabel("Dias adicionais").isVisible(), false);
   await extensionTrigger.click();
   assert.equal(await dialog().getByLabel("Dias adicionais").inputValue(), "2", "Collapsing preserves drafts.");
   await transitionTrigger.focus();
   await page.keyboard.press("Enter");
   assert.equal(await extensionTrigger.getAttribute("aria-expanded"), "true", "Cards expand independently.");
   assert.equal(await transitionTrigger.getAttribute("aria-expanded"), "true");
   const situationSelect = dialog().getByRole("combobox", { name: /^Situação/ });
   await situationSelect.waitFor({ state: "visible" });
   assert.deepEqual(await situationSelect.locator("option").allTextContents(), ["Em análise", "Concluído", "Cancelado"]);
   await situationSelect.selectOption("CONCLUIDO");
  await dialog().getByLabel("Nota interna").fill("Nota de teste");
  await dialog().getByRole("button", { name: "Salvar atualização", exact: true }).click();
  await transitionStarted;
  await page.waitForFunction((button) => button.disabled,
    await dialog().getByRole("button", { name: "Fechar detalhes" }).elementHandle());
  assert.equal(await dialog().getByRole("button", { name: "Fechar detalhes" }).isDisabled(), true);
   assert.equal(await transitionTrigger.isDisabled(), true);
   assert.equal(await extensionTrigger.isDisabled(), true);
  await page.keyboard.press("Escape");
  assert.equal(await dialog().isVisible(), true);
  await overlay().click({ position: { x: 2, y: 2 } });
  assert.equal(await dialog().isVisible(), true);
  releaseTransition();
  await dialog().getByText("Situação atualizada.", { exact: true }).waitFor();
  assert.deepEqual(submittedTransition, { toState: "CONCLUIDO", internalNote: "Nota de teste", publicNote: "" });
   assert.equal(await situationSelect.inputValue(), "CONCLUIDO");
  await dialog().getByRole("button", { name: "Fechar detalhes" }).click();
  await dialog().waitFor({ state: "hidden" });
  stage = "error retry and anonymous record";
  await row(second.protocol).click();
  await dialog().getByRole("alert").waitFor();
  failSecond = false;
  await dialog().getByRole("button", { name: "Tentar novamente" }).click();
  await dialog().getByRole("heading", { name: second.title, exact: true }).waitFor();
  assert.equal(await dialog().getByText("Anônima", { exact: true }).count(), 1);
  assert.equal(await dialog().getByText("Pessoa de teste", { exact: true }).count(), 0);
  assert.equal(await dialog().getByRole("button", { name: "Prorrogar e registrar" }).count(), 0);
  await overlay().click({ position: { x: 2, y: 2 } });
  await dialog().waitFor({ state: "hidden" });
  stage = "mobile layout and draft reset";
  await page.setViewportSize({ width: 390, height: 844 });
  await row(first.protocol).click();
   assert.equal(await dialog().getByRole("button", { name: "Alterar situação", exact: true }).getAttribute("aria-expanded"), "false");
   await dialog().getByRole("button", { name: "Alterar situação", exact: true }).click();
  await dialog().getByLabel("Nota interna").waitFor();
  assert.equal(await dialog().getByLabel("Nota interna").inputValue(), "");
  const rect = await dialog().boundingBox();
  assert.ok(rect && rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= 391 && rect.y + rect.height <= 845, "Modal fits the mobile viewport.");
  assert.equal(await dialog().evaluate((element) => element.scrollWidth <= element.clientWidth), true);
  await dialog().getByRole("button", { name: "Fechar detalhes" }).waitFor({ state: "visible" });
  await page.screenshot({ path: "/tmp/ouvidoria-staff-modal-mobile.png", animations: "disabled" });
  await dialog().locator(".overflow-y-auto").evaluate((element) => { element.scrollTop = element.scrollHeight; });
  const closeRect = await dialog().getByRole("button", { name: "Fechar detalhes" }).boundingBox();
  assert.ok(closeRect && closeRect.y >= 0 && closeRect.y + closeRect.height < 844, "Header and close remain visible when modal content scrolls.");
  await dialog().getByRole("button", { name: "Fechar detalhes" }).click();
  await dialog().waitFor({ state: "hidden" });
  assert.deepEqual(errors, []);
  console.log("Staff modal checks passed: details, attachments, history, soft overlay, focus, Escape/backdrop/close, pending mutation protection, retry, anonymity, draft reset and mobile layout.");
} catch (error) {
  console.error(`Staff modal check failed at ${stage}`);
  await page.screenshot({ path: "/tmp/ouvidoria-staff-modal-failure.png" });
  throw error;
} finally {
  releaseTransition?.();
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}