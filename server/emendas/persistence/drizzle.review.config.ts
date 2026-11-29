import { defineConfig } from "drizzle-kit";

// Offline generation only. No URL, credentials, environment or runtime imports.
// This independent journal must NOT be used by the application's migrator.
export default defineConfig({
  dialect: "postgresql",
  schema: "./server/emendas/persistence/schema/index.ts",
  out: "./server/emendas/persistence/migrations-review",
  strict: true,
  verbose: true,
});
