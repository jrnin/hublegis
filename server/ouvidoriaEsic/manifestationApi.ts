import { Router, type Request, type RequestHandler, type Response } from "express";
import { z } from "zod";
import { manifestationStateCodes } from "@shared/manifestationWorkflow";
import { ManifestationStoreError } from "./errors";
import {
  generateAccessKey,
  hashAccessKey,
  canManageModuleConfiguration,
  type ManifestationAccessContext,
} from "./domain";
import type { ManifestationStatusChangedNotice } from "./notifications";
import { streamAttachment } from "./attachmentHttp";
import { createStaffCollaborationRouter } from "./staffCollaborationHttp";
import type { PublicSql } from "./publicRepository";
import type { PublicAttachmentStorage } from "./publicAttachmentStorage";

const domainSchema = z.enum(["OUVIDORIA", "ESIC"]);
const uuidSchema = z.string().uuid();

const identitySchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(254).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional(),
}).strict();

const createSchema = z.object({
  domain: domainSchema,
  manifestationTypeId: uuidSchema,
  subjectId: uuidSchema.nullable().optional(),
  categoryId: uuidSchema.nullable().optional(),
  unitId: uuidSchema.nullable().optional(),
  title: z.string().trim().min(4).max(200),
  description: z.string().trim().min(10).max(10000),
  isAnonymous: z.boolean().default(false),
  identity: identitySchema.optional(),
}).strict();

const trackingSchema = z.object({
  protocol: z.string().trim().min(6).max(40).regex(/^[A-Z0-9-]+$/i).transform((value) => value.toUpperCase()),
  accessKey: z.string().min(40).max(100),
}).strict();

const transitionSchema = z.object({
  toState: z.enum(manifestationStateCodes),
  internalNote: z.string().trim().max(5000).optional(),
  publicNote: z.string().trim().max(5000).optional(),
}).strict();

const extensionSchema = z.object({
  days: z.number().int().min(1).max(3650),
  reason: z.string().trim().min(1, "Informe a justificativa da prorrogação.").max(5000),
}).strict();

export type ManifestationSubmission = z.infer<typeof createSchema>;
export type ManifestationStaffContext = ManifestationAccessContext & { userId: string };

export interface ManifestationStaffStore {
  listStaffManifestations(context: ManifestationStaffContext): Promise<unknown>;
  getStaffManifestation(id: string, context: ManifestationStaffContext): Promise<unknown | undefined>;
  getStaffAttachment(manifestationId: string, attachmentId: string, context: ManifestationStaffContext): Promise<{
    id: string; originalName: string; verifiedMimeType: string; byteLength: number; privateObjectKey: string;
  } | undefined>;
  extendManifestationDeadline(
    id: string,
    context: ManifestationStaffContext,
    extension: z.infer<typeof extensionSchema>,
    now: Date,
  ): Promise<unknown | undefined>;
  transitionManifestation(
    id: string,
    context: ManifestationStaffContext,
    transition: z.infer<typeof transitionSchema>,
    now: Date,
  ): Promise<unknown | undefined>;
  deleteManifestation(
    id: string,
    context: ManifestationStaffContext,
    reason: string,
    now: Date,
  ): Promise<void>;
}

export interface ManifestationStore extends ManifestationStaffStore {
  getPortalOptions(): Promise<unknown>;
  createManifestation(
    submission: ManifestationSubmission,
    accessKeyHash: string,
    now: Date,
  ): Promise<{
    protocol: string;
    domain: "OUVIDORIA" | "ESIC";
    state: string;
    legalDueAt: Date | null;
    currentDueAt: Date | null;
  }>;
  trackManifestation(protocol: string, accessKeyHash: string): Promise<unknown | undefined>;
}

type StaffContextResolver = (req: Request) => Promise<ManifestationStaffContext | undefined>;

