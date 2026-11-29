import type { Express, RequestHandler } from "express";
import multer from "multer";
import { z, ZodError } from "zod";
import { sessionReportSnapshotSchema } from "../../shared/sessionReports";
import { requireSessionAgendaAccess } from "../middlewares";
import { CloudflareR2DocumentFiles, DocumentR2Error, MAX_DOCUMENT_FILE_BYTES, validateDocumentUpload } from "../documents/r2Files";
import { neonSql } from "../db";
import { stableJson, SessionReportConflictError } from "./domain";
import { SessionReportRepository } from "./repository";
import { registerSessionMinutesRoutes } from "./minutesRoutes";
import { registerSessionAiRoutes } from "./aiRoutes";

const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOCUMENT_FILE_BYTES, files: 1, fields: 2 },
}).single("file");

function parsePositiveId(value: unknown) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function sendError(response: any, error: unknown) {
  if (error instanceof ZodError) {
    return response.status(400).json({ message: error.issues[0]?.message ?? "Dados inválidos." });
  }
  if (error instanceof SessionReportConflictError) {
    return response.status(409).json({ message: error.message });
  }
  if (error instanceof DocumentR2Error) {
    return response.status(error.status).json({ message: error.message });
  }
  console.error("Falha em Atas e Relatórios:", error);
  return response.status(500).json({ message: "Não foi possível concluir a operação de atas e relatórios." });
}

export function registerSessionReportRoutes(app: Express, requireAuth: RequestHandler) {
  registerSessionMinutesRoutes(app,requireAuth);
  registerSessionAiRoutes(app,requireAuth);
  const repository = new SessionReportRepository(neonSql as any);
  const files = new CloudflareR2DocumentFiles();

  app.get("/api/session-reports", requireAuth, requireSessionAgendaAccess, async (_request, response) => {
    try {
      response.json(await repository.list());
    } catch (error) {
      sendError(response, error);
    }
  });

  app.post("/api/session-reports/:eventId/generate", requireAuth, requireSessionAgendaAccess, (request, response, next) => {
    uploadPdf(request, response, (error) => {
      if (error) {
        const message = error.code === "LIMIT_FILE_SIZE"
          ? "O PDF deve ter no máximo 20 MB."
          : "Não foi possível ler o PDF enviado.";
        return response.status(400).json({ message });
      }
      next();
    });
  }, async (request: any, response) => {
    try {
      const eventId = parsePositiveId(request.params.eventId);
      if (!eventId) return response.status(400).json({ message: "ID da sessão inválido." });
      const expectedVersion = parsePositiveId(request.body?.expectedVersion);
      if (!expectedVersion) return response.status(400).json({ message: "Versão do relatório inválida." });
      if (!request.file) return response.status(400).json({ message: "Gere e envie o PDF institucional da sessão." });
      const actorId = String(request.userId ?? request.authorizedUser?.id ?? "");
      if (!actorId) return response.status(401).json({ message: "Não foi possível identificar a conta autorizada." });

      const submittedSnapshot = sessionReportSnapshotSchema.parse(JSON.parse(String(request.body.snapshot ?? "")));
      if (submittedSnapshot.event.id !== eventId) {
        return response.status(400).json({ message: "O PDF não corresponde à sessão selecionada." });
      }
      const current = await repository.getSession(eventId);
      if (!current) {
        return response.status(404).json({ message: "A sessão não está encerrada ou não tem pauta institucional publicada." });
      }
      if (stableJson(current.snapshot) !== stableJson(submittedSnapshot)) {
        return response.status(409).json({ message: "Os registros da sessão mudaram. Atualize os dados antes de gerar a ata." });
      }
      if (await repository.nextVersion(eventId) !== expectedVersion) {
        return response.status(409).json({ message: "O histórico recebeu uma nova versão. Atualize a página e tente novamente." });
      }
      const verified = validateDocumentUpload(request.file);
      if (verified.mimeType !== "application/pdf") {
        return response.status(400).json({ message: "O documento institucional precisa estar em PDF." });
      }

      const fileName = `ata-sessao-${current.snapshot.event.eventNumber}-v${expectedVersion}.pdf`;
      const filePath = await files.save(request.file.buffer, verified.mimeType);
      const report = await repository.createVersion({
        eventId,
        expectedVersion,
        snapshot: current.snapshot,
        filePath,
        fileName,
        actorId,
      });
      return response.status(201).json(report);
    } catch (error) {
      if (error instanceof SyntaxError) {
        return response.status(400).json({ message: "O conteúdo do relatório enviado está inválido." });
      }
      return sendError(response, error);
    }
  });

  app.get("/api/session-reports/:eventId/versions/:version/pdf", requireAuth, requireSessionAgendaAccess, async (request: any, response) => {
    try {
      const eventId = parsePositiveId(request.params.eventId);
      const version = parsePositiveId(request.params.version);
      if (!eventId || !version) return response.status(400).json({ message: "Identificação da versão inválida." });
      const record = await repository.getVersion(eventId, version);
      if (!record) return response.status(404).json({ message: "Versão do relatório não encontrada." });

      const bytes = await files.open(String(record.filePath));
      const fileName = String(record.fileName).replace(/[\u0000-\u001f\u007f"]/g, "_").slice(0, 180);
      response.setHeader("Content-Type", "application/pdf");
      response.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(fileName)}"`);
      response.setHeader("Content-Length", String(bytes.length));
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Cache-Control", "private, no-store");
      return response.send(bytes);
    } catch (error) {
      return sendError(response, error);
    }
  });
}
