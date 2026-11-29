import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { drizzle } from "drizzle-orm/pglite";
import { drizzle as drizzleHttp } from "drizzle-orm/neon-http";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import { PGlite } from "@electric-sql/pglite";
import type { PublicSubmission } from "@shared/ouvidoriaPublic";
import type { db as applicationDb } from "../db";
import { PublicRepository, type PublicSql } from "./publicRepository";
import { DrizzleManifestationStore } from "./manifestationStore";
import type { ManifestationStaffContext } from "./manifestationApi";

test("staff database store scopes by unit and records transitions without exposing internal notes", async () => {
  const pg = new PGlite();
  try {
    await pg.exec("CREATE TABLE users(id varchar PRIMARY KEY); INSERT INTO users VALUES ('existing-user');");
    await pg.exec(await readFile("migrations/0001_ouvidoria_esic_foundation.sql", "utf8"));
    await pg.exec(await readFile("migrations/0002_ouvidoria_citizen_portal.sql", "utf8"));
    await pg.exec(await readFile("migrations/0003_ouvidoria_private_attachments.sql", "utf8"));
    await pg.exec(await readFile("migrations/0006_ouvidoria_simplified_workflow.sql", "utf8"));

    const sql: PublicSql = {
      async query<T extends Record<string, unknown>>(text: string, params: unknown[] = []) {
        return (await pg.query<T>(text, params)).rows;
      },
    };
    const repository = new PublicRepository(sql);
    const config = await repository.config();
    const typeId = config.types.find((type) => type.domain === "OUVIDORIA")!.id;
    const unitId = randomUUID();
    const subjectId = randomUUID();
    const otherUnitId = randomUUID();
    await pg.query(
      "INSERT INTO ouvidoria_administrative_units(id,code,name) VALUES($1,'UNIT_A','Unidade A'),($2,'UNIT_B','Unidade B')",
      [unitId, otherUnitId],
    );
    await pg.query(
      "INSERT INTO ouvidoria_subjects(id,code,name) VALUES($1,'SUBJECT_A','Assunto A')",
      [subjectId],
    );
    await pg.query(
      "INSERT INTO ouvidoria_unit_subjects(unit_id,subject_id) VALUES($1,$2)",
      [unitId, subjectId],
    );
    await pg.exec(`INSERT INTO ouvidoria_deadline_rules(domain,version,initial_days,extension_days,effective_from,justification)
      VALUES ('OUVIDORIA',1,30,15,'2020-01-01','Regra apenas de teste');`);

    const submission: PublicSubmission = {
      domain: "OUVIDORIA",
      typeId,
      unitId,
      subjectId,
      categoryId: null,
      identificationMode: "IDENTIFIED",
      identity: {
        name: "Pessoa de teste",
        email: "teste@example.invalid",
        emailConfirmation: "teste@example.invalid",
      },
      privacyAcknowledged: true,
      description: "Descrição de teste para validar o atendimento com segurança.",
      priorityRequested: false,
    };
    const receipt = await repository.register(submission, randomUUID());
    const [{ id: manifestationId }] = (await pg.query<{ id: string }>(
      "SELECT id FROM ouvidoria_manifestations WHERE protocol=$1",
      [receipt.protocol],
    )).rows;
    const database = drizzle(pg) as unknown as typeof applicationDb;
    const store = new DrizzleManifestationStore(database);
    const context: ManifestationStaffContext = {
      userId: "staff-1",
      globalRole: "executive",
      roles: [{ roleName: "OUVIDORIA_ATENDENTE", unitId }],
      assignedUnitIds: [],
    };
    const wrongUnitContext: ManifestationStaffContext = {
      ...context,
      roles: [{ roleName: "OUVIDORIA_ATENDENTE", unitId: otherUnitId }],
    };

    // Reproduce the HTTP transport's ISO timestamp strings instead of the
    // PostgreSQL timestamp text expected by Drizzle's default date decoder.
    const httpClient = async (query: string, params: unknown[], options: { arrayMode?: boolean }) => {
      const result = await pg.query<Record<string, unknown>>(query, params);
      const encode = (value: unknown) => value instanceof Date ? value.toISOString() : value;
      return {
        fields: result.fields,
        rows: result.rows.map((row) => options.arrayMode
          ? result.fields.map((field) => encode(row[field.name]))
          : Object.fromEntries(Object.entries(row).map(([key, value]) => [key, encode(value)]))),
      };
    };
    const httpStore = new DrizzleManifestationStore(drizzleHttp(
      httpClient as unknown as NeonQueryFunction<false, false>,
    ) as unknown as typeof applicationDb);
    const httpQueue = await httpStore.listStaffManifestations(context);
    assert.equal(httpQueue.length, 1);
    assert.equal(httpQueue[0].receivedAt.toISOString(), new Date(receipt.openedAt).toISOString());
    assert.equal(httpQueue[0].currentDueAt.toISOString(), new Date(receipt.currentDueAt).toISOString());
    const httpDetail = await httpStore.getStaffManifestation(manifestationId, context);
    assert.ok(httpDetail);
    assert.equal(httpDetail.receivedAt.toISOString(), new Date(receipt.openedAt).toISOString());
    assert.equal(httpDetail.currentDueAt.toISOString(), new Date(receipt.currentDueAt).toISOString());
    assert.ok(httpDetail.history.every((entry) => Number.isFinite(entry.createdAt.getTime())));
    assert.equal(await httpStore.getStaffManifestation(manifestationId, wrongUnitContext), undefined);

    const visible = await store.listStaffManifestations(context) as Array<{ id: string; protocol: string; isTerminal: boolean | null }>;
    assert.equal(visible[0].isTerminal, false);
    assert.deepEqual(visible.map(({ id, protocol }) => ({ id, protocol })), [
      { id: manifestationId, protocol: receipt.protocol },
    ]);
    assert.deepEqual(await store.listStaffManifestations(wrongUnitContext), []);
    assert.equal(await store.getStaffManifestation(manifestationId, wrongUnitContext), undefined);
    assert.equal(await store.transitionManifestation(manifestationId, wrongUnitContext, {
      toState: "CONCLUIDO",
    }, new Date()), undefined);

    const details = await store.transitionManifestation(manifestationId, context, {
      toState: "CONCLUIDO",
      internalNote: "Análise interna de teste.",
      publicNote: "Sua manifestação está em análise.",
    }, new Date()) as {
      state: string;
      history: Array<{ internalNote: string | null; publicNote: string | null }>;
      deadlineStatus: string;
    };
    assert.equal(details.state, "CONCLUIDO");
    const httpUpdated = await httpStore.getStaffManifestation(manifestationId, context);
    assert.ok(httpUpdated?.history.every((entry) => Number.isFinite(entry.createdAt.getTime())));
    assert.deepEqual(details.attachments, []);
    assert.ok(details.deadlineStatus);
    assert.ok(details.history.some((event) =>
      event.internalNote === "Análise interna de teste." &&
      event.publicNote === "Sua manifestação está em análise.",
    ));

    const audit = (await pg.query<{ metadata: { internalNote: string; publicNote: string } }>(`
      SELECT metadata FROM ouvidoria_audit_events
      WHERE entity_type='MANIFESTATION' AND entity_id=$1 AND action='MANIFESTATION_TRANSITIONED'
    `, [manifestationId])).rows[0];
    assert.equal(audit.metadata.internalNote, "Análise interna de teste.");
    const lookup = await repository.lookup(receipt.protocol, randomUUID());
    assert.ok(lookup?.timeline.some((event) => event.description === "Sua manifestação está em análise."));
    assert.ok(!JSON.stringify(lookup).includes("Análise interna de teste."));
    assert.equal(lookup?.statusLabel, "Concluído");
    await assert.rejects(store.transitionManifestation(manifestationId, context, {
      toState: "EM_ANALISE",
    }, new Date()), (error: any) => error.status === 409);
    await store.transitionManifestation(manifestationId, { ...context, globalRole: "admin" }, {
      toState: "EM_ANALISE",
    }, new Date());

    const manager: ManifestationStaffContext = {
      ...context, roles: [{ roleName: "OUVIDORIA_GESTOR", unitId }],
    };
    assert.equal(await store.extendManifestationDeadline(manifestationId, wrongUnitContext, {
      days: 5, reason: "Teste de escopo",
    }, new Date()), undefined);
    await assert.rejects(store.extendManifestationDeadline(manifestationId, context, {
      days: 5, reason: "Teste de papel",
    }, new Date()), (error: any) => error.status === 403);
    await assert.rejects(store.extendManifestationDeadline(manifestationId, manager, {
      days: 5, reason: "  ",
    }, new Date()), (error: any) => error.status === 400);
    await assert.rejects(store.extendManifestationDeadline(manifestationId, manager, {
      days: 16, reason: "Excede limite",
    }, new Date()), (error: any) => error.status === 409);
    await assert.rejects(store.extendManifestationDeadline(manifestationId, manager, {
      days: 1.5, reason: "Fração",
    }, new Date()), (error: any) => error.status === 409);
    // A changed configuration must not rewrite the rule accepted at receipt.
    await pg.exec("UPDATE ouvidoria_deadline_rules SET extension_days=99");
    const extended = await store.extendManifestationDeadline(manifestationId, manager, {
      days: 5, reason: "Aguardando documentação reservada.",
    }, new Date()) as any;
    assert.equal(extended.extension.remainingDays, 10);
    const extensionEvent = extended.history.find((event: any) => event.action === "MANIFESTATION_DEADLINE_EXTENDED");
    assert.equal(extensionEvent.actorId, manager.userId);
    assert.equal(extensionEvent.internalNote, "Aguardando documentação reservada.");
    assert.equal(new Date(extensionEvent.newDueAt).getTime() - new Date(extensionEvent.previousDueAt).getTime(), 5 * 86400000);
    assert.equal(extended.legalDueAt.getTime(), new Date(extensionEvent.previousDueAt).getTime());
    const publicExtended = await repository.lookup(receipt.protocol, randomUUID());
    assert.equal(publicExtended?.currentDueAt, extended.currentDueAt.toISOString());
    assert.ok(publicExtended?.timeline.some((event) => event.description.includes("Prazo prorrogado em 5 dia(s)")));
    assert.ok(!JSON.stringify(publicExtended).includes("Aguardando documentação reservada."));
    assert.ok(!JSON.stringify(publicExtended).includes(manager.userId));
    const concurrent = await Promise.allSettled([1, 2].map(() =>
      store.extendManifestationDeadline(manifestationId, manager, { days: 10, reason: "Últimos dias permitidos" }, new Date()),
    ));
    assert.equal(concurrent.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(concurrent.filter((result) => result.status === "rejected").length, 1);
    const exhausted = await store.getStaffManifestation(manifestationId, manager) as any;
    assert.equal(exhausted.extension.remainingDays, 0);
    assert.equal(exhausted.extension.allowed, false);
    await assert.rejects(store.extendManifestationDeadline(manifestationId, manager, {
      days: 1, reason: "Não pode acumular além do limite",
    }, new Date()), (error: any) => error.status === 409);
    const extensionCount = (await pg.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM ouvidoria_audit_events WHERE action='MANIFESTATION_DEADLINE_EXTENDED'",
    )).rows[0].count;
    assert.equal(extensionCount, 2);
    // Audit failure must roll back the deadline and public event as well.
    await pg.exec(`
      UPDATE ouvidoria_manifestations SET current_due_at=legal_due_at;
      CREATE FUNCTION reject_extension_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.action='MANIFESTATION_DEADLINE_EXTENDED' THEN
        RAISE EXCEPTION 'Test audit failure'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER reject_extension_audit BEFORE INSERT ON ouvidoria_audit_events
      FOR EACH ROW EXECUTE FUNCTION reject_extension_audit();
    `);
    await assert.rejects(store.extendManifestationDeadline(manifestationId, manager, {
      days: 1, reason: "Teste de atomicidade",
    }, new Date()));
    const afterFailure = await store.getStaffManifestation(manifestationId, manager) as any;
    assert.equal(afterFailure.currentDueAt.getTime(), afterFailure.legalDueAt.getTime());
    assert.equal((await pg.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM ouvidoria_timeline_events WHERE event_type='MANIFESTATION_DEADLINE_EXTENDED'",
    )).rows[0].count, 2);
    await pg.exec("DROP TRIGGER reject_extension_audit ON ouvidoria_audit_events");
    // Even with allowance left, closed cases cannot be extended.
    await pg.exec("UPDATE ouvidoria_manifestations SET current_due_at=legal_due_at, status='CANCELADO'");
    const closedQueue = await store.listStaffManifestations(context) as Array<{ isTerminal: boolean | null }>;
    assert.equal(closedQueue[0].isTerminal, true);
    assert.equal((await store.getStaffManifestation(manifestationId, context) as any).isTerminal, true);
    await assert.rejects(store.extendManifestationDeadline(manifestationId, manager, {
      days: 1, reason: "Manifestação encerrada",
    }, new Date()), (error: any) => error.status === 409);
  } finally {
    await pg.close();
  }
});