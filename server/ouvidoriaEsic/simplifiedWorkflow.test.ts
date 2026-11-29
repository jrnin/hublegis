import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { manifestationSituationLabel } from "@shared/manifestationWorkflow";
import { drizzle } from "drizzle-orm/pglite";
import { DrizzleManifestationStore } from "./manifestationStore";
import type { db } from "../db";

const migration = await readFile("migrations/0006_ouvidoria_simplified_workflow.sql", "utf8");

async function legacyDatabase() {
  const pg = new PGlite();
  await pg.exec("CREATE TABLE users(id varchar PRIMARY KEY)");
  await pg.exec(await readFile("migrations/0001_ouvidoria_esic_foundation.sql", "utf8"));
  await pg.exec(await readFile("migrations/0002_ouvidoria_citizen_portal.sql", "utf8"));
  await pg.exec(await readFile("migrations/0003_ouvidoria_private_attachments.sql", "utf8"));
  await pg.exec(`
    INSERT INTO ouvidoria_administrative_units(code,name) VALUES('TEST','Unidade de teste');
    INSERT INTO ouvidoria_subjects(code,name) VALUES('TEST','Assunto de teste');
    INSERT INTO ouvidoria_manifestations(protocol,domain,manifestation_type_id,administrative_unit_id,subject_id,
      status,description,identification_mode,opened_at,legal_due_at,current_due_at,deadline_rule_snapshot)
    SELECT 'MIG-' || row_number() OVER(),s.domain,t.id,u.id,a.id,
      s.code,'Manifestação de teste da migração.','IDENTIFIED','2026-01-01','2026-02-01','2026-02-01','{}'::jsonb
    FROM ouvidoria_workflow_states s JOIN ouvidoria_manifestation_types t ON t.domain=s.domain
      AND t.code IN ('DENUNCIA','ACESSO_INFORMACAO')
    CROSS JOIN ouvidoria_administrative_units u CROSS JOIN ouvidoria_subjects a;
    INSERT INTO ouvidoria_timeline_events(manifestation_id,event_type,public_description,is_public)
      SELECT id,'MANIFESTATION_CREATED','Texto público anterior.',true FROM ouvidoria_manifestations;
    INSERT INTO ouvidoria_audit_events(action,entity_type,entity_id,before_state,after_state,metadata)
      SELECT 'MANIFESTATION_TRANSITIONED','MANIFESTATION',id::text,
        jsonb_build_object('status',status),jsonb_build_object('status',status),
        jsonb_build_object('internalNote','Nota anterior preservada') FROM ouvidoria_manifestations;
  `);
  return pg;
}

test("migration consolidates every legacy situation, preserves history/deadlines and is repeatable", async () => {
  const pg = await legacyDatabase();
  try {
    const before = (await pg.query<{ id: string; status: string; current_due_at: Date }>(
      "SELECT id,status,current_due_at FROM ouvidoria_manifestations ORDER BY id")).rows;
    const oldAudit = (await pg.query("SELECT * FROM ouvidoria_audit_events ORDER BY id")).rows;
    const oldTimeline = (await pg.query("SELECT * FROM ouvidoria_timeline_events ORDER BY id")).rows;
    await pg.exec(migration);
    const after = (await pg.query<{ id: string; status: string; label: string; current_due_at: Date }>(`
      SELECT m.id,m.status,s.label,m.current_due_at FROM ouvidoria_manifestations m
      JOIN ouvidoria_workflow_states s ON s.domain=m.domain AND s.code=m.status ORDER BY m.id`)).rows;
    assert.equal(after.length, 19);
    for (const [index, row] of after.entries()) {
      assert.equal(row.id, before[index].id);
      assert.equal(row.label, manifestationSituationLabel(before[index].status));
      assert.deepEqual(row.current_due_at, before[index].current_due_at);
    }
    assert.deepEqual((await pg.query("SELECT * FROM ouvidoria_audit_events WHERE action='MANIFESTATION_TRANSITIONED' ORDER BY id")).rows, oldAudit);
    assert.deepEqual((await pg.query("SELECT * FROM ouvidoria_timeline_events ORDER BY id")).rows, oldTimeline);
    const states = (await pg.query<{ domain: string; code: string; initial: boolean; terminal: boolean }>(
      "SELECT * FROM ouvidoria_workflow_states")).rows;
    assert.equal(states.length, 6);
    for (const domain of ["OUVIDORIA", "ESIC"]) {
      assert.equal(states.filter((s) => s.domain === domain && s.initial).length, 1);
      assert.equal(states.filter((s) => s.domain === domain && s.terminal).length, 2);
    }
    const transitions = (await pg.query<{ from_state: string; admin_only: boolean }>(
      "SELECT * FROM ouvidoria_workflow_transitions")).rows;
    assert.equal(transitions.length, 12);
    assert.ok(transitions.every((t) => t.admin_only === (t.from_state !== "EM_ANALISE")));
    const auditCount = (await pg.query("SELECT count(*) FROM ouvidoria_audit_events")).rows;
    await pg.exec(migration);
    assert.deepEqual((await pg.query("SELECT count(*) FROM ouvidoria_audit_events")).rows, auditCount);
  } finally { await pg.close(); }
});

