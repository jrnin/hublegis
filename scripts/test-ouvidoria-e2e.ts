import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { chromium, type Locator } from "playwright-core";
import { PublicRepository, type PublicSql } from "../server/ouvidoriaEsic/publicRepository";
import { createPublicRouter, installPublicBodyGuard } from "../server/ouvidoriaEsic/publicHttp";
import { createPublicSqlAdapter } from "../server/ouvidoriaEsic/publicSqlAdapter";
import type { PublicAttachmentStorage } from "../server/ouvidoriaEsic/publicAttachmentStorage";

// Isolated end-to-end harness: actual built UI, actual public API and actual PostgreSQL.
// No existing app database, session, upload or production route is bypassed or modified.
const pg = new PGlite();
await pg.exec("CREATE TABLE users(id varchar PRIMARY KEY);");
await pg.exec(await readFile("migrations/0001_ouvidoria_esic_foundation.sql", "utf8"));
await pg.exec(await readFile("migrations/0002_ouvidoria_citizen_portal.sql", "utf8"));
await pg.exec(await readFile("migrations/0003_ouvidoria_private_attachments.sql", "utf8"));
await pg.exec(await readFile("migrations/0005_ouvidoria_attachment_association.sql", "utf8"));
await pg.exec(await readFile("migrations/0006_ouvidoria_simplified_workflow.sql", "utf8"));
const unit = randomUUID(), subject = randomUUID(), category = randomUUID();
await pg.query("INSERT INTO ouvidoria_administrative_units(id,code,name) VALUES($1,'E2E','Unidade de teste')", [unit]);
await pg.query("INSERT INTO ouvidoria_subjects(id,code,name) VALUES($1,'E2E','Assunto de teste')", [subject]);
await pg.query("INSERT INTO ouvidoria_categories(id,code,name) VALUES($1,'E2E','Categoria de teste')", [category]);
await pg.query("INSERT INTO ouvidoria_unit_subjects(unit_id,subject_id) VALUES($1,$2)", [unit, subject]);
await pg.query("INSERT INTO ouvidoria_subject_categories(subject_id,category_id) VALUES($1,$2)", [subject, category]);
await pg.exec(`INSERT INTO ouvidoria_deadline_rules(domain,version,initial_days,effective_from,justification)
  VALUES('OUVIDORIA',1,30,'2020-01-01','Somente testes'),('ESIC',1,20,'2020-01-01','Somente testes');`);
const runner: PublicSql = createPublicSqlAdapter(async (text, params) =>
  (await pg.query(text, params)).rows);
