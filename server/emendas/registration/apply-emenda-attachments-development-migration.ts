import { readFile } from "node:fs/promises";
import { assertDevelopmentDatabase, assertMaintenance } from "../../environment/policy";
import { neonSql } from "../../db";

async function apply() {
  assertMaintenance();
  const target = await neonSql("SELECT current_database()::text AS name");
  assertDevelopmentDatabase(target[0]?.name);

  const contents = await readFile(
    "server/emendas/registration/emenda-attachments-development-migration.sql",
    "utf8",
  );
  const statements = contents
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter(Boolean);
  await neonSql.transaction((transaction) => statements.map((statement) => transaction(statement)));

  const [result] = await neonSql(`
    SELECT current_database()::text AS database_name,
      (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
       WHERE n.nspname='public' AND c.relkind IN ('r','p')
         AND c.relname='emendas_amendment_documents') AS table_count,
      (SELECT count(*)::int FROM information_schema.columns
       WHERE table_schema='public' AND table_name='emendas_amendment_documents'
         AND column_name IN (
           'id','municipality_id','organization_id','amendment_id','object_path',
           'file_name','mime_type','size_bytes','uploaded_by','uploaded_at'
         )) AS column_count,
      (SELECT count(*)::int FROM pg_indexes
       WHERE schemaname='public' AND indexname='em_amendment_documents_amendment_ix') AS index_count
  `);
  if (result?.database_name !== "heliumdb" ||
      Number(result?.table_count) !== 1 ||
      Number(result?.column_count) !== 10 ||
      Number(result?.index_count) !== 1) {
    throw new Error("A conferência da tabela de anexos das emendas falhou.");
  }
  console.log("Tabela de anexos de emendas aplicada e conferida em Development.");
}

void apply().catch((error) => {
  console.error(error instanceof Error ? error.message : "Falha ao aplicar a tabela de anexos.");
  process.exitCode = 1;
});
