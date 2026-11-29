import express, { Router, type Express, type Request, type Response, type NextFunction } from "express";
import { Model } from "survey-core";
import { z } from "zod";
import { PublicFormsStore } from "./store";

const BASE = "/api/public/formularios";
const formId = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(2147483647));
const answers = z.object({ respostas: z.record(z.unknown()) }).strict();

// Installed before the legacy 50 MB body parser, without changing other APIs.
export function installPublicFormsBodyGuard(app: Express) {
  app.use(BASE, (req, res, next) => {
    if (req.method === "POST" && !req.is("application/json")) {
      res.status(415).json({ message: "Envie as respostas no formato JSON." });
      return;
    }
    next();
  });
  app.use(BASE, express.json({ limit: "256kb", strict: true }));
  app.use(BASE, (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const tooLarge = !!error && typeof error === "object" && "type" in error && error.type === "entity.too.large";
    res.status(tooLarge ? 413 : 400).json({
      message: tooLarge ? "As respostas excedem o tamanho permitido." : "Confira o formato dos dados enviados.",
    });
  });
}

function safeAnswers(value: unknown, depth = 0): boolean {
  if (depth > 20) return false;
  if (!value || typeof value !== "object") return true;
  return Object.entries(value).every(([key, nested]) =>
    !["__proto__", "constructor", "prototype"].includes(key) && safeAnswers(nested, depth + 1));
}

export function createPublicFormsRouter(store: PublicFormsStore) {
  const router = Router();
  router.use(BASE, (_req, res, next) => {
    res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    next();
  });
  router.get(BASE, async (_req, res) => {
    try { res.json(await store.list()); }
    catch (error) {
      console.error("Erro ao listar formulários públicos:", error);
      res.status(500).json({ message: "Não foi possível carregar os formulários." });
    }
  });
  router.get(`${BASE}/:id`, async (req, res) => {
    const id = formId.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ message: "Identificador de formulário inválido." });
    try {
      const form = await store.detail(id.data);
      if (!form) return res.status(404).json({ message: "Este formulário não está disponível." });
      res.json(form);
    } catch (error) {
      console.error("Erro ao carregar formulário público:", error);
      res.status(500).json({ message: "Não foi possível carregar este formulário." });
    }
  });
  router.post(`${BASE}/:id/respostas`, async (req, res) => {
    const id = formId.safeParse(req.params.id);
    const payload = answers.safeParse(req.body);
    if (!id.success || !payload.success || !safeAnswers(req.body)) {
      return res.status(400).json({ message: "Confira os dados enviados." });
    }
    try {
      const form = await store.detail(id.data);
      if (!form) return res.status(404).json({ message: "Este formulário não está disponível." });
      const model = new Model(form.surveyJson);
      model.data = payload.data.respostas;
      const valid = model.validate(false, false);
      model.dispose();
      if (!valid) return res.status(400).json({ message: "Preencha os campos obrigatórios e confira as respostas." });
      const saved = await store.saveResponse(
        id.data, payload.data.respostas, req.ip || req.socket.remoteAddress || "unknown",
        (req.get("User-Agent") || "unknown").slice(0, 2048),
      );
      if (!saved) return res.status(404).json({ message: "Este formulário não está mais disponível." });
      res.status(201).json({ success: true, message: "Respostas enviadas com sucesso." });
    } catch (error) {
      console.error("Erro ao enviar formulário público:", error);
      res.status(500).json({ message: "Não foi possível salvar suas respostas. Tente novamente." });
    }
  });
  return router;
}