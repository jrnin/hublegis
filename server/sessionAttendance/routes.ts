import type { Express, RequestHandler } from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import {
  sessionAttendanceCallSchema,
  sessionAttendanceCorrectionSchema,
  sessionAttendanceDecisionSchema,
  sessionAttendanceJustificationSchema,
  sessionAttendanceMovementSchema,
  sessionAttendanceQuorumSchema,
} from "../../shared/sessionAttendance";
import { CloudflareR2DocumentFiles, DocumentR2Error, MAX_DOCUMENT_FILE_BYTES } from "../documents/r2Files";
import { neonSql } from "../db";
import type { SessionPanelActor } from "../sessionCouncilorPanel/repository";
import { SessionAttendanceAccessError, SessionAttendanceConflictError, SessionAttendanceRepository } from "./repository";

const uploadPrivateAttachment = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOCUMENT_FILE_BYTES, files: 1, fields: 4 },
}).single("file");

function actorFromRequest(request: any): SessionPanelActor {
  const user = request.authorizedUser;
  const legislatureId = user?.legislatureId == null ? null : Number(user.legislatureId);
  return {
    id: String(user?.id ?? ""),
    role: String(user?.role ?? ""),
    isActive: user?.isActive === true,
    legislatureId: Number.isSafeInteger(legislatureId) ? legislatureId : null,
  };
}

function parseId(value: unknown) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function validatePrivateAttachment(file: Express.Multer.File) {
  const fileName = file.originalname.split(/[\\/]/).pop()
    ?.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180) ?? "";
  const extension = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();
  const valid = extension === ".pdf" && file.buffer.subarray(0, 5).toString() === "%PDF-" ||
    extension === ".png" && file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    [".jpg", ".jpeg"].includes(extension) && file.buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  if (!file.buffer.length || !valid) {
    throw new DocumentR2Error(400, "Anexe um PDF, JPG ou PNG válido.");
  }
  const mimeType = extension === ".pdf" ? "application/pdf" : extension === ".png" ? "image/png" : "image/jpeg";
  return { fileName: fileName || "anexo", mimeType };
}

function sendError(response: any, error: unknown) {
  if ((error as any)?.code === "LIMIT_FILE_SIZE") {
    return response.status(400).json({ message: "O anexo pode ter no máximo 20 MB." });
  }
  if (error instanceof ZodError) {
    return response.status(400).json({ message: error.issues[0]?.message ?? "Dados inválidos." });
  }
  if (error instanceof SessionAttendanceAccessError) {
    return response.status(error.status).json({ message: error.message });
  }
  if (error instanceof SessionAttendanceConflictError) {
    return response.status(409).json({ message: error.message });
  }
  if (error instanceof DocumentR2Error) {
    return response.status(error.status).json({ message: error.message });
  }
  console.error("Falha na Gestão de Presença:", error);
  return response.status(500).json({ message: "Não foi possível concluir a operação de presença." });
}

