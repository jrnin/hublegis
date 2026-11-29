import type { Express } from "express";
import multer from "multer";
import { z, ZodError } from "zod";
import {
  createSessionAgendaSchema,
  sessionAgendaPermissionsSchema,
  sessionAgendaSectionsSchema,
  sessionAgendaStatusLabels,
  sessionAgendaTransitionSchema,
  targetStatusForAgendaAction,
  updateSessionAgendaSchema,
} from "../../shared/sessionAgendas";
import { neonSql } from "../db";
import { storage } from "../storage";
import {
  requireAdmin,
  requireAuth,
  requireSessionAgendaAccess,
  requireSessionAgendaPermission,
  requireSessionAgendaTransitionPermission,
} from "../middlewares";
import {
  CloudflareR2DocumentFiles,
  DocumentR2Error,
  MAX_DOCUMENT_FILE_BYTES,
  validateDocumentUpload,
} from "../documents/r2Files";
import {
  SessionAgendaConflictError,
  SessionAgendaRepository,
} from "./repository";
import { readSessionAgendaPermissions, writeSessionAgendaPermissions } from "./permissions";
import { SessionAgendaNotifications, type AgendaNotificationSql } from "./notifications";

const repository = new SessionAgendaRepository((query, params) => neonSql(query, params));
const publicAgendaStatuses = new Set(["publicada", "execucao", "concluida", "arquivada", "cancelada"]);
const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOCUMENT_FILE_BYTES, files: 1, fields: 3 },
}).single("file");

function actorId(req: any) {
  const id = String(req.userId ?? req.authorizedUser?.id ?? "");
  if (!id) throw new Error("Não foi possível identificar o usuário autenticado.");
  return id;
}

function agendaId(value: string) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new z.ZodError([]);
  return id;
}

function jsonArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === "string") {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed as T[];
  }
  throw new Error("O banco retornou dados públicos da pauta inválidos.");
}

function isPublicAgenda(record: any) {
  return Boolean(record?.agenda && publicAgendaStatuses.has(record.agenda.status) && record.publishedDocument);
}

type PublicAgendaRouteDependencies = {
  repository?: Pick<SessionAgendaRepository, "list" | "getByEvent">;
  sql?: (query: string, params?: unknown[]) => Promise<any[]>;
  notificationSql?: AgendaNotificationSql;
  notifications?: Pick<SessionAgendaNotifications, "listForUser" | "markRead" | "markAllRead" | "remove" | "clearForUser" | "dispatchDue">;
};

const agendaNotifications = new SessionAgendaNotifications((query, params) => neonSql(query, params));

async function assertReferences(sections: z.infer<typeof sessionAgendaSectionsSchema>) {
  const activityIds = Array.from(new Set(sections.flatMap(section =>
    section.items.flatMap(item => item.activityId ? [item.activityId] : []),
  )));
  const documentIds = Array.from(new Set(sections.flatMap(section =>
    section.items.flatMap(item => item.documentId ? [item.documentId] : []),
  )));
  const rows = await neonSql(`
    SELECT
      (SELECT count(*)::integer FROM legislative_activities
        WHERE id IN (SELECT value::integer FROM jsonb_array_elements_text($1::jsonb))) AS activities,
      (SELECT count(*)::integer FROM documents
        WHERE id IN (SELECT value::integer FROM jsonb_array_elements_text($2::jsonb))) AS documents
  `, [JSON.stringify(activityIds), JSON.stringify(documentIds)]);
  if (Number(rows[0]?.activities) !== activityIds.length) {
    throw new z.ZodError([{
      code: z.ZodIssueCode.custom,
      message: "Uma das matérias selecionadas não está mais disponível.",
      path: ["sections"],
    }]);
  }
  if (Number(rows[0]?.documents) !== documentIds.length) {
    throw new z.ZodError([{
      code: z.ZodIssueCode.custom,
      message: "Uma das versões documentais selecionadas não está mais disponível.",
      path: ["sections"],
    }]);
  }
}

function sendRouteError(res: any, error: unknown) {
  if (error instanceof ZodError) return res.status(400).json({ message: error.issues[0]?.message || "Dados inválidos." });
  if (error instanceof SessionAgendaConflictError || (error as any)?.code === "23505") {
    return res.status(409).json({ message: error instanceof Error ? error.message : "A pauta deste evento já existe." });
  }
  if (error instanceof DocumentR2Error) return res.status(error.status).json({ message: error.message });
  console.error("Erro na Gestão de Pautas:", error);
  return res.status(500).json({ message: "Não foi possível concluir a operação da pauta." });
}

