import { readFile } from "node:fs/promises";
import { assertDevelopmentDatabase, assertMaintenance } from "../../environment/policy";
import { neonSql } from "../../db";

async function apply() {
  assertMaintenance();
  const target = await neonSql("SELECT current_database()::text AS name");
  assertDevelopmentDatabase(target[0]?.name);

  const contents = await readFile(
    "server/emendas/registration/registration-details-development-migration.sql",
    "utf8",
  );
  const statements = contents
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter(Boolean);
  await neonSql.transaction((transaction) => statements.map((statement) => transaction(statement)));

  const [result] = await neonSql(`
    SELECT current_database()::text AS database_name,
      (SELECT count(*)::int FROM information_schema.columns
       WHERE table_schema='public' AND table_name='emendas_amendments'
         AND column_name IN (
           'presentation_date','total_amount_minor_units','has_coauthorship',
           'execution_method','recipient_name','recipient_legal_nature',
           'recipient_legal_nature_other','recipient_cnpj','transfer_amount_minor_units'
         )) AS amendment_columns,
      (SELECT count(*)::int FROM information_schema.columns
       WHERE table_schema='public' AND table_name='emendas_amendment_authors'
         AND column_name IN ('indicated_amount_minor_units','is_primary')) AS author_columns
  `);
  if (
    result?.database_name !== "heliumdb" ||
    Number(result?.amendment_columns) !== 9 ||
    Number(result?.author_columns) !== 2
  ) {
    throw new Error("A conferência dos novos campos de emendas falhou.");
  }
  console.log("Campos de apresentação, valores, coautoria e beneficiário aplicados em Development.");
}

void apply().catch((error) => {
  console.error(error instanceof Error ? error.message : "Falha ao aplicar os novos campos de emendas.");
  process.exitCode = 1;
});
