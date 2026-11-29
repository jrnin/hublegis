import { defineConfig } from "drizzle-kit";
import { assertMaintenance, assertDatabaseConnection } from "./server/environment/policy";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL, ensure the database is provisioned");
}

assertMaintenance();
assertDatabaseConnection(process.env.DATABASE_URL);

export default defineConfig({
  out: "./migrations",
  schema: "./shared/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
