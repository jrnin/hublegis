import type { Express } from "express";
import { neonSql } from "../db";
import { requireAuth } from "../middlewares";
import { BulkStore } from "./store";
import { createBulkRouter } from "./http";
import { CloudflareR2BulkFiles } from "./r2Files";

export function registerBulkRecordRoutes(app: Express) {
  const store = new BulkStore({
    query: (text, params = []) => neonSql(text, params),
    async lockedWrite(text, params) {
      const results = await neonSql.transaction((tx) => [
        tx("SELECT pg_advisory_xact_lock(88183492)"), tx(text, params),
      ]);
      return results[1];
    },
  });
  app.use("/api/bulk-records", createBulkRouter(store, new CloudflareR2BulkFiles(), requireAuth));
}
