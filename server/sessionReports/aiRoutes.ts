import type { Express, RequestHandler } from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { z, ZodError } from "zod";
import { MAX_SESSION_AUDIO_BYTES, reviewSessionAiSchema } from "../../shared/sessionAi";
import { requireSessionAgendaAccess } from "../middlewares";
import { neonSql } from "../db";
import type { PanelSql } from "../sessionCouncilorPanel/repository";
import { CloudflareR2DocumentFiles, DocumentR2Error } from "../documents/r2Files";
import { SessionReportConflictError } from "./domain";
import { SessionAiRepository } from "./aiRepository";
import { GeminiSessionAi, validateSessionAudio, type SessionAiProvider } from "./aiProvider";

const positiveId=z.coerce.number().int().positive();
const consentSchema=z.object({consent:z.literal(true)}).strict();
type Dependencies={
  sql?:PanelSql; files?:Pick<CloudflareR2DocumentFiles,"save"|"open">;
  provider?:SessionAiProvider; moduleAccess?:RequestHandler;
};
export function registerSessionAiRoutes(app:Express,requireAuth:RequestHandler,dependencies:Dependencies={}) {
  const repository=new SessionAiRepository(dependencies.sql ?? neonSql as any);
  const files=dependencies.files ?? new CloudflareR2DocumentFiles();
  const provider=dependencies.provider ?? new GeminiSessionAi();
  const auth=[requireAuth,dependencies.moduleAccess ?? requireSessionAgendaAccess];
  const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:MAX_SESSION_AUDIO_BYTES,files:1,fields:0}}).single("file");
  const actor=(req:any)=>{
    const id=String(req.authorizedUser?.id ?? req.userId ?? "");
    if (!id) throw new DocumentR2Error(401,"Conta autenticada necessária.");
    return id;
  };
  const handle=(fn:(req:any,res:any,eventId:number)=>Promise<any>):RequestHandler=>async(req,res)=>{
    res.setHeader("Cache-Control","private, no-store");
    try {
      actor(req);
      const eventId=positiveId.parse(req.params.eventId);
      if (!await repository.sessionExists(eventId)) return res.status(404).json({message:"Sessão com pauta institucional não encontrada."});
      await fn(req,res,eventId);
    } catch(error) {
      if (error instanceof ZodError) { res.status(400).json({message:"Dados inválidos. Confira o texto, a revisão e o consentimento para IA."}); return; }
      if (error instanceof SessionReportConflictError) { res.status(409).json({message:error.message}); return; }
      if (error instanceof DocumentR2Error) { res.status(error.status).json({message:error.message}); return; }
      if ((error as any)?.code==="42P01") { res.status(503).json({message:"A estrutura de áudio e IA ainda não foi instalada neste ambiente."}); return; }
      // Never log provider payloads, transcripts or credentials.
      console.error("Falha em áudio auxiliar da sessão.",{code:(error as any)?.code ?? "unknown"});
      res.status(500).json({message:"Não foi possível concluir a operação auxiliar. Nenhum registro oficial foi alterado."});
    }
  };
  const base="/api/session-reports/:eventId";
  app.get(`${base}/ai`,...auth,handle(async(_req,res,eventId)=>res.json(await repository.workspace(eventId))));
  app.post(`${base}/audio`,...auth,(req,res,next)=>{
    upload(req,res,error=>{
      if (error) { res.status(400).json({message:"Envie apenas um áudio de até 12 MB, sem campos adicionais."}); return; }
      next();
    });
  },handle(async(req,res,eventId)=>{
    if (!req.file) throw new DocumentR2Error(400,"Selecione um áudio.");
    const validated=validateSessionAudio(req.file);
    const path=await files.save(req.file.buffer,validated.mimeType);
    res.status(201).json(await repository.addAudio(eventId,actor(req),{path,...validated,bytes:req.file.buffer.length}));
  }));
  app.get(`${base}/audio/:audioId`,...auth,handle(async(req,res,eventId)=>{
    const audio=await repository.audio(eventId,positiveId.parse(req.params.audioId));
    if (!audio) return res.status(404).json({message:"Áudio não encontrado nesta sessão."});
    const bytes=await files.open(audio.file_path);
    res.setHeader("Content-Type",audio.mime_type);
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Content-Disposition",`inline; filename="${encodeURIComponent(audio.file_name)}"`);
    res.setHeader("Content-Length",bytes.length);
    res.send(bytes);
  }));
  app.post(`${base}/audio/:audioId/generate`,...auth,handle(async(req,res,eventId)=>{
    consentSchema.parse(req.body);
    const audioId=positiveId.parse(req.params.audioId),token=randomUUID();
    const audio=await repository.claim(eventId,audioId,token);
    try {
      const result=await provider.generate(await files.open(audio.file_path),audio.mime_type);
      res.status(201).json(await repository.generated(eventId,audioId,actor(req),token,result));
    } finally {
      // A failed cleanup must not mask an already saved draft or trigger automatic provider retries.
      await repository.release(eventId,audioId,token).catch(()=>console.error("Não foi possível liberar o processamento auxiliar; a reserva expira em 10 minutos."));
    }
  }));
  app.put(`${base}/ai/:draftId`,...auth,handle(async(req,res,eventId)=>{
    res.json(await repository.review(eventId,positiveId.parse(req.params.draftId),actor(req),reviewSessionAiSchema.parse(req.body)));
  }));
}
