import type { Express, RequestHandler } from "express";
import { z, ZodError } from "zod";
import { createMinutesSchema, minutesCommandSchema } from "../../shared/sessionMinutes";
import { requireSessionAgendaAccess } from "../middlewares";
import { neonSql } from "../db";
import { CloudflareR2DocumentFiles, DocumentR2Error } from "../documents/r2Files";
import { MinutesAccessError, SessionMinutesRepository } from "./minutes";
import { SessionReportConflictError } from "./domain";
import { contentHash, json } from "./dossier";
import { dossierCsv, draftText, encodeCsv, renderInstitutionalPdf } from "./exports";
import type { PanelSql } from "../sessionCouncilorPanel/repository";

const id = z.coerce.number().int().positive();
const dateString = z.string().refine(value => !value || /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)), "Data inválida.").default("");
const frequencyFilters = z.object({ from: dateString, to: dateString, name: z.string().max(200).default("") })
  .refine(value => !value.from || !value.to || value.from <= value.to, "A data inicial deve ser anterior à final.");

type MinutesDependencies = {
  sql?: PanelSql;
  files?: Pick<CloudflareR2DocumentFiles,"save"|"open">;
  moduleAccess?: RequestHandler;
};
export function registerSessionMinutesRoutes(app: Express, requireAuth: RequestHandler, dependencies: MinutesDependencies = {}) {
  const sql = dependencies.sql ?? neonSql as any;
  const repository = new SessionMinutesRepository(sql);
  const files = dependencies.files ?? new CloudflareR2DocumentFiles();
  const auth = [requireAuth,dependencies.moduleAccess ?? requireSessionAgendaAccess];
  const handle = (fn: (request: any,response: any) => Promise<any>): RequestHandler => async (request,response) => {
    response.setHeader("Cache-Control","private, no-store");
    try { await fn(request,response); }
    catch (error) {
      if (error instanceof ZodError) { response.status(400).json({ message: error.issues[0]?.message }); return; }
      if (error instanceof MinutesAccessError) { response.status(403).json({ message:error.message }); return; }
      if (error instanceof SessionReportConflictError) { response.status(409).json({ message:error.message }); return; }
      if (error instanceof DocumentR2Error) { response.status(error.status).json({message:error.message}); return; }
      console.error("Falha no fluxo de atas:",error);
      response.status(500).json({ message:"Não foi possível concluir a operação. Os registros de origem não foram alterados." });
    }
  };
  const actor = (req: any) => {
    const actorId = String(req.authorizedUser?.id ?? req.userId ?? "");
    if (!actorId) throw new MinutesAccessError("Conta autenticada necessária.");
    return actorId;
  };
  const dossier = async (eventId: number) => {
    const result = await repository.dossiers.load(eventId);
    if (!result) throw new SessionReportConflictError("Encerre formalmente a sessão e confira a pauta institucional antes de consolidar.");
    return result;
  };
  const download = (res: any, bytes: Buffer | string, format: string, filename: string) => {
    res.setHeader("Content-Type",format==="pdf" ? "application/pdf" : format==="csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8");
    res.setHeader("Content-Disposition",`attachment; filename="${filename}"`);
    res.setHeader("X-Content-Type-Options","nosniff"); res.send(bytes);
  };
  app.get("/api/session-reports/frequency",...auth,handle(async (req,res) => {
    const f = frequencyFilters.parse(req.query);
    res.json(await repository.dossiers.frequency(f.from,f.to,f.name));
  }));
  app.get("/api/session-reports/frequency/export/:format",...auth,handle(async (req,res) => {
    const format = z.enum(["csv","json"]).parse(req.params.format);
    const f = frequencyFilters.parse(req.query);
    const rows = await repository.dossiers.frequency(f.from,f.to,f.name);
    const bytes = format==="json" ? JSON.stringify({ criteria:f, scope:"Apenas sessões com lançamentos; ausência de registro não é falta.",records:rows },null,2)
      : encodeCsv([["Nome","Sessões com lançamento","Presenças","Ausências","Justificadas"],
        ...rows.map(r => [r.name,r.recorded,r.present,r.absent,r.justified])]);
    download(res,bytes,format,`frequencia-registrada.${format}`);
  }));
  app.get("/api/session-reports/:eventId/workspace",...auth,handle(async (req,res) => {
    const result = await repository.workspace(id.parse(req.params.eventId),actor(req));
    if (!result) return res.status(409).json({message:"A consolidação final depende do encerramento formal da sessão."});
    res.json(result);
  }));
  app.get("/api/session-reports/:eventId/draft-text",...auth,handle(async (req,res) => {
    res.json({ body:draftText(await dossier(id.parse(req.params.eventId))) });
  }));
  app.post("/api/session-reports/:eventId/minutes",...auth,handle(async (req,res) => {
    res.status(201).json(await repository.create(id.parse(req.params.eventId),actor(req),createMinutesSchema.parse(req.body)));
  }));
  app.post("/api/session-reports/:eventId/minutes/:version/action",...auth,handle(async (req,res) => {
    const eventId=id.parse(req.params.eventId), number=id.parse(req.params.version), actorId=actor(req);
    const command=minutesCommandSchema.parse(req.body);
    if (command.action!=="publish") return res.json(await repository.command(eventId,number,actorId,command));
    if (!await repository.canApprove(actorId)) throw new MinutesAccessError("Somente administrador ou membro da Mesa Diretora vigente pode publicar.");
    const current=await repository.get(eventId,number);
    if (!current) return res.status(404).json({message:"Versão não encontrada."});
    // An uncertain response may be retried with the SAME immutable command without re-uploading files.
    if (current.history.some(item => item.requestId===command.requestId)) {
      return res.json(await repository.command(eventId,number,actorId,command,{minutes:{path:"",name:""},report:{path:"",name:""}}));
    }
    if (current.status!=="signed") throw new SessionReportConflictError("A publicação exige aprovação e assinatura interna desta versão.");
    const fresh=await dossier(eventId);
    if (fresh.sourceHash!==current.snapshot.sourceHash) throw new SessionReportConflictError("Os fatos oficiais mudaram. Crie e confira uma nova versão.");
    const minutesPdf=await renderInstitutionalPdf(current.snapshot,{...current,status:"published"});
    const reportPdf=await renderInstitutionalPdf(current.snapshot);
    // Both PDFs must succeed before saving any official document or changing workflow state.
    const minutesPath=await files.save(minutesPdf,"application/pdf");
    const reportPath=await files.save(reportPdf,"application/pdf");
    const base=`sessao-${current.snapshot.snapshot.event.eventNumber}-v${number}`;
    res.json(await repository.command(eventId,number,actorId,command,{
      minutes:{path:minutesPath,name:`ata-${base}.pdf`},report:{path:reportPath,name:`relatorio-${base}.pdf`},
    }));
  }));
  app.get("/api/session-reports/:eventId/export/:format",...auth,handle(async (req,res) => {
    const eventId=id.parse(req.params.eventId),format=z.enum(["pdf","csv","json"]).parse(req.params.format);
    const data=await dossier(eventId);
    const bytes=format==="pdf" ? await renderInstitutionalPdf(data) : format==="csv" ? dossierCsv(data) : JSON.stringify(data,null,2);
    download(res,bytes,format,`relatorio-sessao-${eventId}.${format}`);
  }));
  app.get("/api/session-reports/:eventId/minutes/:version/export/:format",...auth,handle(async (req,res) => {
    const eventId=id.parse(req.params.eventId),number=id.parse(req.params.version),format=z.enum(["pdf","csv","json"]).parse(req.params.format);
    const v=await repository.get(eventId,number);
    if (!v) return res.status(404).json({message:"Versão não encontrada."});
    if (v.contentHash!==contentHash({eventId,version:number,body:v.body,snapshot:v.snapshot}))
      throw new SessionReportConflictError("A verificação de integridade da versão falhou. Consulte a administração.");
    let bytes: Buffer | string;
    if (format==="pdf" && v.status==="published") {
      const rows=await sql(`SELECT jsonb_build_object('path',(SELECT file_path FROM documents WHERE id=$1)) AS result`,[v.documentId]);
      const path=json(rows[0]?.result)?.path;
      if (!path) throw new SessionReportConflictError("O arquivo oficial publicado não está disponível.");
      bytes=await files.open(path);
    } else bytes=format==="pdf" ? await renderInstitutionalPdf(v.snapshot,v) : format==="csv" ? dossierCsv(v.snapshot) : JSON.stringify(v,null,2);
    download(res,bytes,format,`ata-sessao-${eventId}-v${number}.${format}`);
  }));
}
