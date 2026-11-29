import { Router, type Request, type RequestHandler, type ErrorRequestHandler } from "express";
import multer from "multer";
import { z } from "zod";
import {
  tenderInputSchema, supplierInputSchema, contractInputSchema, attachmentInputSchema, amendmentInputSchema, recordId, recordVersion, changeReason,
  tenderStatuses, tenderModalities, judgmentCriteria, tenderSectors, attachmentTypes, contractStatuses, MAX_PROCUREMENT_FILE_BYTES, contractNoticeSettingsSchema,
} from "../../shared/procurement";
import { ProcurementError, ProcurementStore, type Actor, type SavedDocument } from "./store";
import { type ProcurementFiles, saveProcurementFile, validatedProcurementFile } from "./files";
import type { ContractNotices } from "./notices";

export type ProcurementActor = Actor & { role: string };
export type ProcurementRouterOptions = {
  store: ProcurementStore; files: ProcurementFiles; authenticate: RequestHandler;
  resolveActor(req: Request): Promise<ProcurementActor | null>;
  notices?: ContractNotices;
};
const A = "/api/admin/procurement", P = "/api/public/procurement";
const filters = z.object({
  q: z.string().trim().max(200).optional(), status: z.string().max(80).optional(),
  modality: z.string().max(100).optional(), year: z.string().regex(/^\d{4}$/).optional(),
  validity: z.preprocess((value) => value === "" ? undefined : value,
    z.enum(["A iniciar", "Vigente", "A vencer", "Vencido", "Encerrado", "Rescindido"]).optional()),
  tenderId: recordId.optional(), page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(20),
});
const asyncRoute = (handler: RequestHandler): RequestHandler => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};
const idCheck: RequestHandler = (req, _res, next) => {
  try { recordId.parse(req.params.id); next(); } catch (error) { next(error); }
};
function parseJson(value: unknown): unknown {
  if (typeof value !== "string") throw new ProcurementError(400, "Envie os dados do documento no campo data.");
  try { return JSON.parse(value); } catch { throw new ProcurementError(400, "Os dados enviados não são um JSON válido."); }
}
function revision(body: Record<string, unknown>) {
  return { version: recordVersion.parse(body?.version), reason: changeReason.parse(body?.reason) };
}
function fieldsWithoutRevision(body: Record<string, unknown>) {
  const { version: _version, reason: _reason, ...fields } = body ?? {};
  return fields;
}
function metadata(canManage: boolean) {
  return { modalities: tenderModalities, statuses: tenderStatuses, judgmentCriteria, sectors: tenderSectors, attachmentTypes, contractStatuses, canManage, canAward: canManage };
}
export function createProcurementRouter({ store, files, authenticate, resolveActor, notices }: ProcurementRouterOptions) {
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PROCUREMENT_FILE_BYTES, files: 10, fields: 3, fieldSize: 256 * 1024, parts: 14 },
  });
  const multiple = upload.array("files", 10), single = upload.single("file");
  const multipart = (handler: RequestHandler): RequestHandler => (req, res, next) => {
    if (!req.is("multipart/form-data")) return next();
    handler(req, res, (error) => next(error ? new ProcurementError(400, error.code === "LIMIT_FILE_SIZE" ? "Cada documento deve ter no máximo 20 MB." : "Confira os arquivos enviados: máximo de 10 documentos por cadastro.") : undefined));
  };
  router.use([A, P], (_req, res, next) => { res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }); next(); });
  router.use(A, authenticate, asyncRoute(async (req, res, next) => {
    const actor = await resolveActor(req);
    if (!actor) throw new ProcurementError(401, "Faça login para acessar este módulo.");
    res.locals.procurementActor = actor;
    next();
  }));
  const actor = (res: { locals: Record<string, any> }): ProcurementActor => res.locals.procurementActor;
  const manage: RequestHandler = (_req, res, next) => {
    if (actor(res).role !== "admin") return res.status(403).json({ message: "Apenas administradores podem gerenciar licitações, fornecedores e contratos." });
    next();
  };
  router.get(`${A}/meta`, (_req, res) => res.json(metadata(actor(res).role === "admin")));
  router.get(`${P}/meta`, (_req, res) => res.json(metadata(false)));
  router.get(`${A}/notices`, manage, asyncRoute(async (_req, res) => {
    if (!notices) throw new ProcurementError(503, "Serviço de avisos indisponível.");
    res.json({ settings: await notices.settings(), items: await notices.history() });
  }));
  router.put(`${A}/notices/settings`, manage, asyncRoute(async (req, res) => {
    if (!notices) throw new ProcurementError(503, "Serviço de avisos indisponível.");
    res.json(await notices.configure(contractNoticeSettingsSchema.parse(req.body), actor(res).id));
  }));
  for (const base of [A, P]) {
    router.get(`${base}/tenders`, asyncRoute(async (req, res) => { res.json(await store.tenders(filters.parse(req.query))); }));
    router.get(`${base}/tenders/:id`, idCheck, asyncRoute(async (req, res) => {
      const record = await store.detail(req.params.id, base === P);
      if (!record) throw new ProcurementError(404, "Licitação não encontrada.");
      res.json(record);
    }));
    router.get(`${base}/contracts`, asyncRoute(async (req, res) => { res.json(await store.contracts(filters.parse(req.query))); }));
    router.get(`${base}/contracts/:id`, idCheck, asyncRoute(async (req, res) => {
      const detail = await store.contractDetail(req.params.id, base === P);
      if (!detail) throw new ProcurementError(404, "Contrato não encontrado.");
      res.json(detail);
    }));
    router.get(`${base}/contracts/:id/amendments`, idCheck, asyncRoute(async (req, res) => {
      if (!await store.contract(req.params.id)) throw new ProcurementError(404, "Contrato não encontrado.");
      res.json(await store.amendments(req.params.id));
    }));
  }
  async function cleanupUnreferenced(docs: SavedDocument[]) {
    for (const doc of docs) {
      try {
        // A failed read after a successful commit must not delete a public document.
        if (!await store.attachment(doc.id)) await files.remove(doc.objectPath);
      } catch (error) { console.error("Não foi possível verificar um documento para limpeza de upload:", error); }
    }
  }
  router.post(`${A}/tenders`, manage, multipart(multiple), asyncRoute(async (req, res) => {
    const multipartRequest = !!req.is("multipart/form-data");
    const input = tenderInputSchema.parse(multipartRequest ? parseJson(req.body?.data) : req.body);
    const documents = multipartRequest ? z.array(attachmentInputSchema).max(10).parse(parseJson(req.body?.documents ?? "[]")) : [];
    const uploaded = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (documents.length !== uploaded.length || documents.some((d) => !!d.contractId))
      throw new ProcurementError(400, "Cada arquivo deve ter sua identificação. Contratos só podem ser associados após o cadastro da licitação.");
    if (uploaded.reduce((sum, file) => sum + file.size, 0) > 50 * 1024 * 1024)
      throw new ProcurementError(400, "Os anexos do cadastro devem somar no máximo 50 MB. Inclua outros documentos após salvar.");
    uploaded.forEach(validatedProcurementFile);
    const docs: SavedDocument[] = [];
    try {
      for (let index = 0; index < uploaded.length; index++) docs.push(await saveProcurementFile(files, uploaded[index], documents[index], input));
      res.status(201).json(await store.createTender(input, docs, actor(res)));
    } catch (error) { await cleanupUnreferenced(docs); throw error; }
  }));
  router.put(`${A}/tenders/:id`, manage, idCheck, asyncRoute(async (req, res) => {
    const { version, reason } = revision(req.body);
    res.json(await store.updateTender(req.params.id, version, tenderInputSchema.parse(fieldsWithoutRevision(req.body)), actor(res), reason));
  }));
  router.delete(`${A}/tenders/:id`, manage, idCheck, asyncRoute(async (req, res) => {
    const input = z.object({ version: recordVersion, reason: changeReason }).strict().parse(req.body);
    await store.deleteTender(req.params.id, input.version, actor(res), input.reason);
    res.status(204).end();
  }));
  router.patch(`${A}/tenders/:id/status`, manage, idCheck, asyncRoute(async (req, res) => {
    const input = z.object({ version: recordVersion, reason: changeReason, status: z.enum(tenderStatuses) }).strict().parse(req.body);
    res.json(await store.changeStatus(req.params.id, input.version, input.status, actor(res), input.reason));
  }));
  router.put(`${A}/tenders/:id/winner`, manage, idCheck, asyncRoute(async (req, res) => {
    const input = z.object({ version: recordVersion, reason: changeReason, supplierId: recordId }).strict().parse(req.body);
    res.json(await store.award(req.params.id, input.version, input.supplierId, actor(res), input.reason));
  }));
  router.get(`${A}/suppliers`, asyncRoute(async (req, res) => { res.json(await store.suppliers(filters.parse(req.query))); }));
  router.get(`${A}/suppliers/:id`, idCheck, asyncRoute(async (req, res) => {
    const supplier = await store.supplier(req.params.id);
    if (!supplier) throw new ProcurementError(404, "Fornecedor não encontrado.");
    res.json({ supplier, timeline: await store.timeline("supplier", req.params.id) });
  }));
  router.post(`${A}/suppliers`, manage, asyncRoute(async (req, res) => { res.status(201).json(await store.createSupplier(supplierInputSchema.parse(req.body), actor(res))); }));
  router.put(`${A}/suppliers/:id`, manage, idCheck, asyncRoute(async (req, res) => {
    const { version, reason } = revision(req.body);
    res.json(await store.updateSupplier(req.params.id, version, supplierInputSchema.parse(fieldsWithoutRevision(req.body)), actor(res), reason));
  }));
  router.post(`${A}/contracts/:id/amendments`, manage, idCheck, asyncRoute(async (req, res) => {
    const { version, ...fields } = req.body ?? {};
    res.status(201).json(await store.createAmendment(req.params.id, recordVersion.parse(version), amendmentInputSchema.parse(fields), actor(res)));
  }));
  router.post(`${A}/contracts`, manage, asyncRoute(async (req, res) => { res.status(201).json(await store.createContract(contractInputSchema.parse(req.body), actor(res))); }));
  router.put(`${A}/contracts/:id`, manage, idCheck, asyncRoute(async (req, res) => {
    const { version, reason } = revision(req.body);
    res.json(await store.updateContract(req.params.id, version, contractInputSchema.parse(fieldsWithoutRevision(req.body)), actor(res), reason));
  }));
  router.post(`${A}/tenders/:id/attachments`, manage, idCheck, multipart(single), asyncRoute(async (req, res) => {
    if (!req.file) throw new ProcurementError(400, "Selecione um documento para anexar.");
    const metadata = attachmentInputSchema.parse(parseJson(req.body?.data));
    const tender = await store.tender(req.params.id);
    if (!tender) throw new ProcurementError(404, "Licitação não encontrada.");
    const doc = await saveProcurementFile(files, req.file, metadata, tender);
    try { res.status(201).json(await store.addAttachment(req.params.id, doc, actor(res))); }
    catch (error) { await cleanupUnreferenced([doc]); throw error; }
  }));
  router.put(`${A}/attachments/:id`, manage, idCheck, asyncRoute(async (req, res) => {
    const { version, reason } = revision(req.body);
    res.json(await store.editAttachment(req.params.id, version, attachmentInputSchema.parse(fieldsWithoutRevision(req.body)), actor(res), reason));
  }));
  router.post(`${A}/attachments/:id/withdraw`, manage, idCheck, asyncRoute(async (req, res) => {
    const input = z.object({ version: recordVersion, reason: changeReason }).strict().parse(req.body);
    res.json(await store.withdrawAttachment(req.params.id, input.version, actor(res), input.reason));
  }));
  router.get(`${P}/attachments/:id/file`, idCheck, asyncRoute(async (req, res) => {
    const attachment = await store.attachment(req.params.id);
    if (!attachment) throw new ProcurementError(404, "Documento não encontrado.");
    const stream = await files.open(attachment.objectPath);
    const inline = req.query.download !== "1" && ["application/pdf", "image/png", "image/jpeg"].includes(attachment.mimeType);
    const fallback = attachment.fileName.replace(/[^\w.\- ]/g, "_");
    res.set({
      "Content-Type": attachment.mimeType, "Content-Length": String(attachment.size),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(attachment.fileName).replace(/['()]/g, escape)}`,
      "Content-Security-Policy": "sandbox; default-src 'none'",
    });
    try {
      for await (const chunk of stream) {
        if (res.destroyed) break;
        if (!res.write(chunk)) await new Promise<void>((resolve) => {
          const done = () => { res.off("drain", done); res.off("close", done); resolve(); };
          res.once("drain", done);
          res.once("close", done);
        });
      }
      res.end();
    } catch (error) {
      if (res.headersSent) res.destroy(error instanceof Error ? error : undefined);
      else throw error;
    }
  }));
  const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
    if (!_req.path.startsWith(`${A}/`) && !_req.path.startsWith(`${P}/`)) return next(error);
    if (res.headersSent) return next(error);
    if (error instanceof z.ZodError) return res.status(400).json({
      message: error.issues.map((issue) => `${issue.path.join(".") ? `${issue.path.join(".")}: ` : ""}${issue.message}`).join(" "),
    });
    if (error instanceof ProcurementError) return res.status(error.status).json({ message: error.message });
    if (error?.code === "23505") return res.status(409).json({ message: "Já existe um registro com esse número/modalidade/exercício ou documento de fornecedor. Confira os dados." });
    if (error?.code === "23503") return res.status(409).json({ message: "O vínculo não pode ser alterado: existem registros relacionados ou o fornecedor não é o vencedor desta licitação." });
    console.error("Erro no módulo de Licitações:", { code: error?.code, message: error instanceof Error ? error.message : "Erro desconhecido" });
    res.status(500).json({ message: "Não foi possível concluir a operação. Atualize a consulta antes de tentar novamente." });
  };
  router.use(errorHandler);
  return router;
}
