import type { Express, RequestHandler } from "express";
import multer from "multer";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { neonSql } from "../db";
import { getCouncilorNews, getNewsLinkOptions, getPublicNewsLinks } from "./links";
import { MAX_NEWS_MEDIA_FILE_BYTES, newsMediaKindSchema, verifiedNewsMime } from "./mediaValidation";
import { CloudflareR2NewsFiles, NewsR2Error } from "./r2Files";

export async function registerNewsEditorRoutes(app: Express, requireAuth: RequestHandler) {
  // Schema changes require an explicit, environment-validated maintenance command.

  const handle = (fn: RequestHandler): RequestHandler => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(error => {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: error.issues[0]?.message ?? "Dados inválidos." });
      } else if (error instanceof NewsR2Error) {
        res.status(error.status).json({ message: error.message });
      } else {
        console.error("Falha na operação de notícias.", error instanceof Error ? error.name : "unknown");
        res.status(500).json({ message: "Não foi possível concluir a operação. Tente novamente." });
      }
    });
  };
  app.get("/api/news-link-options", requireAuth, handle(async (_req, res) => {
    res.json(await getNewsLinkOptions());
  }));
  app.get("/api/public/news/:id/links", handle(async (req, res) => {
    const id = z.coerce.number().int().positive().parse(req.params.id);
    const links = await getPublicNewsLinks(id);
    if (!links.available) { res.status(404).json({ message: "Notícia não encontrada." }); return; }
    res.json({ councilors: links.councilors, event: links.event });
  }));
  app.get("/api/public/councilors/:id/news", handle(async (req, res) => {
    res.json(await getCouncilorNews(z.string().min(1).max(255).parse(req.params.id)));
  }));

  const upload = multer({ storage: multer.memoryStorage(),
    limits: { fileSize: MAX_NEWS_MEDIA_FILE_BYTES, files: 12, fields: 1, parts: 13 } }).array("files", 12);
  app.post("/api/news/media", requireAuth, (req, res, next) => {
    upload(req, res, error => {
      if (error) {
        res.status(400).json({ message: "Envie no máximo 12 arquivos de até 10 MB cada." });
        return;
      }
      next();
    });
  }, handle(async (req, res) => {
    const kind = newsMediaKindSchema.parse(req.body.kind);
    const files = req.files as Express.Multer.File[];
    if (!files?.length || files.reduce((sum, file) => sum + file.size, 0) > 30 * 1024 * 1024) {
      res.status(400).json({ message: "Selecione arquivos de até 30 MB no total." }); return;
    }
    const verified = files.map(file => ({ file, mime: verifiedNewsMime(file.buffer, kind) }));
    if (verified.some(item => !item.mime)) {
      res.status(400).json({ message: kind === "gallery"
        ? "A galeria aceita imagens JPG, PNG e WebP válidas."
        : "Envie documentos PDF ou Word (.docx) válidos." });
      return;
    }
    const storage = new CloudflareR2NewsFiles();
    const saved = [];
    const created: string[] = [];
    try {
      for (const { file, mime } of verified) {
        const name = file.originalname.replace(/[\r\n"\\/\u0000-\u001f]/g, "_").slice(0, 180);
        const url = await storage.save(file.buffer, mime!);
        created.push(url);
        saved.push({ url, name, mimeType: mime, size: file.size });
      }
    } catch (error) {
      await Promise.allSettled(created.map(file => storage.remove(file)));
      throw error;
    }
    res.status(201).json({ files: saved });
  }));

  app.get("/api/public/news-media/:year/:month/:id", async (req, res) => {
    try {
      const publicUrl = `/api/public/news-media/${req.params.year}/${req.params.month}/${req.params.id}`;
      const { data, mimeType } = await new CloudflareR2NewsFiles().open(publicUrl);
      const safeTypes = new Set([
        "image/jpeg", "image/png", "image/webp", "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ]);
      res.setHeader("Content-Type", safeTypes.has(mimeType) ? mimeType : "application/octet-stream");
      res.setHeader("Content-Disposition", "inline");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.send(data);
    } catch (error) {
      const status = error instanceof NewsR2Error ? error.status : 500;
      if (status >= 500 && !(error instanceof NewsR2Error))
        console.error("Falha ao servir mídia de notícia:", error);
      res.status(status).json({ message: error instanceof NewsR2Error ? error.message : "Não foi possível carregar a mídia da notícia." });
    }
  });
}
