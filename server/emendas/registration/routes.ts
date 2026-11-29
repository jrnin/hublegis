import { Readable } from "node:stream";
import { Router, type Express, type Request, type RequestHandler } from "express";
import multer from "multer";
import { z } from "zod";
import { requireAuth } from "../../middlewares";
import { storage } from "../../storage";
import { neonSql } from "../../db";
import { runtimeMode } from "../../environment/policy";
import { MAX_EMENDA_ATTACHMENT_BYTES } from "../../../shared/emendas";
import { emendasReadinessIssue, type EmendasReadinessRow } from "./runtimeReadiness";
import { brlInputToMinorUnits } from "./money";
import {
  CloudflareR2EmendaAttachments,
  EmendaAttachmentError,
  validateEmendaAttachment,
} from "./attachmentFiles";
import {
  createAmendment,
  createAmendmentDocument,
  createAuthor,
  createCatalogOption,
  createExercise,
  deactivateAuthor,
  deactivateCatalogOption,
  deactivateExercise,
  getAmendment,
  getAmendmentDocument,
  linkRegisteredCouncilor,
  listAmendments,
  readAuthors,
  readCatalog,
  readExercises,
  readRegisteredCouncilors,
  updateAmendment,
  updateAuthor,
  updateCatalogOption,
  updateExercise,
  type CatalogKind,
  type RegistrationInput,
  getPublicAmendment,
  getPublicEmendasFilters,
  listPublicAmendments,
} from "./store";

type RegistrationActor = { id: string; role: string };
const catalogKindSchema = z.enum(["sphere", "processing", "situation"]);
const labelSchema = z.string().trim().min(1).max(200);
const codeSchema = z.string().trim().min(1).max(100).regex(/^[a-z0-9_]+$/);
const optionCreateSchema = z.object({
  code: codeSchema.optional(),
  label: labelSchema,
  sortOrder: z.coerce.number().int().min(0).max(100000).default(0),
}).strict();
const optionUpdateSchema = optionCreateSchema.extend({ isActive: z.boolean() }).strict();
const exerciseSchema = z.object({
  year: z.coerce.number().int().min(1900).max(2200),
  label: z.string().trim().max(100).default(""),
}).strict();
const exerciseUpdateSchema = exerciseSchema.extend({ isActive: z.boolean() }).strict();
const authorSchema = z.object({ displayName: labelSchema }).strict();
const authorUpdateSchema = authorSchema.extend({ isActive: z.boolean() }).strict();
const councilorLinkSchema = z.object({ councilorUserId: z.string().trim().min(1).max(512) }).strict();
const moneyInputSchema = z.string().trim().min(1).max(32);
const amendmentFields = {
  exerciseYear: z.number().int().min(1900).max(2200),
  authors: z.array(z.object({
    councilorUserId: z.string().trim().min(1).max(512),
    indicatedAmount: moneyInputSchema,
    isPrimary: z.boolean(),
  }).strict()).min(1).max(50),
  hasCoauthorship: z.boolean(),
  presentationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  totalAmount: moneyInputSchema,
  code: z.string().trim().min(1).max(100),
  sphereId: z.string().uuid(),
  processingOrganizationId: z.string().uuid(),
  object: z.string().trim().min(1).max(5000),
  situationId: z.string().uuid(),
  executionMethod: z.enum(["external_transfer", "direct_execution"]),
  recipientName: z.string().trim().min(1).max(500),
  recipientLegalNature: z.enum(["public_entity", "private_nonprofit", "other"]),
  recipientLegalNatureOther: z.string().trim().max(500),
  recipientCnpj: z.string().trim().max(18),
  transferAmount: z.string().trim().max(32),
};
function refineAmendmentFields(
  value: z.infer<z.ZodObject<typeof amendmentFields>>,
  context: z.RefinementCtx,
) {
  const authorIds = value.authors.map((author) => author.councilorUserId);
  if (new Set(authorIds).size !== authorIds.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["authors"], message: "Não repita vereadores na autoria." });
  }
  if (value.authors.filter((author) => author.isPrimary).length !== 1) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["authors"], message: "Selecione um vereador responsável." });
  }
  if (value.hasCoauthorship ? value.authors.length < 2 : value.authors.length !== 1) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["authors"], message: "Confira a opção de coautoria e os vereadores selecionados." });
  }
  const date = value.presentationDate;
  const [year, month, day] = date.split("-").map(Number);
  if (new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10) !== date) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["presentationDate"], message: "Informe uma data de apresentação válida." });
  }
  if (value.recipientLegalNature === "other" && !value.recipientLegalNatureOther) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["recipientLegalNatureOther"], message: "Informe a natureza jurídica." });
  }
  if (value.executionMethod === "external_transfer" && !value.transferAmount.trim()) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["transferAmount"], message: "Informe o valor da transferência." });
  }
  if (value.recipientCnpj && !/^(?:\d{14}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})$/.test(value.recipientCnpj)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["recipientCnpj"], message: "Informe o CNPJ com 14 dígitos." });
  }
}
const amendmentSchema = z.object(amendmentFields).strict().superRefine(refineAmendmentFields);
const amendmentUpdateSchema = z.object({
  ...amendmentFields,
  expectedVersion: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
}).strict().superRefine(refineAmendmentFields);
const uuidSchema = z.string().uuid();

