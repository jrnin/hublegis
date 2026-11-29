import { readFile } from "node:fs/promises";
import { assertDevelopmentDatabase, assertMaintenance } from "../../environment/policy";
import { neonSql } from "../../db";

async function apply() {
  assertMaintenance();
  const target = await neonSql("SELECT current_database()::text AS name");
  assertDevelopmentDatabase(target[0]?.name);

  const contents = await readFile(
    "server/emendas/registration/councilor-link-development-migration.sql",
    "utf8",
  );
  const statements = contents
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter(Boolean);

  await neonSql.transaction((transaction) => statements.map((statement) => transaction(statement)));

  const verification = await neonSql(
    `SELECT current_database()::text AS database_name,
      (SELECT count(*)::int FROM information_schema.columns
       WHERE table_schema='public' AND table_name='emendas_authors'
         AND column_name='councilor_user_id') AS link_column,
      (SELECT count(*)::int FROM pg_constraint
       WHERE conrelid='public.emendas_authors'::regclass
         AND conname='em_author_councilor_user_fk') AS user_fk,
      (SELECT count(*)::int FROM pg_indexes
       WHERE schemaname='public' AND tablename='emendas_authors'
         AND indexname='em_author_councilor_user_uq') AS unique_index`,
  );
  const row = verification[0];
  if (
    row?.database_name !== "heliumdb" ||
    Number(row?.link_column) !== 1 ||
    Number(row?.user_fk) !== 1 ||
    Number(row?.unique_index) !== 1
  ) {
    throw new Error("A conferência do vínculo com vereadores falhou.");
  }
  console.log("Vínculo de vereadores ao cadastro Emendas aplicado e conferido em Development.");
}

void apply().catch((error) => {
  console.error(error instanceof Error ? error.message : "Falha ao aplicar vínculo de vereadores.");
  process.exitCode = 1;
});