function createStaffRouter(
  store: ManifestationStaffStore,
  staffMiddlewares: RequestHandler[],
  resolveStaffContext: StaffContextResolver,
  openPrivateAttachment?: (input: { manifestationId: string; attachmentId: string; privateObjectKey: string }) => Promise<AsyncIterable<Uint8Array>>,
  notifyStatusChanged?: (notice: ManifestationStatusChangedNotice) => Promise<boolean>,
  collaboration?: { sql: PublicSql; storage: PublicAttachmentStorage },
): Router {
  const staff = Router();
  staff.use(...staffMiddlewares);
  if (collaboration) staff.use(createStaffCollaborationRouter(
    collaboration.sql, collaboration.storage, store, resolveStaffContext, notifyStatusChanged,
  ));
  staff.get("/manifestations", handle(async (req, res) => {
    const context = await resolveStaffContext(req);
    if (!context) {
      res.status(403).json({ message: "Acesso restrito à equipe responsável." });
      return;
    }
    res.json(await store.listStaffManifestations(context));
  }));
  staff.get("/manifestations/:id", handle(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const context = await resolveStaffContext(req);
    if (!context) {
      res.status(403).json({ message: "Acesso restrito à equipe responsável." });
      return;
    }
    const manifestation = await store.getStaffManifestation(id, context);
    if (!manifestation) {
      res.status(404).json({ message: "Manifestação não encontrada." });
      return;
    }
    res.json(manifestation);
  }));
  staff.delete("/manifestations/:id", handle(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const { reason } = z.object({
      reason: z.string().trim().min(5).max(1000),
    }).strict().parse(req.body);
    const context = await resolveStaffContext(req);
    if (!context) {
      res.status(403).json({ message: "Acesso restrito à equipe responsável." });
      return;
    }
    if (!canManageModuleConfiguration(context.globalRole, context.roles.map((role) => role.roleName))) {
      res.status(403).json({ message: "Somente administradores da Ouvidoria podem excluir manifestações." });
      return;
    }
    await store.deleteManifestation(id, context, reason, new Date());
    res.json({ deleted: true });
  }));
  staff.get("/manifestations/:id/attachments/:attachmentId", handle(async (req, res) => {
    const manifestationId = uuidSchema.parse(req.params.id);
    const attachmentId = uuidSchema.parse(req.params.attachmentId);
    const context = await resolveStaffContext(req);
    if (!context || !openPrivateAttachment) {
      res.status(403).json({ message: "Acesso restrito à equipe responsável." });
      return;
    }
    const attachment = await store.getStaffAttachment(manifestationId, attachmentId, context);
    if (!attachment) {
      res.status(404).json({ message: "Anexo não encontrado ou sem acesso a esta unidade." });
      return;
    }
    await streamAttachment(req, res, { ...attachment, manifestationId }, openPrivateAttachment);
  }));
  staff.post("/manifestations/:id/transitions", handle(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const transition = transitionSchema.parse(req.body);
    const context = await resolveStaffContext(req);
    if (!context) {
      res.status(403).json({ message: "Acesso restrito à equipe responsável." });
      return;
    }
    const updated = await store.transitionManifestation(id, context, transition, new Date());
    if (!updated) {
      res.status(404).json({ message: "Manifestação não encontrada ou sem acesso a esta unidade." });
      return;
    }
    const notice = statusNotificationFor(updated, transition.publicNote);
    if (notice && notifyStatusChanged) {
      try {
        if (!await notifyStatusChanged(notice)) {
          console.warn("E-mail de atualização da manifestação não enviado.", {
            domain: notice.domain,
            protocol: notice.protocol,
          });
        }
      } catch {
        console.error("Falha ao enviar atualização de status da manifestação.", {
          domain: notice.domain,
          protocol: notice.protocol,
        });
      }
    }
    res.json(updated);
  }));
  staff.post("/manifestations/:id/extensions", handle(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const extension = extensionSchema.parse(req.body);
    const context = await resolveStaffContext(req);
    if (!context) {
      res.status(403).json({ message: "Acesso restrito à equipe responsável." });
      return;
    }
    const updated = await store.extendManifestationDeadline(id, context, extension, new Date());
    if (!updated) {
      res.status(404).json({ message: "Manifestação não encontrada ou sem acesso a esta unidade." });
      return;
    }
    res.json(updated);
  }));
  return staff;
}