function safeDatabaseErrorContext(error: unknown) {
  const candidate = error && typeof error === "object"
    ? error as Record<string, unknown>
    : {};
  const safeIdentifier = (value: unknown) =>
    typeof value === "string" && /^[A-Za-z0-9_.-]{1,128}$/.test(value)
      ? value
      : undefined;

  return {
    name: safeIdentifier(candidate.name),
    code: safeIdentifier(candidate.code),
    constraint: safeIdentifier(candidate.constraint),
    schema: safeIdentifier(candidate.schema),
    table: safeIdentifier(candidate.table),
    column: safeIdentifier(candidate.column),
    routine: safeIdentifier(candidate.routine),
  };
}

function parseBrlAmount(value: string, field: string, optional = false): number | null {
  try {
    return brlInputToMinorUnits(value, field, optional);
  } catch (error) {
    throw new RegistrationHttpError(400, error instanceof Error ? error.message : `${field}: valor inválido.`);
  }
}

function toRegistrationInput(form: z.infer<typeof amendmentSchema>): RegistrationInput {
  return {
    exerciseYear: form.exerciseYear,
    authors: form.authors.map((author) => ({
      councilorUserId: author.councilorUserId,
      indicatedAmountMinorUnits: parseBrlAmount(author.indicatedAmount, "Valor indicado")!,
      isPrimary: author.isPrimary,
    })),
    hasCoauthorship: form.hasCoauthorship,
    presentationDate: form.presentationDate,
    totalAmountMinorUnits: parseBrlAmount(form.totalAmount, "Valor total")!,
    code: form.code,
    sphereId: form.sphereId,
    processingOrganizationId: form.processingOrganizationId,
    object: form.object,
    situationId: form.situationId,
    executionMethod: form.executionMethod,
    recipientName: form.recipientName,
    recipientLegalNature: form.recipientLegalNature,
    recipientLegalNatureOther: form.recipientLegalNatureOther,
    recipientCnpj: form.recipientCnpj.replace(/\D/g, ""),
    transferAmountMinorUnits: parseBrlAmount(form.transferAmount, "Valor da transferência", true),
  };
}

class RegistrationHttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

let runtimeReadiness: Promise<void> | null = null;