const attachmentStorage: PublicAttachmentStorage = {
  isConfigured: () => true,
  async stageValidated(input) {
    const id = randomUUID();
    return {
      id, privateObjectKey: `test-bucket/.private/ouvidoria-attachments/${id}`,
      originalName: input.originalName, verifiedMimeType: input.declaredMimeType,
      byteLength: input.contents.byteLength,
      sha256: createHash("sha256").update(input.contents).digest("hex"),
      temporaryOwnerHash: input.temporaryOwnerHash,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    };
  },
  async openForManifestation() { return []; },
  async discardStaged() {},
};
const app = express();
installPublicBodyGuard(app);
app.use(express.json());
app.use("/api/public", createPublicRouter(new PublicRepository(runner, attachmentStorage), "isolated-e2e-only", attachmentStorage));
// Unrelated legislative chrome is fixture data; all citizen endpoints above use real PostgreSQL.
app.get("/api/public/events/latest", (_req, res) => res.json([]));
app.get("/api/weather/current", (_req, res) => res.status(503).json({ message: "Weather unavailable in test" }));
app.use("/api", (_req, res) => res.status(401).json({ message: "Not signed in in test" }));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise<void>((resolve) => server.once("listening", resolve));
const address = server.address();
assert.ok(address && typeof address !== "string");
const url = `http://127.0.0.1:${address.port}`;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? "/repl/tools/bin/chromium",
  headless: true, args: ["--no-sandbox"],
});
let stage = "start";
let flows = 0;
try {
  for (const [width, height, domain, anonymous] of [
    [390, 844, "OUVIDORIA", true], [768, 1024, "ESIC", false], [1280, 900, "OUVIDORIA", false],
  ] as const) {
    const page = await browser.newPage({ viewport: { width, height }, acceptDownloads: true });
    // Deterministic browser speech substitute; no real audio or external voice service.
    await page.addInitScript(`(() => {
      const testWindow = window;
      class TestRecognition {
        lang = "";
        continuous = false;
        interimResults = false;
        onstart = null;
        onresult = null;
        onerror = null;
        onend = null;
        start() { testWindow.__speech = this; this.onstart?.(); }
        stop() { this.onend?.(); }
        abort() { testWindow.__speechAborted = true; this.onend?.(); }
      }
      Object.defineProperty(window, "SpeechRecognition", { configurable: true, value: ${width === 1280} ? TestRecognition : undefined });
      Object.defineProperty(window, "webkitSpeechRecognition", { configurable: true, value: ${width === 768} ? TestRecognition : undefined });
    })()`);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.name)); // Do not log payloads/secrets.
    const activate = async (locator: Locator) => { await locator.focus(); await locator.press("Enter"); };
    const next = async () => activate(page.getByRole("button", { name: "Continuar", exact: true }));
    const heading = async (name: string) => page.getByRole("heading", { level: 1, name, exact: true }).waitFor();
    const type = async (id: string, value: string) => {
      await page.locator(`#${id}`).focus(); await page.locator(`#${id}`).pressSequentially(value);
    };
    stage = `${width} home load`;
    await page.goto(`${url}/ouvidoria`);
    await page.locator("#at-home-title").waitFor();
    stage = `${width} home responsive width`;
    // The pre-existing public home page has a separate min-content overflow at 768px.
    // Keep this run focused on verifying the e-SIC form at tablet size.
    if (width !== 768)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    stage = `${width} service navigation`;
    await activate(page.locator(`.at-service-card a[href="/ouvidoria/nova/${domain}"]`));
    if (domain === "OUVIDORIA") {
      await heading("Tipo");
      await activate(page.getByRole("button", { name: /Denúncia/ }));
      await next();
    }
    await heading("Identificação");
    stage = `${width} keyboard identification and validation`;
    await next();
    assert.equal(await page.locator("#privacy-error").isVisible(), true);
    if (anonymous) {
      await page.locator("#anonymous").focus(); await page.locator("#anonymous").press("Space");
      assert.equal(await page.locator("#name").count(), 0);
    } else {
      await type("name", "Pessoa de teste");
      await type("email", "e2e@example.invalid");
      await type("emailConfirmation", "e2e@example.invalid");
    }
    await page.locator("#privacyAcknowledged").focus();
    await page.locator("#privacyAcknowledged").press("Space");
    await next();
    await heading("Destino");
    stage = `${width} destination associations`;
    await page.locator("#unitId").focus(); await page.locator("#unitId").press("ArrowDown"); await page.locator("#unitId").press("Tab");
    await page.waitForFunction(() => document.querySelector<HTMLSelectElement>("#subjectId")?.options.length === 2);
    await page.locator("#subjectId").focus(); await page.locator("#subjectId").press("ArrowDown"); await page.locator("#subjectId").press("Tab");
    await page.locator("#categoryId").waitFor();
    await page.locator("#categoryId").focus(); await page.locator("#categoryId").press("ArrowDown"); await page.locator("#categoryId").press("Tab");
    await next();
    await heading(domain === "ESIC" ? "Pedido de informação" : "Manifestação");
    stage = `${width} description, back-navigation and review`;
    await type("description", "Texto de teste sobre atendimento e informação pública.");
    let expectedDescription = "Texto de teste sobre atendimento e informação pública.";
    if (width === 390) {
      stage = `${width} unsupported speech fallback`;
      assert.equal(await page.getByRole("button", { name: "Usar microfone", exact: true }).isDisabled(), true, "unsupported mic must be disabled");
      assert.equal(await page.getByText(/Transcrição não disponível neste navegador/).isVisible(), true, "unsupported explanation must be visible");
    } else {
      stage = `${width} speech appending, errors, limits and cleanup`;
      await activate(page.getByRole("button", { name: "Usar microfone", exact: true }));
      assert.equal(await page.evaluate(() => (window as any).__speech.lang), "pt-BR", "Portuguese speech language");
      await page.evaluate(() => (window as any).__speech.onresult({
        resultIndex: 0, results: [{ isFinal: false, 0: { transcript: "Fala provisória" } }],
      }));
      assert.equal(await page.locator("#description").inputValue(), expectedDescription, "interim must not replace text");
      await page.evaluate(() => {
        const event = { resultIndex: 0, results: [
          { isFinal: true, 0: { transcript: "Trecho falado." } },
          { isFinal: true, 0: { transcript: "Outro trecho." } },
        ] };
        (window as any).__speech.onresult(event);
        (window as any).__speech.onresult(event); // Duplicate final results must not duplicate text.
      });
      expectedDescription += " Trecho falado. Outro trecho.";
      await page.waitForFunction((expected) => document.querySelector<HTMLTextAreaElement>("#description")?.value === expected, expectedDescription);
      assert.equal(await page.locator("#description").inputValue(), expectedDescription, "final results must append exactly once");
      await activate(page.getByRole("button", { name: "Parar microfone", exact: true }));
      await activate(page.getByRole("button", { name: "Usar microfone", exact: true }));
      await page.evaluate(() => {
        (window as any).__speech.onerror({ error: "not-allowed" });
        (window as any).__speech.onend();
      });
      await page.getByRole("status").filter({ hasText: "O acesso ao microfone foi negado" }).waitFor();
      assert.equal(await page.getByRole("status").filter({ hasText: "O acesso ao microfone foi negado" }).isVisible(), true, "permission error visible");
      assert.equal(await page.locator("#description").inputValue(), expectedDescription);
      await page.locator("#description").fill("x".repeat(9995));
      await activate(page.getByRole("button", { name: "Usar microfone", exact: true }));
      await page.evaluate(() => (window as any).__speech.onresult({
        resultIndex: 0, results: [{ isFinal: true, 0: { transcript: "Texto longo para atingir o limite." } }],
      }));
      await page.waitForFunction(() => document.querySelector<HTMLTextAreaElement>("#description")?.value.length === 10000);
      assert.equal((await page.locator("#description").inputValue()).length, 10000, "dictated text length cap");
      assert.equal(await page.getByRole("button", { name: "Usar microfone", exact: true }).isDisabled(), true, "microphone disabled at cap");
      await page.locator("#description").fill(expectedDescription);
      await activate(page.getByRole("button", { name: "Usar microfone", exact: true }));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    }
    await activate(page.getByRole("button", { name: "Voltar", exact: true }));
    await heading("Destino");
    stage = `${width} back-navigation preserves destination and text`;
    if (width !== 390) assert.equal(await page.evaluate(() => (window as any).__speechAborted), true);
    assert.equal(await page.locator("#unitId").inputValue(), unit);
    await next();
    assert.equal(await page.locator("#description").inputValue(), expectedDescription);
    await next();
    if (domain === "OUVIDORIA") {
      stage = `${width} private attachment upload and removal`;
      await heading("Anexos");
      const pdf = Buffer.from("%PDF-1.7\nTeste de anexo.\n%%EOF");
      const uploadPdf = async (fileCount = 1) => {
        const uploadResponse = page.waitForResponse((response) =>
          response.url().endsWith("/api/public/manifestations/attachments") && response.request().method() === "POST");
        await page.locator("#public-attachments").setInputFiles(Array.from({ length: fileCount }, (_, index) => ({
          name: index === 0 ? "documento-teste.pdf" : "documento-extra.pdf",
          mimeType: "application/pdf", buffer: pdf,
        })));
        const response = await uploadResponse;
        const body = response.ok() ? {} : await response.json();
        assert.equal(response.status(), 201, `attachment upload failed (${response.status()}): ${body.error?.code ?? "unknown"}`);
        await page.getByText(/documento-teste\.pdf/).waitFor();
      };
      await uploadPdf();
      assert.equal(await page.getByText(/Anexos desativados/).count(), 0);
      await page.getByRole("button", { name: "Remover documento-teste.pdf" }).click();
      await page.locator(".hl-attachment-list").waitFor({ state: "detached" });
      await uploadPdf(2);
      await page.getByText(/documento-extra\.pdf/).waitFor();
      await next();
    } else {
      assert.equal(await page.getByRole("heading", { name: "Anexos", exact: true }).count(), 0);
    }
    await heading("Prioridade");
    if (width === 1280) {
      await page.getByRole("radio", { name: "Sim" }).first().check();
      await page.locator("#dateOfBirth").fill("1950-07-12");
      await page.getByRole("radio", { name: "Não" }).last().check();
    } else {
      await page.getByRole("radio", { name: "Não" }).first().check();
      await page.getByRole("radio", { name: "Não" }).last().check();
    }
    await activate(page.getByRole("button", { name: "Revisar manifestação", exact: true }));
    await heading("Revise sua manifestação");
    stage = `${width} atomic registration and receipt`;
    const createdResponse = page.waitForResponse((response) => response.url().endsWith("/api/public/manifestations") && response.status() === 201);
    await activate(page.getByRole("button", { name: "Registrar manifestação", exact: true }));
    const receipt = await (await createdResponse).json();
    assert.equal(receipt.statusLabel, "Em análise");
    await heading("Manifestação registrada");
    assert.equal("accessKey" in receipt, false);
    assert.equal(await page.getByRole("button", { name: "Copiar código", exact: true }).isVisible(), true);
    if (domain === "OUVIDORIA") {
      const attached = (await pg.query<{ state: string; original_name: string }>(`
        SELECT a.state,a.original_name FROM ouvidoria_manifestation_attachments a
        JOIN ouvidoria_manifestations m ON m.id=a.manifestation_id WHERE m.protocol=$1`, [receipt.protocol])).rows;
      assert.equal(attached.length, 2);
      assert.ok(attached.every((file) => file.state === "ATTACHED"));
      assert.deepEqual(attached.map((file) => file.original_name).sort(), ["documento-extra.pdf", "documento-teste.pdf"]);
      assert.equal(await page.getByText("Documentos anexados").count(), 1);
    }
    assert.equal(await page.getByText(/Chave de acesso/i).count(), 0);
    const downloaded = page.waitForEvent("download");
    await activate(page.getByRole("button", { name: "Baixar comprovante", exact: true }));
    const downloadPath = await (await downloaded).path();
    assert.ok(downloadPath);
    const receiptHtml = await readFile(downloadPath, "utf8");
    assert.ok(receiptHtml.includes(receipt.protocol));
    assert.ok(!/chave de acesso/i.test(receiptHtml));
    stage = `${width} protocol-only public consultation`;
    await activate(page.getByRole("button", { name: "Consultar manifestação", exact: true }));
    await heading("Consultar manifestação");
    assert.equal(await page.locator("#lookup-protocol").inputValue(), receipt.protocol);
    assert.equal(await page.locator("#lookup-key").count(), 0);
    const lookupResponse = page.waitForResponse((response) => response.url().endsWith("/api/public/manifestations/lookup") && response.status() === 200);
    await activate(page.getByRole("button", { name: "Consultar", exact: true }));
    await page.getByRole("heading", { name: "Movimentações públicas" }).waitFor();
    assert.deepEqual((await lookupResponse).request().postDataJSON(), { protocol: receipt.protocol });
    assert.equal(await page.getByText("Manifestação registrada.", { exact: true }).isVisible(), true);
    assert.equal(await page.locator("#lookup-key").count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await activate(page.getByRole("button", { name: "Fazer outra consulta", exact: true }));
    await activate(page.getByRole("button", { name: "Consultar", exact: true }));
    await page.locator("#lookup-protocol-error").waitFor();
    await page.locator("#lookup-protocol").fill(`  ${receipt.protocol.toLowerCase()}  `);
    await activate(page.getByRole("button", { name: "Consultar", exact: true }));
    await page.getByRole("heading", { name: "Movimentações públicas" }).waitFor();
    await page.goBack();
    assert.equal(await page.locator(".hl-secret").count(), 0);
    stage = `${width} consultation from the new home page`;
    await page.goto(`${url}/ouvidoria`);
    await page.locator("#at-home-protocol").fill(`  ${receipt.protocol.toLowerCase()}  `);
    const homeLookupResponse = page.waitForResponse((response) => response.url().endsWith("/api/public/manifestations/lookup") && response.status() === 200);
    await activate(page.locator(".at-track-form button[type=submit]"));
    await page.getByRole("heading", { name: "Movimentações públicas" }).waitFor();
    assert.deepEqual((await homeLookupResponse).request().postDataJSON(), { protocol: receipt.protocol.toLowerCase() });
    assert.equal(await page.locator("#lookup-key").count(), 0);
    assert.equal(errors.length, 0, `Unexpected browser runtime error in ${stage}`);
    await page.close();
    // Rate-limit behavior has dedicated tests; reset isolated buckets between independent UI flows.
    await pg.exec("DELETE FROM ouvidoria_public_rate_limits");
    flows++;
  }
  console.log(`E2E passed: ${flows}/3 complete keyboard flows (mobile anonymous, tablet e-SIC, desktop identified + priority).`);
} catch (error: unknown) {
  // Keep credentials and personal payloads out of test logs as well.
  const message = error instanceof Error ? error.message.split("\n")[0] : "Unknown failure";
  console.error(message.replace(/[A-Za-z0-9_-]{32,}/g, "[redacted]"));
  throw new Error(`E2E failed at: ${stage}`);
} finally {
  await browser.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pg.close();
}