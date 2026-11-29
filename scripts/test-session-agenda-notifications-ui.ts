import assert from "node:assert/strict";
import path from "node:path";
import express from "express";
import { chromium } from "playwright-core";
import { accessModules } from "../shared/moduleAccess";

const app = express();
app.use(express.json());
app.get("/api/auth/user", (_req, res) => res.json({
  id: "notice-councilor", name: "Vereador de teste", role: "councilor",
  legislatureId: 5, isActive: true,
}));
app.get("/api/module-access/mine", (_req, res) => res.json({
  role: "councilor", modules: accessModules.map(module => module.id),
}));
app.get("/api/dashboard/stats", (_req, res) => res.json({
  legislatureCount: 1, activeEventCount: 0, pendingActivityCount: 0, documentCount: 0,
}));
app.get("/api/events/upcoming", (_req, res) => res.json([]));
app.get("/api/activities/recent", (_req, res) => res.json([]));
let notices: Array<Record<string, unknown>> = [{
  id: "51", type: "session_agenda_published",
  message: "A pauta da Sessão Ordinária nº 19 foi publicada e está disponível para leitura prévia.",
  timestamp: new Date().toISOString(), read: false,
  link: "/gestao-sessoes/painel-vereador",
  agenda: { eventId: 77, eventTitle: "Sessão Ordinária nº 19", eventDate: "2026-11-30" },
}];
app.get("/api/session-agenda-notifications", (_req, res) => res.json(notices));
app.post("/api/session-agenda-notifications/read-all", (_req, res) => {
  notices = notices.map(notice => ({ ...notice, read: true }));
  res.json({ updated: notices.length });
});
app.post("/api/session-agenda-notifications/:id/read", (req, res) => {
  notices = notices.map(notice => String(notice.id) === req.params.id ? { ...notice, read: true } : notice);
  res.json({ updated: true });
});
app.delete("/api/session-agenda-notifications", (_req, res) => {
  const deleted = notices.length;
  notices = [];
  res.json({ deleted });
});
app.use("/api", (_req, res) => res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise<void>(resolve => server.once("listening", resolve));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? "/repl/tools/bin/chromium",
  headless: true, args: ["--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors: string[] = [];
page.on("pageerror", error => errors.push(error.message));
page.setDefaultTimeout(12000);
try {
  await page.goto(`${base}/dashboard`);
  const bell = page.getByRole("button", { name: "Notificações de pautas, 1 não lidas" });
  await bell.waitFor();
  await bell.click();
  const notice = page.getByText(/A pauta da Sessão Ordinária nº 19 foi publicada/);
  await notice.waitFor();
  assert.equal(await page.getByRole("link", { name: /Abrir painel do vereador/ }).getAttribute("href"), "/gestao-sessoes/painel-vereador");
  await page.getByRole("button", { name: "Marcar lidas", exact: true }).click();
  await page.getByRole("button", { name: "Notificações de pautas" }).waitFor();
  await page.getByRole("button", { name: "Limpar avisos" }).click();
  await page.getByText("Nenhum aviso de pauta").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  assert.deepEqual(errors, []);
  console.log("PASS: persistent notice list, unread badge, direct panel link, mark-read, clear, responsive viewport and no browser errors.");
} finally {
  await browser.close();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