async function assertRuntimeReadiness() {
  if (!runtimeReadiness) {
    runtimeReadiness = (async () => {
      const rows = await neonSql(`
        SELECT current_database()::text AS database_name,
          (
            SELECT count(*)::text
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relkind IN ('r', 'p')
              AND c.relname = ANY(ARRAY[
                'emendas_municipalities', 'emendas_organizations',
                'emendas_exercises', 'emendas_authors', 'emendas_amendments',
                'emendas_amendment_authors', 'emendas_amendment_revisions',
                'emendas_amendment_documents',
                'emendas_audit_events', 'emendas_spheres',
                'emendas_processing_organizations', 'emendas_situations'
              ]::text[])
          ) AS table_count,
          (
            SELECT count(*)::text
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND (table_name, column_name) IN (
                ('emendas_amendments', 'object'),
                ('emendas_amendments', 'sphere_id'),
                ('emendas_amendments', 'processing_organization_id'),
                ('emendas_amendments', 'situation_id'),
                ('emendas_exercises', 'is_active'),
                ('emendas_authors', 'is_active'),
                ('emendas_authors', 'councilor_user_id'),
                ('emendas_amendments', 'presentation_date'),
                ('emendas_amendments', 'total_amount_minor_units'),
                ('emendas_amendments', 'has_coauthorship'),
                ('emendas_amendments', 'execution_method'),
                ('emendas_amendments', 'recipient_name'),
                ('emendas_amendments', 'recipient_legal_nature'),
                ('emendas_amendments', 'recipient_legal_nature_other'),
                ('emendas_amendments', 'recipient_cnpj'),
                ('emendas_amendments', 'transfer_amount_minor_units'),
                ('emendas_amendment_authors', 'indicated_amount_minor_units'),
                ('emendas_amendment_authors', 'is_primary'),
                ('emendas_amendment_documents', 'id'),
                ('emendas_amendment_documents', 'municipality_id'),
                ('emendas_amendment_documents', 'organization_id'),
                ('emendas_amendment_documents', 'amendment_id'),
                ('emendas_amendment_documents', 'object_path'),
                ('emendas_amendment_documents', 'file_name'),
                ('emendas_amendment_documents', 'mime_type'),
                ('emendas_amendment_documents', 'size_bytes'),
                ('emendas_amendment_documents', 'uploaded_by'),
                ('emendas_amendment_documents', 'uploaded_at')
              )
          ) AS column_count
      `);
      const row = Array.isArray(rows) ? rows[0] as EmendasReadinessRow | undefined : undefined;
      const issue = emendasReadinessIssue(row);
      if (issue === "database_name_unconfigured") {
        throw new RegistrationHttpError(503, "O banco deste ambiente não está configurado para o módulo.");
      }
      if (issue === "database_mismatch") {
        throw new RegistrationHttpError(503, "O banco conectado não corresponde ao ambiente do módulo. Operação bloqueada.");
      }
      if (issue === "schema_incomplete") {
        const instruction = runtimeMode() === "production"
          ? "Publique as alterações de banco antes de usar o módulo."
          : "Aplique a migração aprovada no banco Development antes de usar o módulo.";
        throw new RegistrationHttpError(503, `A estrutura do módulo ainda não foi aplicada neste banco. ${instruction}`);
      }
    })();
  }

  try {
    await runtimeReadiness;
  } catch (error) {
    runtimeReadiness = null;
    throw error;
  }
}

function asyncRoute(handler: RequestHandler): RequestHandler {
  return (req, res, next) => { Promise.resolve(handler(req, res, next)).catch(next); };
}

function slugify(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 100);
}

function parseCatalogKind(value: unknown): CatalogKind {
  return catalogKindSchema.parse(value);
}

async function resolveActor(req: Request): Promise<RegistrationActor | null> {
  const requestUser = req.user as any;
  const id = (req.session as any)?.userId
    ?? (req as any).userId
    ?? requestUser?.localUserId
    ?? requestUser?.id
    ?? requestUser?.claims?.sub;
  if (!id) return null;
  const user = await storage.getUser(String(id));
  if (!user || user.isActive === false) return null;
  return { id: String(user.id), role: String(user.role ?? "") };
}