function statusNotificationFor(
  updated: unknown,
  publicNote?: string,
): ManifestationStatusChangedNotice | undefined {
  if (!updated || typeof updated !== "object") return undefined;
  const record = updated as Record<string, unknown>;
  const identity = record.identity && typeof record.identity === "object"
    ? record.identity as Record<string, unknown>
    : undefined;
  const to = typeof identity?.email === "string" ? identity.email.trim() : "";
  const domain = record.domain;
  const protocol = typeof record.protocol === "string" ? record.protocol : "";
  const statusLabel = typeof record.stateLabel === "string"
    ? record.stateLabel
    : typeof record.state === "string" ? record.state : "";
  if (!to || (domain !== "OUVIDORIA" && domain !== "ESIC") || !protocol || !statusLabel) {
    return undefined;
  }
  const updatedAt = record.updatedAt instanceof Date || typeof record.updatedAt === "string"
    ? record.updatedAt
    : new Date();
  const note = publicNote?.trim();
  return {
    to,
    domain,
    protocol,
    typeLabel: typeof record.typeLabel === "string" ? record.typeLabel : "Manifestação",
    unitName: typeof record.unitName === "string" ? record.unitName : "Não informada",
    statusLabel,
    updatedAt,
    ...(note ? { publicNote: note } : {}),
  };
}

export function createStaffManifestationRouter(
  store: ManifestationStaffStore,
  staffMiddlewares: RequestHandler[],
  resolveStaffContext: StaffContextResolver,
  openPrivateAttachment?: (input: { manifestationId: string; attachmentId: string; privateObjectKey: string }) => Promise<AsyncIterable<Uint8Array>>,
  notifyStatusChanged?: (notice: ManifestationStatusChangedNotice) => Promise<boolean>,
  collaboration?: { sql: PublicSql; storage: PublicAttachmentStorage },
): Router {
  const router = Router();
  router.use("/staff", createStaffRouter(
    store, staffMiddlewares, resolveStaffContext, openPrivateAttachment, notifyStatusChanged, collaboration,
  ));
  return router;
}

function errorResponse(res: Response, error: unknown): void {
  if (res.headersSent) { res.destroy(); return; }
  const status = error instanceof z.ZodError
    ? 400
    : error instanceof ManifestationStoreError
      ? error.status
      : 500;
  const message = error instanceof z.ZodError
    ? error.issues[0]?.message ?? "Dados inválidos."
    : error instanceof ManifestationStoreError
      ? error.message
      : "Não foi possível concluir a operação. Tente novamente em alguns minutos.";
  if (status >= 500) console.error("Erro na API de manifestações.");
  res.status(status >= 400 && status <= 599 ? status : 500).json({ message });
}

function handle(
  operation: (req: Request, res: Response) => Promise<void>,
): RequestHandler {
  return (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    void operation(req, res).catch((error: unknown) => errorResponse(res, error));
  };
}

export function createManifestationRouter(
  store: ManifestationStore,
  staffMiddlewares: RequestHandler[],
  resolveStaffContext: StaffContextResolver,
  openPrivateAttachment?: (input: { manifestationId: string; attachmentId: string; privateObjectKey: string }) => Promise<AsyncIterable<Uint8Array>>,
  notifyStatusChanged?: (notice: ManifestationStatusChangedNotice) => Promise<boolean>,
): Router {
  const router = Router();

  router.get("/options", handle(async (_req, res) => {
    res.json(await store.getPortalOptions());
  }));

  router.post("/manifestations", handle(async (req, res) => {
    const submission = createSchema.parse(req.body);
    if (submission.isAnonymous && submission.identity) {
      res.status(400).json({ message: "Uma manifestação anônima não pode incluir dados de identificação." });
      return;
    }
    const accessKey = generateAccessKey();
    const created = await store.createManifestation(submission, hashAccessKey(accessKey), new Date());
    res.status(201).json({ ...created, accessKey });
  }));

  router.post("/track", handle(async (req, res) => {
    const { protocol, accessKey } = trackingSchema.parse(req.body);
    const result = await store.trackManifestation(protocol, hashAccessKey(accessKey));
    if (!result) {
      res.status(404).json({ message: "Protocolo ou chave de consulta inválidos." });
      return;
    }
    res.json(result);
  }));

  router.use("/staff", createStaffRouter(
    store, staffMiddlewares, resolveStaffContext, openPrivateAttachment, notifyStatusChanged,
  ));
  return router;
}