async function publishHandler(req: any, res: any, mode: "publish" | "retify") {
  try {
    const id = agendaId(req.params.id);
    const current = await repository.get(id);
    if (!current) return res.status(404).json({ message: "Pauta não encontrada." });

    const expectedRevision = Number(req.body.expectedRevision);
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision !== current.agenda.revision) {
      return res.status(409).json({ message: "A pauta mudou. Recarregue antes de publicar." });
    }
    const requiredStatus = mode === "publish" ? "revisao" : "publicada";
    if (current.agenda.status !== requiredStatus) {
      return res.status(409).json({ message: "A pauta não está no estado necessário para esta operação." });
    }
    if (!req.file) return res.status(400).json({ message: "Gere e envie o PDF institucional da pauta." });

    const justification = typeof req.body.justification === "string" ? req.body.justification.trim() : "";
    if (mode === "retify" && !justification) {
      return res.status(400).json({ message: "Informe a justificativa da retificação." });
    }
    let sections: z.infer<typeof sessionAgendaSectionsSchema> | undefined;
    if (mode === "retify") {
      try {
        sections = sessionAgendaSectionsSchema.parse(JSON.parse(String(req.body.sections ?? "[]")));
      } catch (error) {
        if (error instanceof SyntaxError) return res.status(400).json({ message: "O conteúdo da retificação está inválido." });
        throw error;
      }
    }
    await assertReferences(sections ?? sessionAgendaSectionsSchema.parse(current.agenda.sections));

    const verified = validateDocumentUpload(req.file);
    if (verified.mimeType !== "application/pdf") {
      return res.status(400).json({ message: "A pauta institucional precisa ser enviada em PDF." });
    }
    const filePath = await new CloudflareR2DocumentFiles().save(req.file.buffer, verified.mimeType);
    const result = await repository.publish(id, expectedRevision, actorId(req), {
      path: filePath,
      name: verified.fileName,
      mimeType: verified.mimeType,
    }, mode, justification, sections);
    void agendaNotifications.dispatchDue().catch(() => {
      console.error("A pauta foi publicada; o envio dos avisos continuará pela fila.");
    });
    return res.json(result);
  } catch (error) {
    return sendRouteError(res, error);
  }
}

