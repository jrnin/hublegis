import express, { type Express, type Request, type Response, type NextFunction } from "express";
import { createHmac, randomUUID } from "node:crypto";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import multer from "multer";
import { databaseErrorCode, PublicRepository, PublicServiceError } from "./publicRepository";
import { parseSubmission, publicLookupSchema } from "./publicValidation";
import type { PublicAttachmentStorage } from "./publicAttachmentStorage";
import { hashAccessKey } from "./domain";
import type { ManifestationOpenedNotice, ManifestationStaffOpenedNotice } from "./notifications";
import { streamAttachment } from "./attachmentHttp";

export const lookupNotFound = "Não foi possível localizar uma manifestação com os dados informados.";
function publicHeaders(res: Response) {
  res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" });
}
export function installPublicBodyGuard(app: Express) {
  // Before the legacy 50 MB parser: never parse a large citizen submission.
  app.use("/api/public/manifestations", (req, res, next) => {
    publicHeaders(res);
    res.locals.publicRequestId = randomUUID();
    res.set("X-Request-Id", res.locals.publicRequestId);
    const isCitizenFileUpload = req.method === "POST" &&
      /\/api\/public\/manifestations\/attachments(?:\?|$)/.test(req.originalUrl) &&
      req.is("multipart/form-data");
    if (isCitizenFileUpload) { next(); return; }
    if ((req.method === "POST" || req.headers["content-type"]) && !req.is("application/json")) {
      res.status(415).json({ error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "Envie os dados no formato JSON." } });
      return;
    }
    next();
  });
  app.use("/api/public/manifestations", express.json({ limit: "32kb", strict: true }));
  app.use("/api/public/manifestations", (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    publicHeaders(res);
    const tooLarge = !!error && typeof error === "object" && "type" in error && error.type === "entity.too.large";
    res.status(tooLarge ? 413 : 400).json({ error: {
      code: tooLarge ? "PAYLOAD_TOO_LARGE" : "INVALID_INPUT",
      message: tooLarge ? "O conteúdo enviado excede o limite permitido." : "Confira os dados enviados.",
    } });
  });
}

