import type { Express, RequestHandler } from "express";
import multer from "multer";
import path from "node:path";
import { ZodError } from "zod";
import { neonSql } from "../db";
import { CloudflareR2DocumentFiles, DocumentR2Error } from "../documents/r2Files";
import { CloudflareR2BulkFiles, BulkR2Error } from "../bulkRecords/r2Files";
import { ObjectStorageService } from "../objectStorage";
import {
  SessionPanelActions,
} from "./actions";
import {
  SessionPanelAccessError,
  SessionPanelRepository,
  type PanelSql,
  type SessionPanelActor,
} from "./repository";
import { SessionPanelConflictError } from "./domain";
import { SessionSpeakers } from "./speakers";
import { SessionVoting } from "./voting";
import { SessionBallots } from "./ballots";
import { SessionExecution } from "./execution";
import { SessionSpeakerRecordingError, SessionSpeakerRecordings } from "./speakerRecordings";
import { CouncilorDashboardService } from "./dashboard";
import { MAX_SPEAKER_RECORDING_BYTES } from "../../shared/sessionSpeakers";
import { z } from "zod";

function getActor(request: any): SessionPanelActor {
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

function sendError(response: any, error: unknown) {
  if (error instanceof ZodError) {
    return response.status(400).json({ message: "Os dados enviados são inválidos.", issues: error.issues });
  }
  if (error instanceof SessionPanelAccessError || error instanceof SessionSpeakerRecordingError) {
    return response.status(error.status).json({ message: error.message });
  }
  if (error instanceof SessionPanelConflictError) {
    return response.status(409).json({ message: error.message });
  }
  if (error instanceof DocumentR2Error || error instanceof BulkR2Error) {
    return response.status(error.status).json({ message: error.message });
  }
  console.error("Falha no Painel do Vereador:", error);
  return response.status(500).json({ message: "Não foi possível concluir a operação do Painel do Vereador." });
}

async function sendScopedFile(request: any, response: any, file: {
  filePath: string;
  fileName: string;
  fileType: string;
}) {
  const isDownload = request.query.download === "true";
  const safeName = file.fileName.replace(/[\u0000-\u001f\u007f"]/g, "_").slice(0, 180) || "documento";
  const disposition = isDownload ? "attachment" : "inline";
  response.setHeader("Content-Type", file.fileType || "application/octet-stream");
  response.setHeader("Content-Disposition", `${disposition}; filename="${encodeURIComponent(safeName)}"`);
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Cache-Control", "private, no-store");

  if (file.filePath.startsWith("r2/")) {
    const data = /\/bulk-records\/(activity|document)\//.test(file.filePath)
      ? await new CloudflareR2BulkFiles().open(file.filePath)
      : await new CloudflareR2DocumentFiles().open(file.filePath);
    return response.send(data);
  }

  if (file.filePath.startsWith("/public-objects/")) {
    const objectStorage = new ObjectStorageService();
    const relativePath = file.filePath.replace(/^\/public-objects\//, "");
    const objectFile = await objectStorage.searchPublicObject(relativePath);
    if (!objectFile) return response.status(404).json({ message: "Arquivo não encontrado." });
    await objectStorage.downloadObject(objectFile, response);
    return;
  }

  if (file.filePath.startsWith("/objects/")) {
    const objectStorage = new ObjectStorageService();
    const objectFile = await objectStorage.getObjectEntityFile(file.filePath);
    await objectStorage.downloadObject(objectFile, response);
    return;
  }

  const uploadsRoot = `${process.cwd().replace(/\/+$/, "")}/uploads/`;
  const absolutePath = file.filePath.startsWith("/")
    ? file.filePath
    : `${process.cwd()}/${file.filePath}`;
  const resolvedPath = path.resolve(absolutePath);
  const resolvedRoot = path.resolve(uploadsRoot);
  if (!resolvedPath.startsWith(`${resolvedRoot}/`)) {
    return response.status(404).json({ message: "O arquivo local não está disponível." });
  }
  return response.sendFile(resolvedPath, (error: unknown) => {
    if (error && !response.headersSent) response.status(404).json({ message: "Arquivo não encontrado." });
  });
}

export function registerSessionCouncilorPanelRoutes(
  app: Express,
  requireAuth: RequestHandler,
  sql: PanelSql = neonSql as any,
) {
  const repository = new SessionPanelRepository(sql);
  const actions = new SessionPanelActions(sql, repository);
  const speakers = new SessionSpeakers(sql, repository);
  const speakerRecordings = new SessionSpeakerRecordings(sql, repository);
  const speakerRecordingUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_SPEAKER_RECORDING_BYTES, files: 1, fields: 0 },
  }).single("file");
  const voting = new SessionVoting(sql, repository);
  const ballots = new SessionBallots(sql, repository);
  const execution = new SessionExecution(sql, repository);
  const dashboard = new CouncilorDashboardService(sql);
  app.get("/api/councilor-panel/control/command-center/sessions", requireAuth, async (request: any, response) => {
    response.setHeader("Cache-Control", "private, no-store");
    try { response.json(await execution.sessions(getActor(request))); }
    catch (error) { sendError(response, error); }
  });
  app.get("/api/councilor-panel/control/events/:eventId/execution", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    response.setHeader("Cache-Control", "private, no-store");
    try { response.json(await execution.snapshot(eventId, getActor(request))); }
    catch (error) { sendError(response, error); }
  });
  app.post("/api/councilor-panel/control/events/:eventId/execution", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try { response.json(await execution.command(eventId, getActor(request), request.body)); }
    catch (error) { sendError(response, error); }
  });
  app.get("/api/session-voting/sessions", requireAuth, async (request: any, response) => {
    response.setHeader("Cache-Control", "private, no-store");
    try { response.json(await repository.controlSessions(getActor(request), true)); }
    catch (error) { sendError(response, error); }
  });
  app.get("/api/session-voting/events/:eventId", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    response.setHeader("Cache-Control", "private, no-store");
    try { response.json(await ballots.snapshot(eventId, getActor(request))); }
    catch (error) { sendError(response, error); }
  });
  app.post("/api/session-voting/events/:eventId/commands", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      await voting.command(eventId, getActor(request), request.body);
      response.json(await ballots.snapshot(eventId, getActor(request)));
    }
    catch (error) { sendError(response, error); }
  });
  app.get("/api/session-voting/events/:eventId/rounds/:roundId", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    response.setHeader("Cache-Control", "private, no-store");
    try {
      const roundId = z.string().uuid().parse(request.params.roundId);
      const result = await ballots.snapshot(eventId, getActor(request), roundId);
      if (!result.round) return response.status(404).json({ message: "Rodada não vinculada a esta sessão." });
      response.json(result.round);
    } catch (error) { sendError(response, error); }
  });
  app.post("/api/session-voting/events/:eventId/next-item", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      const { expectedRevision } = z.object({ expectedRevision: z.number().int().nonnegative() }).parse(request.body);
      const actor = getActor(request);
      const snapshot = await ballots.snapshot(eventId, actor);
      if (snapshot.revision !== expectedRevision) throw new SessionPanelConflictError("A sessão mudou. Atualize antes de continuar.");
      if (snapshot.currentItemId && !["proclaimed", "withdrawn", "postponed", "annulled"].includes(snapshot.state.phase)) {
        throw new SessionPanelConflictError("Conclua ou justifique a retirada/adiamento da matéria atual.");
      }
      const currentIndex = snapshot.queue.findIndex((i) => i.id === snapshot.currentItemId);
      const next = snapshot.queue.slice(currentIndex + 1).find((i) => i.phase === "waiting");
      if (!next) throw new SessionPanelConflictError("Não há outra matéria aguardando votação.");
      await actions.executeControl(eventId, actor, { action: "select_item", itemId: next.id, expectedRevision });
      response.json(await ballots.snapshot(eventId, actor));
    } catch (error) { sendError(response, error); }
  });
  app.post("/api/session-voting/events/:eventId/manual-votes", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try { response.json(await ballots.submit(eventId, getActor(request), request.body, "manual")); }
    catch (error) { sendError(response, error); }
  });
  app.patch("/api/councilor-panel/events/:eventId/votes", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try { response.json(await ballots.submit(eventId, getActor(request), request.body, "correction")); }
    catch (error) { sendError(response, error); }
  });
  const votingFile: any = async (request: any, response: any) => {
    const eventId = parseId(request.params.eventId), fileId = parseId(request.params.fileId);
    if (!eventId || !fileId || !["activity", "document"].includes(request.params.kind)) return response.status(400).json({ message: "Arquivo inválido." });
    try {
      const roundId = request.params.roundId ? z.string().uuid().parse(request.params.roundId) : undefined;
      const source = await ballots.fileSource(eventId, getActor(request), request.params.kind, fileId, roundId);
      response.setHeader("Cache-Control", "private, no-store");
      await sendScopedFile(request, response, source);
    } catch (error) { sendError(response, error); }
  };
  app.get("/api/session-voting/events/:eventId/files/:kind/:fileId", requireAuth, votingFile);
  app.get("/api/session-voting/events/:eventId/rounds/:roundId/files/:kind/:fileId", requireAuth, votingFile);

  app.get("/api/session-speakers/sessions", requireAuth, async (request: any, response) => {
    response.setHeader("Cache-Control", "private, no-store");
    try { response.json(await repository.controlSessions(getActor(request), true)); }
    catch (error) { sendError(response, error); }
  });
  app.get("/api/session-speakers/events/:eventId", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    response.setHeader("Cache-Control", "private, no-store");
    try { response.json(await speakers.snapshot(eventId, getActor(request))); }
    catch (error) { sendError(response, error); }
  });
  app.post("/api/session-speakers/events/:eventId/commands", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try { response.json(await speakers.command(eventId, getActor(request), request.body)); }
    catch (error) { sendError(response, error); }
  });
  app.post("/api/session-speakers/events/:eventId/requests/:requestId/recording", requireAuth, (request: any, response: any, next: any) => {
    speakerRecordingUpload(request, response, (error: any) => {
      if (error) {
        return response.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400)
          .json({ message: error.code === "LIMIT_FILE_SIZE" ? "A gravação ultrapassa o limite de 20 MiB." : "Envie um arquivo de áudio válido." });
      }
      next();
    });
  }, async (request: any, response: any) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      const requestId = z.string().uuid().parse(request.params.requestId);
      if (!request.file) return response.status(400).json({ message: "Selecione a gravação desta fala." });
      response.setHeader("Cache-Control", "private, no-store");
      response.status(201).json(await speakerRecordings.save(eventId, requestId, getActor(request), request.file));
    } catch (error) { sendError(response, error); }
  });
  app.get("/api/session-speakers/events/:eventId/requests/:requestId/recording", requireAuth, async (request: any, response: any) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      const requestId = z.string().uuid().parse(request.params.requestId);
      const recording = await speakerRecordings.open(eventId, requestId, getActor(request));
      const safeName = recording.fileName.replace(/[\u0000-\u001f\u007f"]/g, "_").slice(0, 180);
      response.setHeader("Cache-Control", "private, no-store");
      response.setHeader("Content-Type", recording.mimeType);
      response.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(safeName)}"`);
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Content-Length", recording.buffer.length);
      response.send(recording.buffer);
    } catch (error) { sendError(response, error); }
  });
  app.delete("/api/councilor-panel/events/:eventId/speaker-requests/:requestId", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      const requestId = z.string().uuid().parse(request.params.requestId);
      response.json(await speakers.withdraw(eventId, getActor(request), requestId));
    } catch (error) { sendError(response, error); }
  });

  app.get("/api/councilor-panel", requireAuth, async (request: any, response) => {
    try {
      response.json(await repository.panel(getActor(request)));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.get("/api/councilor-panel/dashboard", requireAuth, async (request: any, response) => {
    response.setHeader("Cache-Control", "private, no-store");
    try {
      const actor = getActor(request);
      const requestedExercise = request.query.exercise == null ? undefined : Number(request.query.exercise);
      if (requestedExercise !== undefined &&
        (!Number.isInteger(requestedExercise) || requestedExercise < 1800 || requestedExercise > 3000)) {
        return response.status(400).json({ message: "Exercício inválido." });
      }
      const panel = await repository.panel(actor);
      const [allCalendarSessions, exerciseYears, attendanceHistory] = await Promise.all([
        execution.sessions(actor),
        dashboard.exerciseYears(actor),
        dashboard.attendanceHistory(actor),
      ]);
      const exerciseYear = requestedExercise && exerciseYears.includes(requestedExercise)
        ? requestedExercise
        : exerciseYears.includes(new Date().getFullYear())
          ? new Date().getFullYear()
          : exerciseYears[0] ?? new Date().getFullYear();
      const [metrics, recentVotes] = await Promise.all([
        dashboard.metrics(actor, exerciseYear),
        dashboard.recentVotes(actor, exerciseYear),
      ]);
      const dateParts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(new Date());
      const today = `${dateParts.find(part => part.type === "year")?.value}-${dateParts.find(part => part.type === "month")?.value}-${dateParts.find(part => part.type === "day")?.value}`;
      const calendar = allCalendarSessions
        .filter((session: any) => {
          const status = String(session.status ?? "").toLocaleLowerCase("pt-BR");
          return !["cancelado", "cancelada", "concluido", "concluída", "concluida"].includes(status)
            && (String(session.eventDate ?? "").slice(0, 10) >= today || status === "andamento");
        })
        .sort((a: any, b: any) =>
          `${a.eventDate ?? ""} ${a.eventTime ?? ""}`.localeCompare(`${b.eventDate ?? ""} ${b.eventTime ?? ""}`),
        )
        .slice(0, 8);
      response.json({
        exerciseYears,
        metrics,
        calendar,
        sessions: panel.sessions,
        attendanceHistory,
        recentVotes,
        serverTime: panel.serverTime,
      });
    } catch (error) {
      sendError(response, error);
    }
  });

  app.get("/api/councilor-panel/control/sessions", requireAuth, async (request: any, response) => {
    try {
      response.json(await repository.controlSessions(getActor(request)));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.get("/api/councilor-panel/control/events/:eventId", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      response.json(await repository.control(eventId, getActor(request)));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.post("/api/councilor-panel/control/events/:eventId/commands", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      response.json(await actions.executeControl(eventId, getActor(request), request.body));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.post("/api/councilor-panel/events/:eventId/presence", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      response.json(await actions.confirmPresence(eventId, getActor(request)));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.post("/api/councilor-panel/events/:eventId/speaker-requests", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      response.status(201).json(await actions.requestSpeaker(eventId, getActor(request), request.body));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.get("/api/councilor-panel/events/:eventId/speaker-requests/:requestId", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      const record = await actions.speechRequestReceipt(eventId, request.params.requestId, getActor(request));
      if (!record) return response.status(404).json({ message: "Solicitação não encontrada." });
      response.json(record);
    } catch (error) {
      sendError(response, error);
    }
  });

  app.post("/api/councilor-panel/events/:eventId/votes", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      response.status(201).json(await actions.castVote(eventId, getActor(request), request.body));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.get("/api/councilor-panel/events/:eventId/votes/receipts/:requestId", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      const record = await actions.voteReceipt(request.params.requestId, eventId, getActor(request));
      if (!record) return response.status(404).json({ message: "Comprovante não encontrado." });
      response.json(record);
    } catch (error) {
      sendError(response, error);
    }
  });

  app.get("/api/councilor-panel/events/:eventId/files/:kind/:id", requireAuth, async (request: any, response) => {
    const eventId = parseId(request.params.eventId);
    const sourceId = parseId(request.params.id);
    const kind = request.params.kind;
    if (!eventId || !sourceId || !["activity", "document"].includes(kind)) {
      return response.status(400).json({ message: "Arquivo inválido." });
    }
    try {
      const file = await repository.fileSource(eventId, kind, sourceId, getActor(request));
      await sendScopedFile(request, response, file);
    } catch (error) {
      if (!response.headersSent) sendError(response, error);
    }
  });

  app.get("/api/public/events/:eventId/session-votes", async (request, response) => {
    const eventId = parseId(request.params.eventId);
    if (!eventId) return response.status(400).json({ message: "Sessão inválida." });
    try {
      response.json(await repository.publicVotes(eventId));
    } catch (error) {
      sendError(response, error);
    }
  });

  app.get("/api/public/session-panel", async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    try {
      const eventId = request.query.eventId == null ? null : parseId(request.query.eventId);
      if (request.query.eventId != null && !eventId) return response.status(400).json({ message: "Sessão inválida." });
      response.json(await repository.publicDisplay(eventId));
    } catch (error) {
      sendError(response, error);
    }
  });
}
