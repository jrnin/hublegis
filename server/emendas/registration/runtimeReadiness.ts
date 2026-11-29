import { runtimeMode } from "../../environment/policy";

export type EmendasReadinessRow = {
  database_name?: unknown;
  table_count?: unknown;
  column_count?: unknown;
};

export type EmendasReadinessIssue =
  | "database_name_unconfigured"
  | "database_mismatch"
  | "schema_incomplete";

export function emendasReadinessIssue(
  row: EmendasReadinessRow | undefined,
  env: NodeJS.ProcessEnv = process.env,
): EmendasReadinessIssue | null {
  const mode = runtimeMode(env);
  const expectedDatabase = mode === "production"
    ? env.PROD_DATABASE_NAME
    : env.DEV_DATABASE_NAME;

  if (!expectedDatabase) return "database_name_unconfigured";
  if (row?.database_name !== expectedDatabase) return "database_mismatch";
  if (Number(row.table_count) !== 12 || Number(row.column_count) !== 28) {
    return "schema_incomplete";
  }
  return null;
}
