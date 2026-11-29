import type { Express } from "express";
import { neonSql } from "../db";
import { createPublicFormsRouter } from "./http";
import { PublicFormsStore } from "./store";

export function registerPublicFormsRoutes(app: Express) {
  app.use(createPublicFormsRouter(new PublicFormsStore((text, params = []) => neonSql(text, params))));
}