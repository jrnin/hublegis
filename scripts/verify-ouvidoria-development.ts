import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PublicConfig, PublicLookup, PublicReceipt, PublicSubject, PublicUnit } from "../shared/ouvidoriaPublic";

// Operational check against the running development application, not a fixture database.
// Each run intentionally leaves three clearly labelled test manifestations and their audit trail.
// Never write receipts, access keys, identities or response bodies to disk or console.
const domain = process.env.REPLIT_DEV_DOMAIN;
if (!domain || !domain.endsWith(".replit.dev") ||
    !process.argv.includes("--confirm-development-test-records")) {
  throw new Error("Use the Replit development domain and --confirm-development-test-records. Three test records will be created.");
}
const base = new URL(`https://${domain}`);
let stage = "public configuration";

async function request<T>(pathname: string, expectedStatus: number, body?: unknown): Promise<T> {
  const response = await fetch(new URL(pathname, base), {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30_000),
  });
  assert.equal(response.status, expectedStatus, `${stage}: unexpected HTTP status`);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  return response.json() as Promise<T>;
}

try {
  const config = await request<PublicConfig>("/api/public/ouvidoria/config", 200);
  assert.equal(config.types.length, 7);
  assert.ok(config.types.every((type) => type.registrationAvailable));
  const sectorNames = ["Contabilidade", "Licitação", "Administração", "Financeiro"];
  const destinations: { unit: PublicUnit; subject: PublicSubject }[] = [];
  for (const name of sectorNames) {
    stage = `destination: ${name}`;
    const unit = config.units.find((candidate) => candidate.name === name);
    assert.ok(unit, "Configured sector missing");
    const subjects = await request<PublicSubject[]>(`/api/public/ouvidoria/units/${unit.id}/subjects`, 200);
    const subject = subjects.find((candidate) => candidate.name === "Outros");
    assert.ok(subject, "Configured subject missing");
    destinations.push({ unit, subject });
  }

  for (const [index, code, anonymous, days] of [
    [0, "RECLAMACAO", false, 30],
    [1, "DENUNCIA", true, 30],
    [2, "ACESSO_INFORMACAO", false, 20],
  ] as const) {
    const type = config.types.find((candidate) => candidate.code === code);
    assert.ok(type);
    const { unit, subject } = destinations[index];
    const marker = randomUUID();
    stage = `${code}: registration`;
    const receipt: PublicReceipt = await request<PublicReceipt>("/api/public/manifestations", 201, {
      domain: type.domain, typeId: type.id, unitId: unit.id, subjectId: subject.id,
      categoryId: null, identificationMode: anonymous ? "ANONYMOUS" : "IDENTIFIED",
      ...(!anonymous ? { identity: {
        name: "Teste técnico de recebimento",
        email: "teste-recebimento@example.invalid", emailConfirmation: "teste-recebimento@example.invalid",
      } } : {}),
      privacyAcknowledged: true, priorityRequested: false, attachments: [],
      description: `TESTE TÉCNICO EM DESENVOLVIMENTO — NÃO É DEMANDA DE CIDADÃO. Validação do recebimento ${code}. Referência ${marker}.`,
    });
    assert.match(receipt.protocol, /^[A-Z0-9]{2,8}-\d{4}-[A-Z2-9]{6,12}$/);
    assert.ok(!("accessKey" in receipt));
    assert.equal(new Date(receipt.legalDueAt).getTime() - new Date(receipt.openedAt).getTime(),
      days * 86_400_000, "Incorrect initial deadline");
    assert.equal(receipt.currentDueAt, receipt.legalDueAt);

    stage = `${code}: consultation`;
    const lookup = await request<PublicLookup>("/api/public/manifestations/lookup", 200, {
      protocol: receipt.protocol,
    });
    assert.equal(lookup.protocol, receipt.protocol);
    assert.equal(lookup.domain, type.domain);
    assert.equal(lookup.unitName, unit.name);
    assert.equal(new Date(lookup.currentDueAt).getTime(), new Date(receipt.currentDueAt).getTime());
    assert.equal(lookup.statusLabel, receipt.statusLabel);
    assert.ok(lookup.timeline.some((event) => event.description === "Manifestação registrada."));
    assert.ok(lookup.deadline.text);
    for (const privateField of ["accessKey", "identity", "description", "keyHash", "deadlineRuleSnapshot"]) {
      assert.ok(!(privateField in lookup), "Private field exposed in consultation");
    }

    stage = `${code}: reject malformed protocol`;
    await request("/api/public/manifestations/lookup", 404, {
      protocol: "invalid",
    });
    console.log(`${code}: HTTP 201; deadline ${days} days; protocol-only consultation HTTP 200 with public timeline; malformed protocol HTTP 404.`);
  }
  console.log("Development verification passed: seven available types, four sector/subject destinations, three public intake flows. Three labelled test records retained.");
} catch {
  // Do not print a fetch/driver/validation error that could include sensitive request data.
  console.error(`Development verification failed at ${stage}. Earlier successful submissions are retained; do not retry blindly.`);
  process.exitCode = 1;
}