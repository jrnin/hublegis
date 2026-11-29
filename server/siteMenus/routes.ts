import type { Express } from "express";
import { readFile } from "node:fs/promises";
import { ZodError } from "zod";
import { neonSql } from "../db";
import { requireAdmin } from "../middlewares";
import { publicMenuItems } from "../../shared/siteMenus";
import { MenuConflictError, SiteMenuRepository } from "./repository";

export async function registerSiteMenuRoutes(app: Express) {
  const repository = new SiteMenuRepository((query, params) => neonSql(query, params));
  app.get("/api/public/site-menus", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const document = await repository.read();
      res.json({ ...document, items: publicMenuItems(document.items) });
    } catch (error) {
      console.error("Erro ao carregar menus públicos:", error);
      res.status(503).json({ message: "Não foi possível carregar os menus." });
    }
  });
  app.get("/api/admin/site-menus", requireAdmin, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try { res.json(await repository.read()); }
    catch (error) {
      console.error("Erro ao carregar configuração dos menus:", error);
      res.status(500).json({ message: "Não foi possível carregar os menus." });
    }
  });
  app.put("/api/admin/site-menus", requireAdmin, async (req: any, res) => {
    try { res.json(await repository.save(req.body)); }
    catch (error) {
      if (error instanceof ZodError) return res.status(400).json({ message: error.issues[0]?.message || "Menus inválidos." });
      if (error instanceof MenuConflictError) return res.status(409).json({ message: error.message });
      console.error("Erro ao salvar menus:", error);
      res.status(500).json({ message: "Não foi possível confirmar o salvamento. Recarregue a configuração antes de tentar novamente." });
    }
  });
}
