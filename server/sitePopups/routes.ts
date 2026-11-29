import type { Express } from "express";
import { readFile } from "node:fs/promises";
import { neonSql } from "../db";
import { requireAuth } from "../middlewares";
import { createSitePopupRouter } from "./http";
import { POPUP_WRITE_LOCK, SitePopupStore } from "./store";

async function ensureSitePopupSchema() {
  const statements = (await readFile("migrations/0004_site_popups.sql", "utf8")).split("--> statement-breakpoint");
  const relations = ["public.site_popups", "public.site_popups_one_active"];
  for (let index = 0; index < statements.length; index++) {
    const exists = async () => {
      const rows = await neonSql("SELECT to_regclass($1)::text AS relation", [relations[index]]);
      return rows[0]?.relation != null;
    };
    if (await exists()) continue;
    try {
      await neonSql(statements[index]);
    } catch (error) {
      // The HTTP proxy may execute DDL yet fail decoding its empty result.
      // Verify the authoritative schema before considering the operation done.
      if (!await exists()) throw error;
    }
    if (!await exists()) throw new Error("Não foi possível inicializar o armazenamento de pop-ups.");
  }
}

export async function registerSitePopupRoutes(app: Express) {
  // Schema is provisioned explicitly, never as a side effect of registering routes.
  const store = new SitePopupStore({
    query: (text, params = []) => neonSql(text, params),
    async lockedWrite(text, params) {
      const results = await neonSql.transaction((tx) => [
        tx(POPUP_WRITE_LOCK), tx(text, params),
      ]);
      return results[1];
    },
  });
  app.use(createSitePopupRouter(store, requireAuth));
}