import { Router, type Request, type Response } from "express";
import multer from "multer";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { hashAccessKey } from "./domain";
import { ManifestationStoreError } from "./errors";
import { PublicRepository, publicAttachmentLimits, type PublicSql } from "./publicRepository";
import type { PublicAttachmentStorage } from "./publicAttachmentStorage";
import type { ManifestationStaffContext, ManifestationStaffStore } from "./manifestationApi";
import { responseOwner, StaffCollaboration } from "./staffCollaboration";
import type { ManifestationStatusChangedNotice } from "./notifications";

const uuid = z.string().uuid();
const claimSchema = z.object({ id: uuid, token: z.string().min(40).max(100) }).strict();
const responseSchema = z.object({
  publicNote: z.string().trim().min(1, "Escreva a resposta para o cidadão.").max(5000),
  attachments: z.array(claimSchema).max(5).default([]),
}).strict().refine((data) => new Set(data.attachments.map((a) => a.id)).size === data.attachments.length,
  "Não envie o mesmo anexo mais de uma vez.");
const forwardSchema = z.object({
  unitId: uuid, reason: z.string().trim().min(1, "Informe a justificativa do encaminhamento.").max(5000),
}).strict();

export function createStaffCollaborationRouter(
  sql: PublicSql, storage: PublicAttachmentStorage, store: ManifestationStaffStore,
  resolveContext: (req: Request) => Promise<ManifestationStaffContext | undefined>,
  notify?: (notice: ManifestationStatusChangedNotice) => Promise<boolean>,
) {
  const router = Router();
  const service = new StaffCollaboration(sql);
  const repository = new PublicRepository(sql, storage);
  const contextFor = async (req: Request) => {
    const context = await resolveContext(req);
    if (!context) throw new ManifestationStoreError("Acesso restrito à equipe responsável.", 403);
    return context;
  };
  const operation = (run: (req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response) => {
      res.set("Cache-Control", "no-store");
      void run(req, res).catch((error: unknown) => {
        if (res.headersSent) { res.destroy(); return; }
        const status = error instanceof z.ZodError ? 400 :
          error instanceof ManifestationStoreError ? error.status :
          error instanceof Error && ["FILE_SIZE", "UNSUPPORTED_FILE"].includes(error.message) ? 400 : 500;
        const message = error instanceof z.ZodError ? error.issues[0]?.message :
          error instanceof ManifestationStoreError ? error.message :
          status === 400 ? "Envie apenas PDF, JPG ou PNG, de até 5 MB por arquivo." :
          "Não foi possível concluir a operação. Tente novamente.";
        if (status === 500) console.error("Falha na colaboração de manifestações.");
        res.status(status).json({ message });
      });
    };
  router.get("/units", operation(async (req, res) => {
    await contextFor(req);
    res.json(await service.units());
  }));
  const upload = multer({ storage: multer.memoryStorage(),
    limits: { files: 5, fileSize: 5 * 1024 * 1024, fields: 0, parts: 5 } }).array("files", 5);
  // Authorization precedes buffering the multipart request.
  router.post("/manifestations/:id/response-attachments", operation(async (req, res) => {
    const id = uuid.parse(req.params.id);
    const context = await contextFor(req);
    await service.accessible(id, context);
    if (storage.isConfigured?.() !== true)
      throw new ManifestationStoreError("O armazenamento de anexos não está disponível.", 503);
    await new Promise<void>((resolve, reject) => upload(req, res, (error) =>
      error ? reject(new ManifestationStoreError("Envie até 5 arquivos, de no máximo 5 MB cada.", 400)) : resolve()));
    const files = (req.files ?? []) as Express.Multer.File[];
    if (!files.length || files.reduce((sum, f) => sum + f.size, 0) > 10 * 1024 * 1024)
      throw new ManifestationStoreError("Selecione até 5 arquivos, com tamanho total de até 10 MB.", 400);
    const staged: Array<{ id: string; token: string; name: string; mimeType: string; byteLength: number }> = [];
    try {
      for (const file of files) {
        const token = randomBytes(32).toString("base64url");
        const item = await storage.stageValidated({
          contents: file.buffer, originalName: file.originalname, declaredMimeType: file.mimetype,
          temporaryOwnerHash: responseOwner(context, id),
        }, publicAttachmentLimits);
        staged.push({ id: item.id, token, name: item.originalName,
          mimeType: item.verifiedMimeType, byteLength: item.byteLength });
        await repository.stageAttachment(item, hashAccessKey(token));
      }
    } catch (error) {
      for (const item of staged) {
        await repository.deleteStagedAttachment(item.id, hashAccessKey(item.token)).catch(() => undefined);
        await storage.discardStaged({ attachmentIds: [item.id], temporaryOwnerHash: responseOwner(context, id) }).catch(() => undefined);
      }
      throw error;
    }
    res.status(201).json({ attachments: staged });
  }));
  router.delete("/manifestations/:id/response-attachments/:attachmentId", operation(async (req, res) => {
    const id = uuid.parse(req.params.id);
    const context = await contextFor(req);
    await service.accessible(id, context);
    const claim = claimSchema.parse({ id: req.params.attachmentId, token: req.body?.token });
    const [owned] = await sql.query(`SELECT id FROM ouvidoria_manifestation_attachments
      WHERE id=$1::uuid AND state='STAGED' AND temporary_owner_hash=$2 AND upload_token_hash=$3`,
    [claim.id, responseOwner(context, id), hashAccessKey(claim.token)]);
    if (!owned || !await repository.deleteStagedAttachment(claim.id, hashAccessKey(claim.token)))
      throw new ManifestationStoreError("Anexo não encontrado.", 404);
    await storage.discardStaged({ attachmentIds: [claim.id], temporaryOwnerHash: responseOwner(context, id) });
    res.json({ removed: true });
  }));
  router.post("/manifestations/:id/responses", operation(async (req, res) => {
    const id = uuid.parse(req.params.id);
    const context = await contextFor(req);
    const response = responseSchema.parse(req.body);
    await service.respond(id, context, response.publicNote, response.attachments);
    const updated = await store.getStaffManifestation(id, context) as {
      protocol: string; domain: "OUVIDORIA" | "ESIC"; stateLabel: string;
      typeLabel: string; unitName: string;
      identity?: { email?: string; name?: string } | null;
    } | undefined;
    if (updated?.identity?.email && notify) {
      try {
        const notified = await notify({ protocol: updated.protocol, domain: updated.domain,
          statusLabel: updated.stateLabel, to: updated.identity.email,
          typeLabel: updated.typeLabel, unitName: updated.unitName,
          updatedAt: new Date(), publicNote: response.publicNote });
        if (!notified) console.warn("Resposta salva; o aviso por e-mail não foi enviado.");
      } catch { console.warn("Resposta salva; não foi possível enviar o aviso por e-mail."); }
    }
    res.json(updated ?? { message: "Resposta enviada. Atualize a fila." });
  }));
  router.post("/manifestations/:id/forward", operation(async (req, res) => {
    const id = uuid.parse(req.params.id);
    const context = await contextFor(req);
    const data = forwardSchema.parse(req.body);
    await service.forward(id, context, data.unitId, data.reason);
    res.json({ message: "Manifestação encaminhada." });
  }));
  return router;
}
