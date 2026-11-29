// Manual rollback-only Development homologation. No application import/startup.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { Client } from "pg";
import { assertDatabaseConnection } from "../../environment/policy";

async function run() {
  const verifyOnly = process.argv[2] === "--verify-only";
  assert.ok(verifyOnly || process.argv[2] === "--run-authorized");
  assert.equal(process.env.APP_RUNTIME_MODE, "development");
  assert.equal(process.env.DEV_DATABASE_NAME, "heliumdb");
  assert.ok(process.env.DATABASE_URL);
  assertDatabaseConnection(process.env.DATABASE_URL);
  execFileSync(process.execPath, ["server/emendas/tests/audit-persistence-plan.mjs"]);
  const sql = execFileSync(process.execPath, ["server/emendas/tests/build-persistence-sql.mjs"], { encoding: "utf8" });
  const manifest = JSON.parse(readFileSync("generated-artifacts/emendas-b2b2/preflight-manifest.json", "utf8"));
  const client = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 2000 });
  const result: Record<string, unknown> = {};
  let before: unknown;
  const catalogSql = `SELECT jsonb_build_object(
    'constraints',(SELECT jsonb_agg(to_jsonb(k) ORDER BY k.oid) FROM pg_constraint k JOIN pg_namespace n ON n.oid=k.connamespace WHERE n.nspname='public'),
    'columns',(SELECT jsonb_agg(to_jsonb(a) ORDER BY a.attrelid,a.attnum) FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'),
    'indexes',(SELECT jsonb_agg(to_jsonb(i) ORDER BY i.indexrelid) FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'),
    'triggers',(SELECT jsonb_agg(to_jsonb(t) ORDER BY t.oid) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'),
    'functions',(SELECT jsonb_agg(to_jsonb(p) ORDER BY p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public')
  ) AS catalog`;
  async function empty() {
    const names = Object.keys(manifest.columns).filter(name => name.startsWith("emendas_"));
    assert.equal(names.length, 17);
    for (const name of names) {
      assert.match(name, /^emendas_[a-z_]+$/);
      assert.equal((await client.query(`SELECT count(*)::integer AS n FROM public."${name}"`)).rows[0].n, 0);
    }
    assert.equal((await client.query("SELECT count(*)::integer AS n FROM public.users WHERE id=$1",
      ["__emendas_b2b_synthetic_actor__"])).rows[0].n, 0);
  }
  try {
    await client.connect();
    if (verifyOnly) await client.query("BEGIN READ ONLY");
    assert.equal((await client.query("SELECT current_database() AS db")).rows[0].db, "heliumdb");
    await empty();
    for (const constraint of manifest.constraints) {
      const actual = (await client.query(`SELECT pg_get_constraintdef(k.oid,true) AS definition
        FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relname=$1 AND k.conname=$2`, [constraint.table, constraint.name])).rows;
      assert.equal(actual.length, 1);
      assert.equal(actual[0].definition, constraint.definition);
    }
    before = verifyOnly
      ? JSON.parse(readFileSync("generated-artifacts/emendas-b2b2/catalog-b2b3-before.json", "utf8"))
      : (await client.query(catalogSql)).rows[0].catalog;
    if (!verifyOnly) {
      writeFileSync("generated-artifacts/emendas-b2b2/catalog-b2b3-before.json", JSON.stringify(before));
      const receipt = await client.query(sql);
      result.receipts = (Array.isArray(receipt) ? receipt : [receipt]).filter(r => r.rows.length).map(r => r.rows);
    }
    result.status = "PASS";
  } catch (error) {
    result.status = "FAIL";
    result.error = error instanceof Error ? error.message.replace(/postgres(?:ql)?:\/\/\S+/g, "[redacted]") : "Unknown";
    process.exitCode = 1;
  } finally {
    try {
      await client.query("ROLLBACK");
      await empty();
      result.rollbackConfirmed = true;
      const after = (await client.query(catalogSql)).rows[0].catalog;
      writeFileSync("generated-artifacts/emendas-b2b2/catalog-b2b3-after.json", JSON.stringify(after));
      assert.deepEqual(after, before);
      result.catalogUnchanged = true;
      result.emptyTables = 17;
      result.syntheticActorRows = 0;
    } catch {
      result.cleanupOrCatalogCheckFailed = true;
      result.status = "FAIL";
      process.exitCode = 1;
    }
    await client.end();
    writeFileSync(`generated-artifacts/emendas-b2b2/${verifyOnly ? "final-b2b3" : "receipt-b2b3"}.json`, JSON.stringify(result, null, 2));
    console.log(JSON.stringify({ ...result, receipts: result.receipts ? "saved locally" : undefined }));
  }
}
void run();
