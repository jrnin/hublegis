// Public-screen fixture only. No application accounts, database writes or session controls.
import assert from "node:assert/strict";
import path from "node:path";
import { mkdir } from "node:fs/promises";
import express from "express";
import { chromium } from "playwright-core";
import type { PublicDisplaySession, PublicDisplayMode } from "../shared/sessionPublicDisplay";
import { initialExecution } from "../shared/sessionExecution";

const session: PublicDisplaySession = {
  event: { eventNumber: 19, category: "Sessão Ordinária", eventDate: "2030-11-30", eventTime: "19:00", status: "Andamento", location: "Plenário de teste" },
  agendaStatus: "execucao", currentItem: null,
  attendance: { callOpen: true, total: 9, present: 6, minimum: 6, quorumReached: true },
  runtime: { currentItemId: null, timerStartedAt: null, timerElapsedSeconds: 0, activeVotingRound: null },
};
const app = express();
let responses = 0;
app.get("/api/public/session-panel", (req, res) => {
  assert.equal(req.query.eventId, "901", "Polling must retain the selected session.");
  responses++;
  res.json({ session, serverTime: new Date().toISOString() });
});
app.get("/api/auth/user", (_req, res) => res.status(401).json({ message: "Login necessário" }));
app.use("/api", (_req, res) => res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*", (_req, res) => res.sendFile(path.resolve("dist/public/index.html")));
const server = app.listen(0, "127.0.0.1");
await new Promise<void>(resolve => server.once("listening", resolve));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? "/repl/tools/bin/chromium",
  headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.setDefaultTimeout(15000);
const errors: string[] = [];
let navigations = 0;
page.on("pageerror", error => errors.push(error.message));
page.on("framenavigated", frame => { if (frame === page.mainFrame()) navigations++; });
const mode = (value: PublicDisplayMode) => page.locator(`[data-display-mode="${value}"]`).waitFor();
try {
  await page.goto(`${base}/gestao-sessoes/painel-publico?eventId=901`);
  await mode("attendance");
  await page.getByText("Alcançado", { exact: true }).waitFor();
  session.attendance!.callOpen = false;
  session.currentItem = { id: "item", title: "Projeto de Lei nº 032/2030", sectionTitle: "Ordem do Dia", appreciationType: "votacao",
    ementa: "Ementa pública para conferência de leitura", author: "Autoria informada", turn: "Único" };
  session.runtime.currentItemId = "item";
  session.runtime.votingState = { phase: "discussion" };
  await mode("matter");
  await page.getByText("Em discussão", { exact: true }).waitFor();
  await mkdir("generated-artifacts", { recursive: true });
  await page.screenshot({ path: "generated-artifacts/session-public-display-matter.jpg", type: "jpeg", quality: 75 });
  session.activeSpeaker = { name: "Parlamentar de teste", photo: null, context: "discussao", durationSeconds: 300 };
  await mode("speaker");
  await page.getByText("Parlamentar de teste", { exact: true }).waitFor();
  await page.getByText("00:05:00", { exact: true }).waitFor();
  await page.getByText("Cronômetro não iniciado", { exact: true }).waitFor();
  session.runtime.timerElapsedSeconds = 30;
  await page.getByText("00:04:30", { exact: true }).waitFor();
  await page.getByText("Cronômetro pausado", { exact: true }).waitFor();
  session.activeSpeaker = null;
  session.runtime.votingState = {
    phase: "open", disclosureAuthorized: false,
    reception: { eligible: 9, received: 2, notVoted: 7, participants: [{ name: "Parlamentar de teste", received: true, source: "electronic" }] },
    // Deliberately adversarial fixture: the client must not render even unexpected sealed fields.
    tally: { favor: 899, against: 0, total: 899, abstention: 0, notVoted: 0, talliedAt: new Date().toISOString() },
    proclamation: { declaration: "DECISÃO AINDA RESERVADA", basis: "FUNDAMENTO RESERVADO", proclaimedAt: new Date().toISOString() },
    nominalVotes: [{ name: "NOME AINDA RESERVADO", choice: "CONTRA" }],
  };
  await mode("voting");
  assert.equal(await page.getByText("DECISÃO AINDA RESERVADA", { exact: true }).count(), 0);
  assert.equal(await page.getByText("899", { exact: true }).count(), 0);
  assert.equal(await page.getByText("NOME AINDA RESERVADO", { exact: true }).count(), 0);
  session.runtime.votingState.phase = "proclaimed";
  await page.getByText("Resultado proclamado", { exact: true }).waitFor();
  await mode("voting");
  assert.equal(await page.getByText("DECISÃO AINDA RESERVADA", { exact: true }).count(), 0);
  session.runtime.votingState.disclosureAuthorized = true;
  session.runtime.votingState.proclamation!.declaration = "Decisão confirmada pela Presidência";
  session.runtime.votingState.proclamation!.basis = "Fundamento da decisão";
  session.runtime.votingState.nominalVotes = [{ name: "Parlamentar de teste", choice: "CONTRA" }];
  await mode("result");
  await page.getByText("Decisão confirmada pela Presidência", { exact: true }).waitFor();
  await page.getByText("Votos nominais autorizados", { exact: true }).waitFor();
  await page.screenshot({ path: "generated-artifacts/session-public-display-result.jpg", type: "jpeg", quality: 75 });
  session.runtime.execution = { ...initialExecution(), status: "suspended" };
  await mode("suspended");
  assert.equal(await page.getByText("Decisão confirmada pela Presidência", { exact: true }).count(), 0);
  session.runtime.execution.status = "finished";
  await mode("finished");
  assert.equal(await page.getByText("Votos nominais autorizados", { exact: true }).count(), 0);
  await page.setViewportSize({ width: 820, height: 1180 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  assert.equal(navigations, 1, "Screen modes must change without reloads or navigation.");
  assert.ok(responses >= 8);
  assert.deepEqual(errors, []);
  console.log("PASS: automatic attendance → matter → speaker → sealed voting → authorized results → suspension → closure; pinned session, privacy, timers and responsive layouts.");
} finally {
  await browser.close();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
