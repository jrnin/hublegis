import assert from "node:assert/strict";
import path from "node:path";
import express from "express";
import { chromium } from "playwright-core";
import { accessModules } from "../shared/moduleAccess";

const app = express();
app.use(express.json());
const event = {
  id: 6, eventNumber: 18, eventDate: "2026-11-30", eventTime: "19:00",
  category: "Sessão Ordinária", status: "Aberto", legislatureId: 1, isActionable: true,
};
const session = { ...event };
const roster = [
  { userId: "councilor-1", name: "Vereador atual", party: "PS", currentStatus: null, registeredAt: null, source: null, lastActorName: null, isOperator: false },
  { userId: "councilor-2", name: "Outro vereador", party: "PV", currentStatus: null, registeredAt: null, source: null, lastActorName: null, isOperator: false },
];
let selfConfirmationCalls = 0;
app.get("/api/auth/user", (_req, res) => res.json({
  id: "councilor-1", name: "Vereador atual", role: "councilor", legislatureId: 1, isActive: true,
}));
app.get("/api/module-access/mine", (_req, res) => res.json({
  role: "councilor", modules: accessModules.map(module => module.id),
}));
app.get("/api/session-attendance/sessions", (_req, res) => res.json([session]));
app.get("/api/session-attendance/events/6", (_req, res) => res.json({
  event, currentCall: { id: "call-1", callType: "initial", status: "open", openedAt: "2026-11-27T17:00:00.000Z", closedAt: null, openedByName: "Mesa" },
  calls: [], roster, history: [
    { id: "movement-1", userId: "councilor-2", name: "Outro vereador", movementType: "present", source: "self", occurredAt: "2026-11-27T17:01:00.000Z", actorName: "Outro vereador", reason: null, correctsMovementId: null },
  ],
  justifications: [], authorizedOperators: [], canManageOperators: true, canCloseCall: false,
  quorumConfiguration: null,
  totals: { inExercise: 2, present: roster.filter(person => person.currentStatus === "present").length, absent: 2, justified: 0, quorum: null, quorumReached: null, quorumRule: null, percentage: 0 },
}));
app.get("/api/session-attendance/report/options", (_req, res) => res.json({
  people: roster.map(person => ({ userId: person.userId, name: person.name, party: person.party })),
  legislatures: [{ id: 1, number: 1 }],
}));
app.get("/api/session-attendance/report", (_req, res) => res.json([]));
app.post("/api/session-attendance/events/6/confirm", (_req, res) => {
  selfConfirmationCalls += 1;
  const own = roster.find(person => person.userId === "councilor-1")!;
  own.currentStatus = "present";
  own.registeredAt = new Date().toISOString();
  own.source = "self";
  res.status(201).json({ userId: own.userId, movementType: "present", source: "self" });
});
app.post("/api/session-attendance/events/6/movements", (_req, res) => res.status(403).json({ message: "Vereadores só podem confirmar a própria presença." }));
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
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors: string[] = [];
page.on("pageerror", error => errors.push(error.message));
page.setDefaultTimeout(15000);
try {
  await page.goto(`${base}/gestao-sessoes/presenca`);
  await page.getByRole("heading", { name: "Gestão de Presença" }).waitFor();
  const ownRow = page.locator("tr").filter({ hasText: "Vereador atual" });
  const otherRow = page.locator("tr").filter({ hasText: "Outro vereador" });
  await ownRow.getByRole("button", { name: "Confirmar minha presença" }).waitFor();
  assert.equal(await otherRow.getByRole("button").count(), 0, "other councilors must not have an attendance action");
  assert.equal(await page.getByRole("button", { name: "Registrar ocorrência", exact: true }).count(), 0);
  assert.equal(await page.getByRole("button", { name: "Retificar", exact: true }).count(), 0);
  assert.equal(await page.getByRole("button", { name: "Encerrar chamada", exact: true }).isDisabled(), true);
  await ownRow.getByRole("button", { name: "Confirmar minha presença" }).click();
  await page.getByText("Presente").first().waitFor();
  await page.waitForFunction(() => document.querySelectorAll('button').length > 0);
  assert.equal(selfConfirmationCalls, 1, "the councilor uses the dedicated self-confirmation endpoint");
  assert.equal(await otherRow.getByRole("button").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS: councilor sees and uses only their own presence action; other registration and correction controls are hidden.");
} finally {
  await browser.close();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