export function registerEmendasRegistrationRoutes(app: Express) {
  // Production is allowed only inside the confirmed published runtime; every
  // request also verifies its database identity and that the schema is ready.
  runtimeMode();

  const publicRouter = Router();
  publicRouter.use(asyncRoute(async (_req, _res, next) => {
    await assertRuntimeReadiness();
    next();
  }));
  publicRouter.get("/filters", asyncRoute(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.json(await getPublicEmendasFilters());
  }));
  publicRouter.get("/", asyncRoute(async (req, res) => {
    const parsed = z.object({
      exerciseYear: z.coerce.number().int().min(1900).max(2200).optional(),
      author: z.string().trim().min(1).max(200).optional(),
      search: z.string().trim().max(200).optional(),
    }).parse({
      exerciseYear: req.query.exerciseYear,
      author: req.query.author,
      search: req.query.search,
    });
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.json(await listPublicAmendments(parsed));
  }));
  publicRouter.get("/:id", asyncRoute(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const detail = await getPublicAmendment(id);
    if (!detail) throw new RegistrationHttpError(404, "Emenda não encontrada.");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.json(detail);
  }));
  publicRouter.all("*", (_req, res) => {
    res.setHeader("Allow", "GET");
    res.status(405).json({ message: "Esta consulta pública permite somente leitura." });
  });
  publicRouter.use((error: unknown, _req: Request, res: any, _next: unknown) => {
    if (error instanceof RegistrationHttpError) {
      const message = error.status === 503 ? "A consulta pública está temporariamente indisponível." : error.message;
      return res.status(error.status).json({ message });
    }
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.issues[0]?.message ?? "Confira os filtros informados." });
    }
    console.error("Falha na consulta pública de Emendas.");
    return res.status(500).json({ message: "Não foi possível carregar a consulta pública de Emendas." });
  });
  app.use("/api/public/emendas", publicRouter);

  const router = Router();
  const attachmentFiles = new CloudflareR2EmendaAttachments();
  const uploadAttachment = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_EMENDA_ATTACHMENT_BYTES,
      files: 1,
      fields: 0,
      parts: 1,
    },
  }).single("file");
  const singleAttachment: RequestHandler = (req, _res, next) => {
    if (!req.is("multipart/form-data")) {
      return next(new RegistrationHttpError(400, "Envie um arquivo no formulário de anexos."));
    }
    uploadAttachment(req, _res, (error) => {
      if (!error) return next();
      if (error instanceof multer.MulterError) {
        const message = error.code === "LIMIT_FILE_SIZE"
          ? "Cada arquivo deve ter no máximo 200 MB."
          : "Envie um arquivo por vez.";
        return next(new RegistrationHttpError(error.code === "LIMIT_FILE_SIZE" ? 413 : 400, message));
      }
      next(error);
    });
  };
  router.use(requireAuth);
  router.use(asyncRoute(async (req, res, next) => {
    await assertRuntimeReadiness();
    const actor = await resolveActor(req);
    if (!actor) throw new RegistrationHttpError(401, "Faça login para acessar Emendas.");
    if (actor.role !== "admin") throw new RegistrationHttpError(403, "Somente administradores podem gerenciar Emendas nesta etapa.");
    res.locals.emendasRegistrationActor = actor;
    next();
  }));
  const actor = (res: { locals: Record<string, any> }) =>
    res.locals.emendasRegistrationActor as RegistrationActor;

  router.get("/catalogs", asyncRoute(async (_req, res) => {
    const [exercises, authors, councilors, spheres, processingOrganizations, situations] = await Promise.all([
      readExercises(),
      readAuthors(),
      readRegisteredCouncilors(),
      readCatalog("sphere"),
      readCatalog("processing"),
      readCatalog("situation"),
    ]);
    res.setHeader("Cache-Control", "no-store");
    res.json({ exercises, authors, councilors, spheres, processingOrganizations, situations });
  }));

  router.post("/catalogs/:kind", asyncRoute(async (req, res) => {
    const kind = parseCatalogKind(req.params.kind);
    const parsed = optionCreateSchema.parse(req.body);
    const code = parsed.code ?? slugify(parsed.label);
    if (!code) throw new RegistrationHttpError(400, "Informe um código válido para a opção.");
    const row = await createCatalogOption(kind, { ...parsed, code });
    if (!row) throw new RegistrationHttpError(500, "Não foi possível criar a opção.");
    res.status(201).json(row);
  }));

  router.put("/catalogs/:kind/:id", asyncRoute(async (req, res) => {
    const kind = parseCatalogKind(req.params.kind);
    const id = uuidSchema.parse(req.params.id);
    const parsed = optionUpdateSchema.parse(req.body);
    const code = parsed.code ?? slugify(parsed.label);
    if (!code) throw new RegistrationHttpError(400, "Informe um código válido para a opção.");
    const row = await updateCatalogOption(kind, id, { ...parsed, code });
    if (!row) throw new RegistrationHttpError(404, "Opção não encontrada.");
    res.json(row);
  }));

  router.delete("/catalogs/:kind/:id", asyncRoute(async (req, res) => {
    const kind = parseCatalogKind(req.params.kind);
    const id = uuidSchema.parse(req.params.id);
    if (!await deactivateCatalogOption(kind, id)) throw new RegistrationHttpError(404, "Opção ativa não encontrada.");
    res.status(204).end();
  }));

  router.post("/exercises", asyncRoute(async (req, res) => {
    const input = exerciseSchema.parse(req.body);
    const row = await createExercise(input.year, input.label);
    if (!row) throw new RegistrationHttpError(409, `O exercício ${input.year} já está cadastrado. Edite ou reative o registro existente.`);
    res.status(201).json(row);
  }));

  router.put("/exercises/:year", asyncRoute(async (req, res) => {
    const year = z.coerce.number().int().min(1900).max(2200).parse(req.params.year);
    const input = exerciseUpdateSchema.parse(req.body);
    const row = await updateExercise(year, { nextYear: input.year, label: input.label, isActive: input.isActive });
    if (!row) throw new RegistrationHttpError(404, "Exercício não encontrado.");
    res.json(row);
  }));

  router.delete("/exercises/:year", asyncRoute(async (req, res) => {
    const year = z.coerce.number().int().min(1900).max(2200).parse(req.params.year);
    if (!await deactivateExercise(year)) throw new RegistrationHttpError(404, "Exercício ativo não encontrado.");
    res.status(204).end();
  }));

  router.post("/authors", asyncRoute(async (req, res) => {
    const input = authorSchema.parse(req.body);
    const row = await createAuthor(input.displayName);
    if (!row) throw new RegistrationHttpError(500, "Não foi possível criar o parlamentar.");
    res.status(201).json(row);
  }));

  router.post("/authors/link", asyncRoute(async (req, res) => {
    const input = councilorLinkSchema.parse(req.body);
    const user = await storage.getUser(input.councilorUserId);
    if (!user || user.role !== "councilor" || user.isActive !== true) {
      throw new RegistrationHttpError(404, "O vereador não está cadastrado como usuário ativo.");
    }
    const row = await linkRegisteredCouncilor(String(user.id), user.name);
    if (!row) throw new RegistrationHttpError(500, "Não foi possível vincular o vereador.");
    res.status(201).json(row);
  }));

  router.put("/authors/:id", asyncRoute(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const input = authorUpdateSchema.parse(req.body);
    const row = await updateAuthor(id, input.displayName, input.isActive);
    if (!row) throw new RegistrationHttpError(404, "Parlamentar não encontrado.");
    res.json(row);
  }));

  router.delete("/authors/:id", asyncRoute(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    if (!await deactivateAuthor(id)) throw new RegistrationHttpError(404, "Parlamentar ativo não encontrado.");
    res.status(204).end();
  }));

  router.get("/records", asyncRoute(async (req, res) => {
    const search = z.string().trim().max(200).default("").parse(req.query.q ?? "");
    res.setHeader("Cache-Control", "no-store");
    res.json(await listAmendments(search));
  }));

  router.get("/records/:id", asyncRoute(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const detail = await getAmendment(id);
    if (!detail) throw new RegistrationHttpError(404, "Emenda não encontrada.");
    res.setHeader("Cache-Control", "no-store");
    res.json(detail);
  }));

  router.post("/records/:id/documents", singleAttachment, asyncRoute(async (req, res) => {
    const amendmentId = uuidSchema.parse(req.params.id);
    const file = req.file;
    if (!file) throw new RegistrationHttpError(400, "Selecione um arquivo para anexar.");
    const verified = validateEmendaAttachment(file);
    const savedFile = await attachmentFiles.save(amendmentId, file.buffer, verified.mimeType);
    const input = {
      id: savedFile.id,
      amendmentId,
      objectPath: savedFile.objectPath,
      fileName: verified.fileName,
      mimeType: verified.mimeType,
      sizeBytes: verified.sizeBytes,
    };

    let document;
    try {
      document = await createAmendmentDocument(input, actor(res).id);
    } catch (error) {
      // The database request may have committed even if its response was lost.
      // Check before removing the object so a referenced file is never deleted.
      const persisted = await getAmendmentDocument(savedFile.id).catch(() => null);
      if (persisted) {
        document = persisted;
      } else {
        try { await attachmentFiles.remove(savedFile.objectPath); }
        catch { console.error("Emendas: não foi possível limpar um arquivo sem registro confirmado."); }
        throw error;
      }
    }
    if (!document) {
      const persisted = await getAmendmentDocument(savedFile.id).catch(() => null);
      if (persisted) document = persisted;
    }
    if (!document) {
      try { await attachmentFiles.remove(savedFile.objectPath); }
      catch { console.error("Emendas: não foi possível limpar um arquivo sem registro confirmado."); }
      throw new RegistrationHttpError(404, "Emenda não encontrada.");
    }
    res.status(201).json(document);
  }));

  router.get("/documents/:id/download", asyncRoute(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const document = await getAmendmentDocument(id);
    if (!document) throw new RegistrationHttpError(404, "Documento não encontrado.");
    const stream = Readable.from(await attachmentFiles.open(document.objectPath));
    const safeFilename = encodeURIComponent(document.fileName).replace(
      /['()*]/g,
      (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
    );
    res.set({
      "Cache-Control": "private, no-store",
      "Content-Type": document.mimeType,
      "Content-Length": document.sizeBytes,
      "Content-Disposition": `attachment; filename*=UTF-8''${safeFilename}`,
      "X-Content-Type-Options": "nosniff",
    });
    stream.on("error", () => {
      if (!res.headersSent) res.status(502).end("Não foi possível baixar o documento.");
      else res.destroy();
    });
    stream.pipe(res);
  }));

  router.post("/records", asyncRoute(async (req, res) => {
    const input = toRegistrationInput(amendmentSchema.parse(req.body));
    const saved = await createAmendment(input, actor(res).id);
    if (!saved) throw new RegistrationHttpError(400, "Confira exercício, vereadores, valores e opções ativas antes de salvar.");
    res.status(201).json(saved);
  }));

  router.put("/records/:id", asyncRoute(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const { expectedVersion, ...raw } = amendmentUpdateSchema.parse(req.body);
    const saved = await updateAmendment(id, expectedVersion, toRegistrationInput(raw), actor(res).id);
    if (!saved) throw new RegistrationHttpError(409, "A emenda mudou ou alguma referência foi desativada. Atualize a página e tente novamente.");
    res.json(saved);
  }));

  router.use((error: unknown, _req: Request, res: any, _next: unknown) => {
    if (error instanceof EmendaAttachmentError) {
      return res.status(error.status).json({ message: error.message });
    }
    if (error instanceof RegistrationHttpError) {
      return res.status(error.status).json({ message: error.message });
    }
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.issues[0]?.message ?? "Confira os dados informados." });
    }
    const code = (error as { code?: string })?.code;
    if (code === "23505") return res.status(409).json({ message: "Já existe um cadastro com esse código, nome ou exercício." });
    if (code === "23503") return res.status(409).json({ message: "A referência está vinculada a registros e não pode ser removida." });
    console.error("Falha no módulo administrativo de Emendas.", safeDatabaseErrorContext(error));
    return res.status(500).json({ message: "Não foi possível concluir a operação de Emendas." });
  });

  app.use("/api/admin/emendas", router);
}
