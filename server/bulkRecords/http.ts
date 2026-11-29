import { Router, type Request, type RequestHandler, type Response } from "express";
import multer from "multer";
import { mkdtemp, rm, open } from "node:fs/promises";
import { createReadStream, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { createHash, randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { bulkActivitySchema, bulkDocumentSchema, bulkLimits, type BulkModule, type BulkRecord } from "@shared/bulkRecords";
import { BulkError, BulkStore, type SavedRow } from "./store";
import { analyzeFile } from "./recognition";

export type BulkFile = { path: string; name: string; mime: string };
export type BulkObjects = {
  prefix(module: BulkModule, actor: string, batchId: string): string;
  put(file: BulkFile, objectPath: string, actor: string, module: BulkModule): Promise<void>;
  remove(objectPath: string): Promise<void>;
};
async function fileInfo(file: Express.Multer.File): Promise<BulkFile> {
  const handle = await open(file.path, "r");
  const bytes = Buffer.alloc(16);
  try { await handle.read(bytes, 0, bytes.length, 0); } finally { await handle.close(); }
  const mime = bytes.subarray(0, 5).toString() === "%PDF-" ? "application/pdf" :
    bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? "image/png" :
    bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? "image/jpeg" :
    file.mimetype === "text/plain" ? "text/plain" : "application/octet-stream";
  if (["application/pdf", "image/png", "image/jpeg"].includes(file.mimetype) && mime !== file.mimetype)
    throw new BulkError("O conteúdo de um arquivo não corresponde ao formato informado.");
  const utf8 = Buffer.from(file.originalname, "latin1").toString("utf8");
  const name = path.basename((utf8.includes("\ufffd") ? file.originalname : utf8).replace(/\\/g, "/"))
    .replace(/[\u0000-\u001f]/g, "").slice(0, 240);
  return { path: file.path, name: name || "arquivo", mime };
}
async function fingerprint(file: BulkFile, record: BulkRecord) {
  const hash = createHash("sha256").update(JSON.stringify(record)).update(file.name).update(file.mime);
  for await (const chunk of createReadStream(file.path)) hash.update(chunk);
  return hash.digest("hex");
}
const actorFor = (req: Request) => {
  const user = (req as any).user;
  const id = (req as any).userId || user?.claims?.sub || user?.id || (req as any).session?.userId;
  if (typeof id !== "string" || !id) throw new BulkError("Autenticação obrigatória.", 401);
  return id;
};

export function createBulkRouter(store: BulkStore, objects: BulkObjects, requireAuth: RequestHandler,
  analyze = analyzeFile) {
  const router = Router();
  const run = (analysis: boolean) => async (req: Request, res: Response) => {
    let directory: string | undefined;
    const owned: string[] = [];
    let databaseAttempted = false;
    let prefix = "", leaves: string[] = [], module: BulkModule = "document";
    async function discard(except: SavedRow[] = []) {
      const protectedPaths = new Set(except.map((row) => row.filePath));
      for (const objectPath of owned) if (!protectedPaths.has(objectPath))
        await objects.remove(objectPath).catch(() => console.warn("Não foi possível limpar um arquivo temporário do lote."));
    }
    try {
      res.set("Cache-Control", "no-store");
      const actor = actorFor(req);
      module = z.enum(["activity", "document"]).parse(req.params.module);
      if (module === "document" && await store.role(actor) !== "admin")
        throw new BulkError("Somente administradores podem cadastrar documentos.", 403);
      const length = Number(req.headers["content-length"]);
      if (Number.isFinite(length) && length > bulkLimits.totalBytes + 3 * 1024 * 1024)
        throw new BulkError(`O lote ultrapassa o limite total de ${Math.floor(bulkLimits.totalBytes / (1024 * 1024))} MB.`, 413);
      directory = await mkdtemp(path.join(os.tmpdir(), "legislative-bulk-"));
      let totalBytes = 0;
      const disk = multer.diskStorage({ destination: directory, filename: (_req, _file, callback) => callback(null, randomUUID()) });
      const upload = multer({
        storage: {
          _handleFile(request, file, callback) {
            const filename = randomUUID();
            const filePath = path.join(directory!, filename);
            let size = 0;
            file.stream.on("data", (chunk) => {
              size += chunk.length;
              totalBytes += chunk.length;
              if (totalBytes > bulkLimits.totalBytes) file.stream.destroy(new BulkError(`O lote ultrapassa ${Math.floor(bulkLimits.totalBytes / (1024 * 1024))} MB.`, 413));
            });
            // pipeline closes the destination and completes Multer's callback
            // even when the aggregate size limit destroys the source stream.
            void pipeline(file.stream, createWriteStream(filePath)).then(
              () => callback(null, { destination: directory!, filename, path: filePath, size }),
              (error) => callback(error),
            );
          },
          _removeFile: disk._removeFile.bind(disk),
        },
        limits: { fileSize: bulkLimits.fileBytes, files: analysis ? 1 : bulkLimits.files, fields: analysis ? 0 : 2, fieldSize: 1024 * 1024, parts: analysis ? 2 : bulkLimits.files + 3 },
      });
      await new Promise<void>((resolve, reject) => {
        const middleware = analysis ? upload.single("file") : upload.array("files", bulkLimits.files);
        middleware(req, res, (error) => error ? reject(error) : resolve());
      });
      const uploaded = analysis ? [(req as any).file].filter(Boolean) : (req.files as Express.Multer.File[] ?? []);
      if (!uploaded.length) throw new BulkError("Selecione os arquivos do lote.");
      const files = await Promise.all(uploaded.map(fileInfo));
      if (analysis) {
        const settings = await store.settings(module);
        try {
          res.json(await analyze(files[0],
            settings.filter((item) => item.settingType === "type").map((item) => item.value),
            settings.filter((item) => item.settingType === "exercise").map((item) => item.value)));
        } catch (error) {
          if ((error as any).status === 429) throw new BulkError((error as Error).message, 429);
          throw new BulkError("Não foi possível ler o arquivo. Você pode tentar novamente ou preencher os dados manualmente.", 503);
        }
        return;
      }
      const batchId = z.string().uuid().parse(req.body.batchId);
      let raw: unknown;
      try { raw = JSON.parse(req.body.records); } catch { throw new BulkError("As informações do lote são inválidas."); }
      const parsed = z.array(module === "activity" ? bulkActivitySchema : bulkDocumentSchema)
        .min(1).max(bulkLimits.files).parse(raw);
      if (parsed.length !== files.length) throw new BulkError("Cada arquivo deve possuir seu próprio cadastro.");
      const items = parsed as BulkRecord[];
      prefix = objects.prefix(module, actor, batchId);
      leaves = await Promise.all(files.map(async (file, index) => `${String(index).padStart(2, "0")}-${await fingerprint(file, items[index])}`));
      const previous = await store.existing(module, prefix);
      if (store.match(previous, leaves)) {
        res.json({ created: previous.map(({ filePath, ...row }) => row), reused: true });
        return;
      }
      await store.validate(module, items);
      const attempt = randomUUID();
      const stored = [];
      for (let index = 0; index < files.length; index++) {
        const filePath = `${prefix}${attempt}/${leaves[index]}`;
        owned.push(filePath);
        await objects.put(files[index], filePath, actor, module);
        stored.push({ ...items[index], filePath, fileName: files[index].name, fileType: files[index].mime });
      }
      databaseAttempted = true;
      const saved = await store.save(module, stored, prefix);
      await discard(saved);
      res.status(201).json({ created: saved.map(({ filePath, ...row }) => row), reused: saved.every((row) => !owned.includes(row.filePath)) });
    } catch (error) {
      // A proxy timeout may occur after the transaction commits. Reconcile rather
      // than deleting files that might already belong to saved records.
      if (databaseAttempted) {
        let confirmed: SavedRow[];
        try {
          confirmed = await store.existing(module, prefix);
        } catch {
          // Do not destroy potentially committed files when confirmation is unavailable.
          res.status(503).json({ message: "Não foi possível confirmar o salvamento. Mantenha este lote e tente novamente para evitar cadastros duplicados." });
          return;
        }
        await discard(confirmed);
        try {
          if (store.match(confirmed, leaves)) {
            res.json({ created: confirmed.map(({ filePath, ...row }) => row), reused: true });
            return;
          }
        } catch (conflict) { error = conflict; }
      } else await discard();
      const issues = error instanceof z.ZodError ? error.issues.map((issue) => ({
        index: typeof issue.path[0] === "number" ? issue.path[0] : undefined, message: issue.message,
      })) : error instanceof BulkError ? error.issues : [];
      const externalStatus = Number((error as any)?.status);
      const status = error instanceof BulkError ? error.status : error instanceof z.ZodError ? 400 :
        error instanceof multer.MulterError ? 413 :
          Number.isInteger(externalStatus) && externalStatus >= 400 && externalStatus <= 599 ? externalStatus : 500;
      const externalMessage = error instanceof Error && status !== 500 ? error.message : undefined;
      if (status === 500) console.error("Falha no cadastro em massa:", error);
      res.status(status).json({
        message: error instanceof BulkError ? error.message : error instanceof z.ZodError ? "Confira os campos obrigatórios dos arquivos." :
          externalMessage ? externalMessage :
          error instanceof multer.MulterError ? `Confira os limites: ${bulkLimits.files} arquivos, ${Math.floor(bulkLimits.fileBytes / (1024 * 1024))} MB por arquivo e ${Math.floor(bulkLimits.totalBytes / (1024 * 1024))} MB no lote.` : "Não foi possível salvar o lote. Os arquivos e dados continuam disponíveis para tentar novamente.",
        issues,
      });
    } finally { if (directory) await rm(directory, { recursive: true, force: true }); }
  };
  router.post("/:module/analyze", requireAuth, run(true));
  router.post("/:module", requireAuth, run(false));
  return router;
}