export function createPublicRouter(
  repository: PublicRepository,
  rateSecret: string,
  attachmentStorage?: PublicAttachmentStorage,
  notifyOpened?: (notice: ManifestationOpenedNotice) => Promise<boolean>,
  notifyStaffOpened?: (notice: ManifestationStaffOpenedNotice) => Promise<boolean>,
) {
  const router = express.Router();
  router.use((req, res, next) => {
    publicHeaders(res);
    res.locals.publicRequestId ??= randomUUID();
    res.set("X-Request-Id", res.locals.publicRequestId);
    next();
  });
  const route = (handler: (req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response): void => {
      void handler(req, res).catch((error: unknown) => {
        if (res.headersSent) { res.destroy(); return; }
        if (error instanceof PublicServiceError) {
          res.status(error.status).json({ error: { code: error.code, message: error.message } });
        } else if (error instanceof z.ZodError) {
          res.status(400).json({ error: { code: "INVALID_INPUT", message: "Confira os campos obrigatórios e o formato dos dados." } });
        } else {
          // Never log error.message/cause: driver errors can contain SQL parameters and identity.
          const databaseError = databaseErrorCode(error);
          const candidateCode = databaseError.code;
          const sqlState = typeof candidateCode === "string" && /^[0-9A-Z]{5}$/.test(candidateCode) ? candidateCode : undefined;
          const constraintName = typeof databaseError.constraint === "string" &&
            /^[A-Za-z0-9_]{1,128}$/.test(databaseError.constraint) ? databaseError.constraint : undefined;
          const internalCode = error instanceof Error && error.message === "Invalid public database response"
            ? "INVALID_DB_RESPONSE"
            : error instanceof Error && error.message === "Public SQL requires a result-bearing statement"
              ? "INVALID_SQL_SHAPE"
              : undefined;
          console.error("Ouvidoria public request failed", {
            requestId: res.locals.publicRequestId,
            errorType: error instanceof Error ? error.name : "unknown",
            ...(sqlState ? { sqlState } : {}),
            ...(constraintName ? { constraintName } : {}),
            ...(internalCode ? { internalCode } : {}),
          });
          res.status(503).json({ error: { code: "UNAVAILABLE", message: "O serviço está temporariamente indisponível. Tente novamente mais tarde." } });
        }
      });
    };
  const limit = async (req: Request, res: Response, kind: "register" | "lookup" | "upload") => {
    if (!rateSecret) throw new PublicServiceError("UNAVAILABLE", 503, "O serviço está temporariamente indisponível.");
    // Express's existing proxy policy decides req.ip; never trust a raw client-supplied forwarded header here.
    const bucket = createHmac("sha256", rateSecret).update(`${kind}:${req.ip ?? req.socket.remoteAddress ?? "unknown"}`).digest("hex");
    const seconds = 15 * 60;
    const allowed = await repository.takeLimit(bucket, kind === "register" || kind === "upload" ? 5 : 20, seconds);
    if (!allowed) {
      res.set("Retry-After", String(seconds));
      throw new PublicServiceError("RATE_LIMITED", 429, "Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.");
    }
  };
  router.get("/ouvidoria/config", route(async (_req, res) => { res.json(await repository.config()); }));
  router.get("/ouvidoria/types", route(async (_req, res) => { res.json((await repository.config()).types); }));
  router.get("/ouvidoria/units", route(async (_req, res) => { res.json(await repository.units()); }));
  router.get("/ouvidoria/units/:id/subjects", route(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    res.json(await repository.subjects(id));
  }));
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 5, fields: 0, parts: 5 },
  });
  router.post("/manifestations/attachments", (req, res, next) => {
    upload.array("files", 5)(req, res, (error: unknown) => {
      if (error) { next(error); return; }
      next();
    });
  }, route(async (req, res) => {
    await limit(req, res, "upload");
    if (!attachmentStorage || attachmentStorage.isConfigured?.() !== true ||
      !(await repository.config()).attachments.enabled) {
      throw new PublicServiceError("UNAVAILABLE", 503, "O recebimento de anexos não está disponível no momento.");
    }
    const files = (req.files ?? []) as Express.Multer.File[];
    if (!files.length) throw new PublicServiceError("INVALID_INPUT", 400, "Selecione pelo menos um arquivo.");
    if (files.length > 5 || files.reduce((total, file) => total + file.size, 0) > 10 * 1024 * 1024)
      throw new PublicServiceError("PAYLOAD_TOO_LARGE", 413, "Os anexos excedem o limite de quantidade ou tamanho.");
    const expired = await repository.expireStagedAttachments();
    for (const item of expired) {
      await attachmentStorage.discardStaged({ attachmentIds: [item.id], temporaryOwnerHash: item.temporary_owner_hash });
    }
    const saved: Array<{ id: string; token: string }> = [];
    const results = [];
    try {
      for (const file of files) {
        const token = randomBytes(32).toString("base64url");
        const tokenHash = hashAccessKey(token);
        const staged = await attachmentStorage.stageValidated({
          contents: file.buffer,
          originalName: file.originalname,
          declaredMimeType: file.mimetype,
          temporaryOwnerHash: tokenHash,
        }, {
          maximumFiles: 5, maximumFileBytes: 5 * 1024 * 1024,
          maximumTotalBytes: 10 * 1024 * 1024,
          allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
        });
        saved.push({ id: staged.id, token });
        await repository.stageAttachment(staged, tokenHash);
        results.push({
          id: staged.id, token, name: staged.originalName,
          mimeType: staged.verifiedMimeType, byteLength: staged.byteLength,
        });
      }
    } catch (error) {
      for (const item of saved) {
        await repository.deleteStagedAttachment(item.id, hashAccessKey(item.token)).catch(() => undefined);
        await attachmentStorage.discardStaged({ attachmentIds: [item.id], temporaryOwnerHash: hashAccessKey(item.token) }).catch(() => undefined);
      }
      if (error instanceof Error && error.message === "FILE_SIZE")
        throw new PublicServiceError("PAYLOAD_TOO_LARGE", 413, "Cada arquivo pode ter no máximo 5 MB.");
      if (error instanceof Error && error.message === "UNSUPPORTED_FILE")
        throw new PublicServiceError("INVALID_FILE", 400, "Envie arquivos PDF, JPG, JPEG ou PNG válidos.");
      throw error;
    }
    res.status(201).json({ attachments: results });
  }));
  router.delete("/manifestations/attachments/:id", route(async (req, res) => {
    await limit(req, res, "upload");
    const id = z.string().uuid().parse(req.params.id);
    const { token } = z.object({ token: z.string().min(40).max(64).regex(/^[A-Za-z0-9_-]+$/) }).strict().parse(req.body);
    const ownerHash = hashAccessKey(token);
    const deletedKey = await repository.deleteStagedAttachment(id, ownerHash);
    if (!deletedKey) { res.status(404).json({ error: { code: "NOT_FOUND", message: "Anexo não encontrado." } }); return; }
    await attachmentStorage?.discardStaged({ attachmentIds: [id], temporaryOwnerHash: ownerHash });
    res.json({ deleted: true });
  }));
  router.post("/manifestations", route(async (req, res) => {
    await limit(req, res, "register");
    const data = parseSubmission(req.body);
    const receipt = await repository.register(data, res.locals.publicRequestId);
    if (notifyStaffOpened) {
      try {
        if (!await notifyStaffOpened({ domain: data.domain, receipt })) {
          console.warn("E-mail de nova manifestação à equipe não enviado.", {
            domain: data.domain,
            protocol: receipt.protocol,
          });
        }
      } catch {
        console.error("Falha ao enviar aviso de nova manifestação à equipe.", {
          domain: data.domain,
          protocol: receipt.protocol,
        });
      }
    }
    const to = data.identity?.email;
    if (to && notifyOpened) {
      try {
        if (!await notifyOpened({ to, domain: data.domain, receipt })) {
          console.warn("E-mail de confirmação da manifestação não enviado.", {
            domain: data.domain,
            protocol: receipt.protocol,
          });
        }
      } catch {
        console.error("Falha ao enviar confirmação de abertura da manifestação.", {
          domain: data.domain,
          protocol: receipt.protocol,
        });
      }
    }
    res.status(201).json(receipt);
  }));
  router.get("/manifestations/:protocol/response-attachments/:id", route(async (req, res) => {
    await limit(req, res, "lookup");
    const protocol = z.string().trim().min(6).max(40).regex(/^[A-Z0-9-]+$/i)
      .transform((value) => value.toUpperCase()).parse(req.params.protocol);
    const id = z.string().uuid().parse(req.params.id);
    const attachment = await repository.publicResponseAttachment(protocol, id);
    if (!attachment || !attachmentStorage) {
      res.status(404).json({ error: { code: "NOT_FOUND", message: "Documento não encontrado." } });
      return;
    }
    await streamAttachment(req, res, attachment, (input) => attachmentStorage.openForManifestation(input));
  }));
  router.post("/manifestations/lookup", route(async (req, res) => {
    await limit(req, res, "lookup");
    const parsed = publicLookupSchema.safeParse(req.body);
    if (!parsed.success) {
      await repository.auditLookup(false, undefined, res.locals.publicRequestId);
      res.status(404).json({ error: { code: "NOT_FOUND", message: lookupNotFound } });
      return;
    }
    const result = await repository.lookup(parsed.data.protocol, res.locals.publicRequestId);
    if (!result) { res.status(404).json({ error: { code: "NOT_FOUND", message: lookupNotFound } }); return; }
    res.json(result);
  }));
  router.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    publicHeaders(res);
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === "LIMIT_FILE_SIZE" || error.code === "LIMIT_FILE_COUNT" || error.code === "LIMIT_PART_COUNT";
      res.status(tooLarge ? 413 : 400).json({ error: {
        code: tooLarge ? "PAYLOAD_TOO_LARGE" : "INVALID_INPUT",
        message: tooLarge ? "Os anexos excedem o limite de quantidade ou tamanho." : "Os campos dos anexos são inválidos.",
      } });
      return;
    }
    res.status(400).json({ error: { code: "INVALID_INPUT", message: "Não foi possível processar os anexos enviados." } });
  });
  return router;
}