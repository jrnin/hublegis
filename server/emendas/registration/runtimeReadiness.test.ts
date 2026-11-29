import assert from "node:assert/strict";
import test from "node:test";
import { emendasReadinessIssue } from "./runtimeReadiness.ts";

const readyCounts = { table_count: "12", column_count: "28" };

test("accepts the confirmed Development database and complete schema", () => {
  assert.equal(
    emendasReadinessIssue(
      { ...readyCounts, database_name: "heliumdb" },
      { APP_RUNTIME_MODE: "development", DEV_DATABASE_NAME: "heliumdb" },
    ),
    null,
  );
});

test("accepts Production only in an explicitly published runtime", () => {
  assert.equal(
    emendasReadinessIssue(
      { ...readyCounts, database_name: "neondb" },
      {
        APP_RUNTIME_MODE: "production",
        PROD_DATABASE_NAME: "neondb",
        NODE_ENV: "production",
        REPLIT_DEPLOYMENT: "1",
      },
    ),
    null,
  );
});

test("blocks a runtime connected to the other environment's database", () => {
  assert.equal(
    emendasReadinessIssue(
      { ...readyCounts, database_name: "heliumdb" },
      {
        APP_RUNTIME_MODE: "production",
        PROD_DATABASE_NAME: "neondb",
        NODE_ENV: "production",
        REPLIT_DEPLOYMENT: "1",
      },
    ),
    "database_mismatch",
  );
});

test("blocks when the database name is not configured", () => {
  assert.equal(
    emendasReadinessIssue({ ...readyCounts, database_name: "neondb" }, {
      APP_RUNTIME_MODE: "development",
    }),
    "database_name_unconfigured",
  );
});

test("blocks Production until its schema is published", () => {
  assert.equal(
    emendasReadinessIssue(
      { database_name: "neondb", table_count: "8", column_count: "0" },
      {
        APP_RUNTIME_MODE: "production",
        PROD_DATABASE_NAME: "neondb",
        NODE_ENV: "production",
        REPLIT_DEPLOYMENT: "1",
      },
    ),
    "schema_incomplete",
  );
});