export function registerSessionAgendaRoutes(app: Express, publicDependencies: PublicAgendaRouteDependencies = {}) {
  const publicRepository = publicDependencies.repository ?? repository;
  const publicSql = publicDependencies.sql ?? neonSql;
  const notificationSql = publicDependencies.notificationSql ?? neonSql;
  const notifications = publicDependencies.notifications ?? agendaNotifications;
  if (Object.keys(publicDependencies).length === 0 && process.env.APP_RUNTIME_MODE === "production") {
    agendaNotifications.start();
  }

  app.get("/api/session-agenda-notifications", requireAuth, async (req, res) => {
    try {
      res.json(await notifications.listForUser(actorId(req)));
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.post("/api/session-agenda-notifications/read-all", requireAuth, async (req: any, res) => {
    try {
      const rows = await notificationSql(`
        WITH changed AS (
          UPDATE session_agenda_notifications SET read_at = now()
          WHERE recipient_user_id = $1::varchar AND read_at IS NULL
          RETURNING id
        )
        SELECT jsonb_build_object('updated', (SELECT count(*)::integer FROM changed)) AS result
      `, [actorId(req)]);
      res.json(rows[0]?.result ?? { updated: 0 });
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.post("/api/session-agenda-notifications/:id/read", requireAuth, async (req: any, res) => {
    try {
      const id = agendaId(req.params.id);
      if (!await notifications.markRead(actorId(req), id)) return res.status(404).json({ message: "Notificação não encontrada." });
      res.json({ updated: true });
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.delete("/api/session-agenda-notifications/:id", requireAuth, async (req: any, res) => {
    try {
      const id = agendaId(req.params.id);
      if (!await notifications.remove(actorId(req), id)) return res.status(404).json({ message: "Notificação não encontrada." });
      res.json({ deleted: true });
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.delete("/api/session-agenda-notifications", requireAuth, async (req: any, res) => {
    try {
      const rows = await notificationSql(`
        WITH changed AS (
          DELETE FROM session_agenda_notifications WHERE recipient_user_id = $1::varchar
          RETURNING id
        )
        SELECT jsonb_build_object('deleted', (SELECT count(*)::integer FROM changed)) AS result
      `, [actorId(req)]);
      res.json(rows[0]?.result ?? { deleted: 0 });
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.get("/api/public/session-agendas", async (_req, res) => {
    try {
      const records = await publicRepository.list();
      res.json(records.filter(isPublicAgenda).map((record: any) => ({
        id: record.agenda.id,
        eventId: record.event.id,
        status: record.agenda.status,
        statusLabel: sessionAgendaStatusLabels[record.agenda.status as keyof typeof sessionAgendaStatusLabels],
        retified: Boolean(record.publishedDocument.parentDocumentId),
      })));
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.get("/api/public/events/:eventId/agenda", async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      if (!Number.isSafeInteger(eventId) || eventId < 1) {
        return res.status(400).json({ message: "ID do evento inválido." });
      }
      const record = await publicRepository.getByEvent(eventId);
      if (!isPublicAgenda(record)) return res.json(null);

      const sections = record.agenda.sections as z.infer<typeof sessionAgendaSectionsSchema>;
      const activityIds = Array.from(new Set(sections.flatMap(section =>
        section.items.flatMap(item => item.activityId ? [item.activityId] : []),
      )));
      const documentIds = Array.from(new Set(sections.flatMap(section =>
        section.items.flatMap(item => item.documentId ? [item.documentId] : []),
      )));
      const references = await publicSql(`
        SELECT
          COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'id', a.id, 'activityNumber', a.activity_number, 'activityType', a.activity_type,
              'description', a.description
            ))
            FROM legislative_activities a
            WHERE a.id IN (SELECT value::integer FROM jsonb_array_elements_text($1::jsonb))
          ), '[]'::jsonb) AS activities,
          COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'id', d.id, 'documentNumber', d.document_number, 'documentType', d.document_type,
              'documentDate', d.document_date::text, 'description', d.description
            ))
            FROM documents d
            WHERE d.id IN (SELECT value::integer FROM jsonb_array_elements_text($2::jsonb))
          ), '[]'::jsonb) AS documents
      `, [JSON.stringify(activityIds), JSON.stringify(documentIds)]);
      const activities = new Map(jsonArray<any>(references[0]?.activities).map(item => [Number(item.id), item]));
      const documents = new Map(jsonArray<any>(references[0]?.documents).map(item => [Number(item.id), item]));
      const currentDocument = record.publishedDocument;

      res.json({
        id: record.agenda.id,
        eventId: record.agenda.eventId,
        status: record.agenda.status,
        statusLabel: sessionAgendaStatusLabels[record.agenda.status as keyof typeof sessionAgendaStatusLabels],
        retified: Boolean(currentDocument.parentDocumentId),
        cancelled: record.agenda.status === "cancelada",
        publishedDocument: {
          id: currentDocument.id,
          fileName: currentDocument.fileName,
          status: currentDocument.status,
          downloadUrl: `/api/public/document-download/${currentDocument.id}`,
        },
        sections: sections.map(section => ({
          id: section.id,
          title: section.title,
          items: section.items.map(item => ({
            ...item,
            activity: item.activityId ? activities.get(item.activityId) ?? null : null,
            document: item.documentId ? documents.get(item.documentId) ?? null : null,
          })),
        })),
      });
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.get("/api/session-agendas/options", requireAuth, requireSessionAgendaAccess, async (req: any, res) => {
    try {
      const [events, activities, documentRows, permissions] = await Promise.all([
        storage.getAllEvents(),
        storage.getAllLegislativeActivities(),
        neonSql(`
          SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'id', id, 'documentNumber', document_number, 'documentType', document_type,
            'category', category, 'documentDate', document_date::text, 'authorType', author_type,
            'description', description, 'status', status, 'eventId', event_id,
            'parentDocumentId', parent_document_id,
            'fileName', file_name, 'hasFile', (file_path IS NOT NULL AND file_name IS NOT NULL)
          ) ORDER BY document_date DESC, id DESC), '[]'::jsonb) AS records
          FROM documents
        `),
        readSessionAgendaPermissions(),
      ]);
      const rawDocuments = documentRows[0]?.records;
      const documents = typeof rawDocuments === "string" ? JSON.parse(rawDocuments) : rawDocuments;
      if (!Array.isArray(documents)) throw new Error("O banco retornou uma lista documental inválida.");
      res.json({
        events,
        activities: activities.map((activity) => ({
          id: activity.id,
          activityNumber: activity.activityNumber,
          activityType: activity.activityType,
          exercise: activity.exercicio,
          date: activity.activityDate,
          situation: activity.situacao,
          description: activity.description,
          fileName: activity.fileName,
          hasFile: Boolean(activity.filePath && activity.fileName),
          authors: (activity.authors ?? []).map((author) => author.name),
        })),
        documents,
        permissions,
        currentUserRole: req.authorizedUser.role,
        canManagePermissions: req.authorizedUser.role === "admin",
      });
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.get("/api/session-agendas", requireAuth, requireSessionAgendaAccess, async (_req, res) => {
    try { res.json(await repository.list()); }
    catch (error) { sendRouteError(res, error); }
  });

  app.get("/api/session-agendas/:id/history", requireAuth, requireSessionAgendaAccess, async (req, res) => {
    try {
      const id = agendaId(req.params.id);
      const agenda = await repository.get(id);
      if (!agenda) return res.status(404).json({ message: "Pauta não encontrada." });
      res.json(await repository.history(id));
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.put("/api/session-agendas/permissions", requireAdmin, async (req: any, res) => {
    try {
      const permissions = sessionAgendaPermissionsSchema.parse(req.body);
      res.json(await writeSessionAgendaPermissions(permissions, actorId(req)));
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.get("/api/session-agendas/:id", requireAuth, requireSessionAgendaAccess, async (req, res) => {
    try {
      const agenda = await repository.get(agendaId(req.params.id));
      if (!agenda) return res.status(404).json({ message: "Pauta não encontrada." });
      res.json(agenda);
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.post("/api/session-agendas", requireAuth, requireSessionAgendaPermission("prepareRoles"), async (req: any, res) => {
    try {
      const input = createSessionAgendaSchema.parse(req.body);
      if (!await storage.getEvent(input.eventId)) return res.status(404).json({ message: "Evento não encontrado." });
      const result = await repository.create(input.eventId, actorId(req));
      res.status(201).json(result);
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.put("/api/session-agendas/:id", requireAuth, requireSessionAgendaPermission("prepareRoles"), async (req: any, res) => {
    try {
      const id = agendaId(req.params.id);
      const input = updateSessionAgendaSchema.parse(req.body);
      const current = await repository.get(id);
      if (!current) return res.status(404).json({ message: "Pauta não encontrada." });
      await assertReferences(input.sections);
      res.json(await repository.save(id, input.expectedRevision, input.sections, actorId(req)));
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.post("/api/session-agendas/:id/transition", requireAuth, requireSessionAgendaTransitionPermission, async (req: any, res) => {
    try {
      const id = agendaId(req.params.id);
      const input = sessionAgendaTransitionSchema.parse(req.body);
      const current = await repository.get(id);
      if (!current) return res.status(404).json({ message: "Pauta não encontrada." });
      const nextStatus = targetStatusForAgendaAction(current.agenda.status, input.action);
      if (!nextStatus) return res.status(409).json({ message: "Esta mudança não é permitida para o estado atual da pauta." });
      res.json(await repository.transition(
        id, input.expectedRevision, current.agenda.status, nextStatus,
        input.action, input.justification, actorId(req),
      ));
    } catch (error) {
      sendRouteError(res, error);
    }
  });

  app.post("/api/session-agendas/:id/publish", requireAuth, requireSessionAgendaPermission("publishRoles"), (req: any, res, next) => {
    uploadPdf(req, res, (error) => {
      if (error) return res.status(400).json({ message: error.code === "LIMIT_FILE_SIZE" ? "O PDF deve ter no máximo 20 MB." : "Não foi possível ler o PDF enviado." });
      next();
    });
  }, (req: any, res) => { void publishHandler(req, res, "publish"); });

  app.post("/api/session-agendas/:id/retify", requireAuth, requireSessionAgendaPermission("publishRoles"), (req: any, res, next) => {
    uploadPdf(req, res, (error) => {
      if (error) return res.status(400).json({ message: error.code === "LIMIT_FILE_SIZE" ? "O PDF deve ter no máximo 20 MB." : "Não foi possível ler o PDF enviado." });
      next();
    });
  }, (req: any, res) => { void publishHandler(req, res, "retify"); });
}