export function registerSessionAttendanceRoutes(app: Express, requireAuth: RequestHandler) {
  const repository = new SessionAttendanceRepository(neonSql as any);
  const files = new CloudflareR2DocumentFiles();

  app.get("/api/session-attendance/sessions", requireAuth, async (request: any, response) => {
    try {
      response.json(await repository.sessions(actorFromRequest(request)));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.get("/api/session-attendance/events/:eventId", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      response.json(await repository.control(eventId, actorFromRequest(request)));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.put("/api/session-attendance/events/:eventId/quorum", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      const input = sessionAttendanceQuorumSchema.parse(request.body);
      response.json(await repository.configureQuorum(eventId, actorFromRequest(request), input));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.post("/api/session-attendance/events/:eventId/calls", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      const input = sessionAttendanceCallSchema.parse(request.body);
      response.status(201).json(await repository.openCall(eventId, actorFromRequest(request), input.callType));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.post("/api/session-attendance/events/:eventId/calls/close", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      response.json(await repository.closeCall(eventId, actorFromRequest(request)));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.post("/api/session-attendance/events/:eventId/confirm", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      const actor = actorFromRequest(request);
      response.status(201).json(await repository.appendMovement(eventId, actor, {
        userId: actor.id,
        movementType: "present",
        source: "self",
      }));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.post("/api/session-attendance/events/:eventId/movements", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      const input = sessionAttendanceMovementSchema.parse(request.body);
      response.status(201).json(await repository.appendMovement(eventId, actorFromRequest(request), input));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.post("/api/session-attendance/events/:eventId/movements/:movementId/correct", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      const input = sessionAttendanceCorrectionSchema.parse(request.body);
      response.status(201).json(await repository.appendMovement(eventId, actorFromRequest(request), {
        ...input,
        source: "operator",
        correctionOf: String(request.params.movementId),
      }));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.post("/api/session-attendance/justifications", requireAuth, (request: any, response: any, next: any) => {
    uploadPrivateAttachment(request, response, async (uploadError: unknown) => {
      if (uploadError) return sendError(response, uploadError);
      try {
        const body = {
          eventId: Number(request.body.eventId),
          reason: request.body.reason,
          ...(request.body.deadlineAt ? { deadlineAt: request.body.deadlineAt } : {}),
        };
        const input = sessionAttendanceJustificationSchema.parse(body);
        let filePath: string | undefined;
        let fileName: string | undefined;
        let fileType: string | undefined;
        if (request.file) {
          const validated = validatePrivateAttachment(request.file);
          filePath = await files.save(request.file.buffer, validated.mimeType);
          fileName = validated.fileName;
          fileType = validated.mimeType;
        }
        response.status(201).json(await repository.submitJustification({
          id: randomUUID(),
          ...input,
          userId: actorFromRequest(request).id,
          filePath,
          fileName,
          fileType,
        }));
      } catch (error) {
        sendError(response, error);
      }
    });
  });

  app.post("/api/session-attendance/events/:eventId/justifications/:justificationId/decision", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      const input = sessionAttendanceDecisionSchema.parse(request.body);
      response.json(await repository.decideJustification(
        eventId,
        String(request.params.justificationId),
        actorFromRequest(request),
        input.decision,
        input.reason,
      ));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.get("/api/session-attendance/events/:eventId/justifications/:justificationId/file", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      const file = await repository.attachment(eventId, String(request.params.justificationId), actorFromRequest(request));
      const bytes = await files.open(String(file.filePath));
      const fileName = String(file.fileName ?? "justificativa").replace(/[\u0000-\u001f\u007f"]/g, "_").slice(0, 180);
      response.setHeader("Content-Type", file.fileType || "application/octet-stream");
      response.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(fileName)}"`);
      response.setHeader("Content-Length", String(bytes.length));
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Cache-Control", "private, no-store");
      return response.send(bytes);
    } catch (error) {
      sendError(response, error);
    }
  });

  app.get("/api/session-attendance/events/:eventId/operators/candidates", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      response.json(await repository.operatorCandidates(eventId, actorFromRequest(request)));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.put("/api/session-attendance/events/:eventId/operators/:userId", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      await repository.grantOperator(eventId, String(request.params.userId), actorFromRequest(request), true);
      response.status(204).end();
    } catch (error) {
      sendError(response, error);
    }
  });

  app.delete("/api/session-attendance/events/:eventId/operators/:userId", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      await repository.grantOperator(eventId, String(request.params.userId), actorFromRequest(request), false);
      response.status(204).end();
    } catch (error) {
      sendError(response, error);
    }
  });

  app.get("/api/session-attendance/report", requireAuth, async (request: any, response) => {
    const positive = (value: unknown) => {
      const number = Number(value);
      return Number.isSafeInteger(number) && number > 0 ? number : undefined;
    };
    try {
      response.json(await repository.report(actorFromRequest(request), {
        eventId: positive(request.query.eventId),
        userId: request.query.userId ? String(request.query.userId) : undefined,
        party: request.query.party ? String(request.query.party) : undefined,
        startDate: request.query.startDate ? String(request.query.startDate) : undefined,
        endDate: request.query.endDate ? String(request.query.endDate) : undefined,
        legislatureId: positive(request.query.legislatureId),
      }));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.get("/api/session-attendance/report/options", requireAuth, async (request: any, response) => {
    try {
      response.json(await repository.reportOptions(actorFromRequest(request)));
    } catch (error) {
      sendError(response, error);
    }
  });
}
