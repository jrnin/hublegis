import type { Express } from "express";
import { readFile } from "node:fs/promises";
import { neonSql } from "../db";
import { requireAuth } from "../middlewares";
import { storage } from "../storage";
import { ProcurementStore, PROCUREMENT_WRITE_LOCK } from "./store";
import { createProcurementRouter } from "./http";
import { CloudProcurementFiles } from "./files";
import { ContractNotices, ResendContractDelivery, startContractNotices } from "./notices";

const relations = [
  "procurement_suppliers", "procurement_tenders", "procurement_contracts", "procurement_attachments", "procurement_events",
  "procurement_supplier_document_unique", "procurement_tender_number_unique", "procurement_contract_number_unique",
  "procurement_attachments_tender_idx", "procurement_events_tender_idx",
];
async function ensureProcurementSchema() {
  const statements = (await readFile("migrations/0009_procurement.sql", "utf8")).split("--> statement-breakpoint");
  for (let index = 0; index < statements.length; index++) {
    const exists = async () => {
      const rows = await neonSql("SELECT to_regclass($1)::text AS relation", [`public.${relations[index]}`]);
      return !!rows[0]?.relation;
    };
    if (await exists()) continue;
    try { await neonSql(statements[index]); }
    catch (error) { if (!await exists()) throw error; }
    if (!await exists()) throw new Error(`Não foi possível inicializar a estrutura de Licitações: ${relations[index]}`);
  }
}
export async function registerProcurementRoutes(app: Express) {
  // Schema is provisioned explicitly, never at server startup.
  const sql = {
    query: (text, params = []) => neonSql(text, params),
    async lockedWrite(text, params) {
      const results = await neonSql.transaction((tx) => [tx(PROCUREMENT_WRITE_LOCK), tx(text, params)]);
      return results[1];
    },
  } satisfies import("./store").ProcurementSql;
  const store = new ProcurementStore(sql);
  const notices = new ContractNotices(sql, new ResendContractDelivery());
  app.use(createProcurementRouter({
    notices,
    store, files: new CloudProcurementFiles(), authenticate: requireAuth,
    async resolveActor(req) {
      const requestUser = req.user as any;
      const id = (req.session as any)?.userId ?? (req as any).userId ?? requestUser?.id ?? requestUser?.claims?.sub;
      if (!id) return null;
      const user = await storage.getUser(String(id));
      if (!user || user.isActive === false) return null;
      return { id: String(user.id), name: user.name || "Administração", role: user.role };
    },
  }));
  startContractNotices(notices);
}
