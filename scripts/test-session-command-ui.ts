// Isolated UI fixture: no application authentication bypass or real database writes.
import assert from "node:assert/strict";
import path from "node:path";
import express from "express";
import { chromium } from "playwright-core";
import { executionCommandSchema, initialExecution, type ExecutionState } from "../shared/sessionExecution";
import { transitionExecution } from "../server/sessionCouncilorPanel/executionDomain";

const app = express();
app.use(express.json());
let state: ExecutionState = initialExecution();
let revision = 0;
let writes = 0;
const seen = new Set<string>();
const history: any[] = [];
const event = { id: 901, eventNumber: 901, category: "Sessão Ordinária", eventDate: "2030-11-30",
  eventTime: "19:00", status: "Andamento", location: "Plenário de teste", legislatureId: 1, isActionable: true };
const quorum = { minimum: 1, rule: "Regra de teste", basis: "Fundamento de teste" };
const item = { id: "item-1", title: "Documento de teste", ementa: "Leitura de expediente", appreciationType: "leitura", kind: "avulso" };
function runtime() { return { revision, execution: state, currentItemId: null, attendanceCallOpen: false,
  speechRequestsOpen: false, activeSpeakerRequestId: null, activeVotingRound: null, timerStartedAt: null, timerElapsedSeconds: 0 }; }
function snapshot() {
  return { revision, execution: state, serverTime: new Date().toISOString(), quorum, history, blockers: [],
    control: { event, agenda: { id: 1, status: state.status === "prepared" ? "publicada" : "execucao", revision: 1,
      sections: [{ id: "section", title: "Expediente", items: [item] }] },
    runtime: runtime(), speakers: [], attendanceSummary: { totalCouncilors: 1, confirmedPresent: 1 } } };
}
app.get("/api/auth/user", (_req, res) => res.json({ id: "ui-fixture", name: "Administrador de teste", role: "admin", isActive: true }));
app.get("/api/module-access/mine", (_req, res) => res.json({ role: "admin", modules: ["sessions"] }));
app.get("/api/councilor-panel/control/command-center/sessions", (_req, res) => res.json([
  { ...event, agendaStatus: state.status === "prepared" ? "publicada" : "execucao", itemCount: 1, ready: true },
]));
app.get("/api/councilor-panel/control/events/:id/execution", (_req, res) => res.json(snapshot()));
app.post("/api/councilor-panel/control/events/:id/execution", (req, res) => {
  const command = executionCommandSchema.parse(req.body);
  if (seen.has(command.commandId)) return res.json(snapshot());
  assert.equal(command.expectedRevision, revision);
  state = transitionExecution(state, command, [], new Date());
  seen.add(command.commandId);
  writes++;
  revision++;
  history.push({ id: revision, action: `execution_${command.action}`, actor: "Administrador de teste",
    createdAt: new Date().toISOString(), details: { reason: "reason" in command ? command.reason : null } });
  res.json(snapshot());
});
app.get("/api/session-attendance/sessions", (_req, res) => res.json([event]));
app.get("/api/session-attendance/events/:id", (_req, res) => res.json({
  event, runtime: runtime(), roster: [], calls: [], currentCall: null, history: [], justifications: [],
  authorizedOperators: [], canManageOperators: true, canCloseCall: true, quorumConfiguration: quorum,
  totals: { eligible: 1, present: 1, absent: 0, justified: 0, quorum: 1, quorumReached: true, percentage: 100 },
}));
app.get("/api/session-attendance/report/options", (_req, res) => res.json({ parties: [], legislatures: [], councilors: [], sessions: [] }));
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
page.on("pageerror", error => errors.push(error.message));
try {
  await page.goto(`${base}/gestao-sessoes/central-comando?eventId=901`);
  await page.getByRole("button", { name: /^Iniciar: / }).click();
  await page.getByRole("button", { name: /^Avançar para: Registro/ }).waitFor();
  assert.equal(writes, 1);
  await page.getByRole("button", { name: "Suspender", exact: true }).click();
  await page.locator("#command-reason").fill("Intervalo autorizado no teste isolado");
  await page.getByRole("button", { name: "Confirmar registro", exact: true }).click();
  await page.getByRole("button", { name: /^Retomar: / }).waitFor();
  assert.equal(state.status, "suspended");
  assert.equal(writes, 2);
  await page.reload();
  await page.getByRole("button", { name: /^Retomar: / }).waitFor();
  await page.getByRole("button", { name: /^Retomar: / }).click();
  await page.locator("#command-reason").fill("Retomada autorizada no teste isolado");
  await page.getByRole("button", { name: "Confirmar registro", exact: true }).click();
  await page.getByRole("button", { name: /^Avançar para: Registro/ }).waitFor();
  await page.context().setOffline(true);
  await page.getByText(/Sem conexão. Nenhum comando/).waitFor();
  assert.equal(await page.getByRole("button", { name: /^Avançar para: Registro/ }).isDisabled(), true);
  await page.context().setOffline(false);
  await page.getByRole("button", { name: /^Avançar para: Registro/ }).click();
  await page.getByRole("button", { name: /^Avançar para: Apresentação/ }).waitFor();
  assert.equal(state.step, 1);
  assert.equal(writes, 4);
  await page.setViewportSize({ width: 820, height: 1180 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "Tablet must not overflow horizontally.");
  await page.getByRole("button", { name: "Controles da sessão", exact: true }).click();
  await page.getByRole("tab", { name: "Pauta", exact: true }).waitFor({ state: "visible" });
  assert.deepEqual(errors, []);
  console.log("PASS: start, suspension, resume, reload recovery, offline blocking, progression and responsive tablet controls.");
} finally {
  await browser.close();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