test("unknown current situations abort instead of silently recategorizing data", async () => {
  const pg = await legacyDatabase();
  try {
    await pg.exec(`INSERT INTO ouvidoria_workflow_states(domain,code,label) VALUES('OUVIDORIA','CUSTOM','Personalizado');
      UPDATE ouvidoria_manifestations SET status='CUSTOM' WHERE domain='OUVIDORIA' AND status='RECEBIDA';`);
    await assert.rejects(pg.exec(migration), /UNKNOWN_MANIFESTATION_STATUS/);
    assert.equal((await pg.query("SELECT * FROM ouvidoria_workflow_states")).rows.length, 20);
    assert.equal((await pg.query("SELECT * FROM ouvidoria_manifestations WHERE status='CUSTOM'")).rows.length, 1);
  } finally { await pg.close(); }
});

test("both services support completion, cancellation and admin-only changes after closing", async () => {
  const pg = await legacyDatabase();
  try {
    await pg.exec(migration);
    const store = new DrizzleManifestationStore(drizzle(pg) as unknown as typeof db);
    const [unit] = (await pg.query<{ id: string }>("SELECT id FROM ouvidoria_administrative_units")).rows;
    const staff = { userId: "test-user", globalRole: "user", roles: [{ roleName: "UNIT_RESPONSIBLE", unitId: unit.id }], assignedUnitIds: [] };
    const admin = { ...staff, globalRole: "admin" };
    for (const domain of ["OUVIDORIA", "ESIC"]) {
      const [record] = (await pg.query<{ id: string }>(
        "SELECT id FROM ouvidoria_manifestations WHERE domain=$1 AND status='EM_ANALISE' LIMIT 1", [domain])).rows;
      const completed = await store.transitionManifestation(record.id, staff, { toState: "CONCLUIDO" }, new Date());
      assert.equal(completed?.stateLabel, "Concluído");
      assert.equal(completed?.isTerminal, true);
      assert.equal(completed?.extension.allowed, false);
      await assert.rejects(store.transitionManifestation(record.id, staff, { toState: "CANCELADO" }, new Date()),
        (error: any) => error.status === 409);
      const corrected = await store.transitionManifestation(record.id, admin, { toState: "CANCELADO" }, new Date());
      assert.equal(corrected?.stateLabel, "Cancelado");
      assert.equal(corrected?.isTerminal, true);
      const reopened = await store.transitionManifestation(record.id, admin, { toState: "EM_ANALISE" }, new Date());
      assert.equal(reopened?.stateLabel, "Em análise");
      assert.equal(reopened?.isTerminal, false);
      const cancelled = await store.transitionManifestation(record.id, staff, { toState: "CANCELADO" }, new Date());
      assert.equal(cancelled?.stateLabel, "Cancelado");
      assert.equal(cancelled?.isTerminal, true);
    }
  } finally { await pg.close(); }
});
