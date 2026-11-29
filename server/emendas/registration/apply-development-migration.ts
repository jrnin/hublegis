import { readFile } from "node:fs/promises";
import { assertDevelopmentDatabase, assertMaintenance } from "../../environment/policy";
import { neonSql } from "../../db";

async function apply() {
  assertMaintenance();
  const target = await neonSql("SELECT current_database()::text AS name");
  assertDevelopmentDatabase(target[0]?.name);

  const contents = await readFile(
    "server/emendas/registration/development-registration-migration.sql",
    "utf8",
  );
  const statements = contents
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter(Boolean);

  await neonSql.transaction((transaction) => statements.map((statement) => transaction(statement)));

  const verification = await neonSql(
    `SELECT
      (SELECT count(*)::int FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'emendas_amendments'
         AND column_name IN ('object','sphere_id','processing_organization_id','situation_id')) AS amendment_columns,
      (SELECT count(*)::int FROM public.emendas_spheres WHERE is_active) AS sphere_options,
      (SELECT count(*)::int FROM public.emendas_processing_organizations WHERE is_active) AS processing_options,
      (SELECT count(*)::int FROM public.emendas_situations WHERE is_active) AS situation_options,
      current_database()::text AS database_name`,
  );
  const row = verification[0];
  if (
    row?.amendment_columns !== 4 ||
    row?.sphere_options !== 3 ||
    row?.processing_options !== 2 ||
    row?.situation_options !== 2 ||
    row?.database_name !== "heliumdb"
  ) {
    throw new Error("A conferência do schema de Development falhou.");
  }
  console.log("Schema de cadastro Emendas aplicado e conferido em Development.");
}

void apply().catch((error) => {
  console.error(error instanceof Error ? error.message : "Falha ao aplicar schema de Emendas.");
  process.exitCode = 1;
});
