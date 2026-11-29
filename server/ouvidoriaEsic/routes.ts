import { randomUUID } from "node:crypto";
import type { Express, NextFunction, Request, Response } from "express";
import { Router } from "express";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  ouvidoriaAdministrativeUnits,
  ouvidoriaAuditEvents,
  ouvidoriaCategories,
  ouvidoriaDeadlineRules,
  ouvidoriaManifestationTypes,
  ouvidoriaModuleRoles,
  ouvidoriaProtocolConfigurations,
  ouvidoriaSubjectCategories,
  ouvidoriaSubjects,
  ouvidoriaUnitSubjects,
  ouvidoriaUnitUsers,
  ouvidoriaWorkflowStates,
  ouvidoriaWorkflowTransitions,
  users,
  type User,
} from "@shared/schema";
import { db, neonSql } from "../db";
import { requireAuth } from "../middlewares";
import { storage } from "../storage";
import {
  canManageModuleConfiguration,
  canViewModuleAudit,
  canViewManifestationQueue,
  hasModuleAccess,
  isModuleRole,
  manifestationDomains,
} from "./domain";
import { createStaffManifestationRouter, type ManifestationStaffContext } from "./manifestationApi";
import { DrizzleManifestationStore } from "./manifestationStore";
import { PrivateCitizenAttachmentStorage } from "./privateAttachmentStorage";
import { selectRows } from "./selectRows";
import { sendManifestationStatusChangedEmail } from "./notifications";
import { createPublicSqlAdapter } from "./publicSqlAdapter";

type AuthenticatedRequest = Request & { ouvidoriaActor?: User };

const moduleBase = "/api/admin/ouvidoria-esic";
const uuidSchema = z.string().uuid();
const domainSchema = z.enum(manifestationDomains);
const codeSchema = z.string().trim().min(2).max(60).regex(/^[A-Z0-9_-]+$/, "Use letras maiúsculas, números, _ ou -");
const nameSchema = z.string().trim().min(2).max(160);

function actorIdFromRequest(req: Request): string | undefined {
  const session = req.session as typeof req.session & { userId?: string };
  const authUser = req.user as
    | { id?: string; sub?: string; email?: string; claims?: { sub?: string; email?: string } }
    | undefined;
  return (
    session?.userId ||
    authUser?.claims?.sub ||
    authUser?.id ||
    authUser?.sub
  );
}

async function loadActor(req: Request): Promise<User | undefined> {
  const authUser = req.user as
    | { id?: string; sub?: string; email?: string; claims?: { sub?: string; email?: string } }
    | undefined;
  const actorId = actorIdFromRequest(req);
  let actor = actorId ? await storage.getUser(actorId) : undefined;
  const email = authUser?.claims?.email || authUser?.email;
  if (!actor && email) actor = await storage.getUserByEmail(email);
  return actor?.isActive ? actor : undefined;
}

async function rolesForUser(userId: string): Promise<string[]> {
  const assignments = await selectRows(db
    .select({ roleName: ouvidoriaModuleRoles.roleName })
    .from(ouvidoriaModuleRoles)
    .where(and(eq(ouvidoriaModuleRoles.userId, userId), eq(ouvidoriaModuleRoles.active, true))));
  return assignments.map((assignment) => assignment.roleName);
}

function moduleAccessGuard(req: Request, res: Response, next: NextFunction): void {
  void (async () => {
    const actor = await loadActor(req);
    if (!actor) {
      res.status(401).json({ message: "Sessão inválida ou usuário inativo." });
      return;
    }
    const roles = await rolesForUser(actor.id);
    if (!hasModuleAccess(actor.role, roles)) {
      res.status(403).json({ message: "Você não possui acesso ao módulo Ouvidoria & e-SIC." });
      return;
    }
    (req as AuthenticatedRequest).ouvidoriaActor = actor;
    next();
  })().catch((error: unknown) => {
    console.error("Erro ao verificar acesso ao módulo Ouvidoria & e-SIC:", error);
    res.status(500).json({ message: "Não foi possível verificar as permissões do módulo." });
  });
}

function moduleAdminGuard(req: Request, res: Response, next: NextFunction): void {
  void (async () => {
    const actor = (req as AuthenticatedRequest).ouvidoriaActor;
    if (!actor) {
      res.status(401).json({ message: "Usuário não autenticado." });
      return;
    }
    const roles = await rolesForUser(actor.id);
    if (!canManageModuleConfiguration(actor.role, roles)) {
      res.status(403).json({ message: "Apenas administradores do módulo podem alterar configurações." });
      return;
    }
    next();
  })().catch((error: unknown) => {
    console.error("Erro ao verificar administração do módulo:", error);
    res.status(500).json({ message: "Não foi possível verificar as permissões do módulo." });
  });
}

function auditGuard(req: Request, res: Response, next: NextFunction): void {
  void (async () => {
    const actor = (req as AuthenticatedRequest).ouvidoriaActor;
    if (!actor) {
      res.status(401).json({ message: "Usuário não autenticado." });
      return;
    }
    const roles = await rolesForUser(actor.id);
    if (!canViewModuleAudit(actor.role, roles)) {
      res.status(403).json({ message: "Acesso restrito à auditoria do módulo." });
      return;
    }
    next();
  })().catch((error: unknown) => {
    console.error("Erro ao verificar acesso à auditoria do módulo:", error);
    res.status(500).json({ message: "Não foi possível verificar as permissões do módulo." });
  });
}

function auditValues(
  req: Request,
  actorId: string,
  event: {
    action: string;
    entityType: string;
    entityId?: string;
    beforeState?: unknown;
    afterState?: unknown;
    metadata?: unknown;
  },
) {
  const requestId = req.header("x-request-id");
  return {
    id: randomUUID(),
    actorId,
    action: event.action,
    entityType: event.entityType,
    entityId: event.entityId ?? null,
    requestId: requestId?.slice(0, 120) ?? null,
    ipAddress: req.ip?.slice(0, 64) ?? null,
    userAgent: req.header("user-agent")?.slice(0, 300) ?? null,
    beforeState: event.beforeState ?? null,
    afterState: event.afterState ?? null,
    metadata: event.metadata ?? null,
    createdAt: new Date(),
  };
}

async function recordReadAudit(req: Request, entityType: string, metadata?: unknown): Promise<void> {
  const actor = (req as AuthenticatedRequest).ouvidoriaActor;
  if (!actor) return;
  await db.insert(ouvidoriaAuditEvents).values(
    auditValues(req, actor.id, { action: "AUDIT_VIEWED", entityType, metadata }),
  );
}

function sendRouteError(res: Response, error: unknown): void {
  if (error instanceof z.ZodError) {
    res.status(400).json({ message: error.issues[0]?.message ?? "Dados inválidos." });
    return;
  }
  const databaseError = error as { code?: string } | null;
  if (databaseError?.code === "23505") {
    res.status(409).json({ message: "Já existe um cadastro com esses dados." });
    return;
  }
  if (databaseError?.code === "23503" || databaseError?.code === "23514") {
    res.status(400).json({ message: "A referência informada é inválida ou está em uso." });
    return;
  }
  console.error("Erro na API administrativa Ouvidoria & e-SIC:", error);
  res.status(500).json({ message: "Não foi possível concluir a operação." });
}

function route(
  handler: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response) => void {
  return (req, res) => {
    void handler(req, res).catch((error: unknown) => sendRouteError(res, error));
  };
}

function actorFor(req: Request): User {
  const actor = (req as AuthenticatedRequest).ouvidoriaActor;
  if (!actor) throw new Error("Usuário administrativo ausente.");
  return actor;
}

function cleanText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

const typeCreateSchema = z
  .object({
    domain: domainSchema,
    code: codeSchema,
    label: nameSchema,
    allowsAnonymous: z.boolean().default(false),
    requiresIdentity: z.boolean().default(true),
    sortOrder: z.coerce.number().int().min(0).default(0),
  })
  .strict();
const typeUpdateSchema = typeCreateSchema.partial().strict();

const lookupCreateSchema = z
  .object({
    code: codeSchema,
    name: nameSchema,
    description: z.string().trim().max(2000).nullable().optional(),
    sortOrder: z.coerce.number().int().min(0).default(0),
  })
  .strict();
const lookupUpdateSchema = lookupCreateSchema.partial().strict();

export async function registerOuvidoriaEsicRoutes(app: Express): Promise<void> {
  const router = Router();
  router.use(moduleBase, requireAuth, moduleAccessGuard);

  router.get(
    `${moduleBase}/workflow-states`,
    route(async (_req, res) => {
      res.set("Cache-Control", "private, no-store");
      res.json(await selectRows(db.select({
        domain: ouvidoriaWorkflowStates.domain,
        code: ouvidoriaWorkflowStates.code,
        label: ouvidoriaWorkflowStates.label,
        sortOrder: ouvidoriaWorkflowStates.sortOrder,
      }).from(ouvidoriaWorkflowStates).orderBy(
        asc(ouvidoriaWorkflowStates.domain), asc(ouvidoriaWorkflowStates.sortOrder),
      )));
    }),
  );

  router.get(
    `${moduleBase}/access`,
    route(async (req, res) => {
      const actor = actorFor(req);
      const currentRoles = await rolesForUser(actor.id);
      res.json({
        canManage: canManageModuleConfiguration(actor.role, currentRoles),
        canViewAudit: canViewModuleAudit(actor.role, currentRoles),
        canViewCases: canViewManifestationQueue(actor.role, currentRoles),
      });
    }),
  );

  router.get(
    `${moduleBase}/config`,
    moduleAdminGuard,
    route(async (req, res) => {
      const [
        types,
        units,
        subjects,
        categories,
        subjectCategories,
        unitSubjects,
        unitUsers,
        roles,
        availableUsers,
        deadlineRules,
        protocols,
        states,
        transitions,
      ] = await Promise.all([
        selectRows(db.select().from(ouvidoriaManifestationTypes).orderBy(asc(ouvidoriaManifestationTypes.domain), asc(ouvidoriaManifestationTypes.sortOrder))),
        selectRows(db.select().from(ouvidoriaAdministrativeUnits).orderBy(asc(ouvidoriaAdministrativeUnits.sortOrder), asc(ouvidoriaAdministrativeUnits.name))),
        selectRows(db.select().from(ouvidoriaSubjects).orderBy(asc(ouvidoriaSubjects.sortOrder), asc(ouvidoriaSubjects.name))),
        selectRows(db.select().from(ouvidoriaCategories).orderBy(asc(ouvidoriaCategories.sortOrder), asc(ouvidoriaCategories.name))),
        selectRows(db.select().from(ouvidoriaSubjectCategories).orderBy(asc(ouvidoriaSubjectCategories.createdAt))),
        selectRows(db.select().from(ouvidoriaUnitSubjects).orderBy(asc(ouvidoriaUnitSubjects.createdAt))),
        selectRows(db.select().from(ouvidoriaUnitUsers).orderBy(asc(ouvidoriaUnitUsers.createdAt))),
        selectRows(db
          .select({
            id: ouvidoriaModuleRoles.id,
            userId: ouvidoriaModuleRoles.userId,
            userName: users.name,
            userEmail: users.email,
            roleName: ouvidoriaModuleRoles.roleName,
            unitId: ouvidoriaModuleRoles.unitId,
            unitName: ouvidoriaAdministrativeUnits.name,
            active: ouvidoriaModuleRoles.active,
            grantedBy: ouvidoriaModuleRoles.grantedBy,
            createdAt: ouvidoriaModuleRoles.createdAt,
            revokedAt: ouvidoriaModuleRoles.revokedAt,
          })
          .from(ouvidoriaModuleRoles)
          .leftJoin(users, eq(ouvidoriaModuleRoles.userId, users.id))
          .leftJoin(ouvidoriaAdministrativeUnits, eq(ouvidoriaModuleRoles.unitId, ouvidoriaAdministrativeUnits.id))
          .orderBy(desc(ouvidoriaModuleRoles.active), asc(users.name))),
        selectRows(db
          .select({ id: users.id, name: users.name, email: users.email, role: users.role })
          .from(users)
          .where(eq(users.isActive, true))
          .orderBy(asc(users.name))),
        selectRows(db.select().from(ouvidoriaDeadlineRules).orderBy(desc(ouvidoriaDeadlineRules.effectiveFrom), desc(ouvidoriaDeadlineRules.version))),
        selectRows(db.select().from(ouvidoriaProtocolConfigurations).orderBy(asc(ouvidoriaProtocolConfigurations.domain))),
        selectRows(db.select().from(ouvidoriaWorkflowStates).orderBy(asc(ouvidoriaWorkflowStates.domain), asc(ouvidoriaWorkflowStates.sortOrder))),
        selectRows(db.select().from(ouvidoriaWorkflowTransitions).orderBy(asc(ouvidoriaWorkflowTransitions.domain), asc(ouvidoriaWorkflowTransitions.fromState))),
      ]);
      const actor = actorFor(req);
      const currentRoles = await rolesForUser(actor.id);
      res.json({
        types,
        units,
        subjects,
        categories,
        subjectCategories,
        unitSubjects,
        unitUsers,
        roles,
        availableUsers,
        deadlineRules,
        protocols,
        states,
        transitions,
        permissions: {
          canManage: canManageModuleConfiguration(actor.role, currentRoles),
          canViewAudit: canViewModuleAudit(actor.role, currentRoles),
        },
      });
    }),
  );

  router.get(
    `${moduleBase}/audit`,
    auditGuard,
    route(async (req, res) => {
      const events = await selectRows(db
        .select()
        .from(ouvidoriaAuditEvents)
        .orderBy(desc(ouvidoriaAuditEvents.createdAt))
        .limit(200));
      await recordReadAudit(req, "AUDIT_EVENTS", { returned: events.length });
      res.json(events);
    }),
  );

  router.post(`${moduleBase}/types`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const data = typeCreateSchema.parse(req.body);
    const id = randomUUID();
    const now = new Date();
    const record = { id, ...data, createdBy: actor.id, createdAt: now, updatedAt: now };
    await db.batch([
      db.insert(ouvidoriaManifestationTypes).values(record),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: "CONFIG_CREATED",
        entityType: "MANIFESTATION_TYPE",
        entityId: id,
        afterState: record,
      })),
    ]);
    const [created] = await selectRows(db.select().from(ouvidoriaManifestationTypes).where(eq(ouvidoriaManifestationTypes.id, id)));
    res.status(201).json(created);
  }));

  router.patch(`${moduleBase}/types/:id`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const id = uuidSchema.parse(req.params.id);
    const data = typeUpdateSchema.parse(req.body);
    if (!Object.keys(data).length) {
      res.status(400).json({ message: "Informe ao menos um campo para alteração." });
      return;
    }
    const [before] = await selectRows(db.select().from(ouvidoriaManifestationTypes).where(eq(ouvidoriaManifestationTypes.id, id)));
    if (!before) {
      res.status(404).json({ message: "Tipo de manifestação não encontrado." });
      return;
    }
    await db.batch([
      db.update(ouvidoriaManifestationTypes).set({ ...data, updatedAt: new Date() }).where(eq(ouvidoriaManifestationTypes.id, id)),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: "CONFIG_UPDATED",
        entityType: "MANIFESTATION_TYPE",
        entityId: id,
        beforeState: before,
        afterState: { ...before, ...data },
      })),
    ]);
    const [updated] = await selectRows(db.select().from(ouvidoriaManifestationTypes).where(eq(ouvidoriaManifestationTypes.id, id)));
    res.json(updated);
  }));

  router.post(`${moduleBase}/units`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const data = lookupCreateSchema.parse(req.body);
    const id = randomUUID();
    const now = new Date();
    const record = { id, ...data, description: cleanText(data.description), createdBy: actor.id, createdAt: now, updatedAt: now };
    await db.batch([
      db.insert(ouvidoriaAdministrativeUnits).values(record),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: "CONFIG_CREATED", entityType: "ADMINISTRATIVE_UNIT", entityId: id, afterState: record,
      })),
    ]);
    const [created] = await selectRows(db.select().from(ouvidoriaAdministrativeUnits).where(eq(ouvidoriaAdministrativeUnits.id, id)));
    res.status(201).json(created);
  }));

  router.patch(`${moduleBase}/units/:id`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const id = uuidSchema.parse(req.params.id);
    const data = lookupUpdateSchema.parse(req.body);
    if (!Object.keys(data).length) {
      res.status(400).json({ message: "Informe ao menos um campo para alteração." });
      return;
    }
    const [before] = await selectRows(db.select().from(ouvidoriaAdministrativeUnits).where(eq(ouvidoriaAdministrativeUnits.id, id)));
    if (!before) {
      res.status(404).json({ message: "Unidade não encontrada." });
      return;
    }
    const update = { ...data, ...(data.description !== undefined ? { description: cleanText(data.description) } : {}), updatedAt: new Date() };
    await db.batch([
      db.update(ouvidoriaAdministrativeUnits).set(update).where(eq(ouvidoriaAdministrativeUnits.id, id)),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: "CONFIG_UPDATED", entityType: "ADMINISTRATIVE_UNIT", entityId: id, beforeState: before, afterState: { ...before, ...update },
      })),
    ]);
    const [updated] = await selectRows(db.select().from(ouvidoriaAdministrativeUnits).where(eq(ouvidoriaAdministrativeUnits.id, id)));
    res.json(updated);
  }));

  router.post(`${moduleBase}/subjects`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const data = lookupCreateSchema.parse(req.body);
    const id = randomUUID();
    const now = new Date();
    const record = { id, ...data, description: cleanText(data.description), createdBy: actor.id, createdAt: now, updatedAt: now };
    await db.batch([
      db.insert(ouvidoriaSubjects).values(record),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: "CONFIG_CREATED", entityType: "SUBJECT", entityId: id, afterState: record,
      })),
    ]);
    const [created] = await selectRows(db.select().from(ouvidoriaSubjects).where(eq(ouvidoriaSubjects.id, id)));
    res.status(201).json(created);
  }));

  router.patch(`${moduleBase}/subjects/:id`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const id = uuidSchema.parse(req.params.id);
    const data = lookupUpdateSchema.parse(req.body);
    if (!Object.keys(data).length) {
      res.status(400).json({ message: "Informe ao menos um campo para alteração." });
      return;
    }
    const [before] = await selectRows(db.select().from(ouvidoriaSubjects).where(eq(ouvidoriaSubjects.id, id)));
    if (!before) {
      res.status(404).json({ message: "Assunto não encontrado." });
      return;
    }
    const update = { ...data, ...(data.description !== undefined ? { description: cleanText(data.description) } : {}), updatedAt: new Date() };
    await db.batch([
      db.update(ouvidoriaSubjects).set(update).where(eq(ouvidoriaSubjects.id, id)),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: "CONFIG_UPDATED", entityType: "SUBJECT", entityId: id, beforeState: before, afterState: { ...before, ...update },
      })),
    ]);
    const [updated] = await selectRows(db.select().from(ouvidoriaSubjects).where(eq(ouvidoriaSubjects.id, id)));
    res.json(updated);
  }));

  router.post(`${moduleBase}/categories`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const data = lookupCreateSchema.parse(req.body);
    const id = randomUUID();
    const now = new Date();
    const record = { id, ...data, description: cleanText(data.description), createdBy: actor.id, createdAt: now, updatedAt: now };
    await db.batch([
      db.insert(ouvidoriaCategories).values(record),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: "CONFIG_CREATED", entityType: "CATEGORY", entityId: id, afterState: record,
      })),
    ]);
    const [created] = await selectRows(db.select().from(ouvidoriaCategories).where(eq(ouvidoriaCategories.id, id)));
    res.status(201).json(created);
  }));

  router.patch(`${moduleBase}/categories/:id`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const id = uuidSchema.parse(req.params.id);
    const data = lookupUpdateSchema.parse(req.body);
    if (!Object.keys(data).length) {
      res.status(400).json({ message: "Informe ao menos um campo para alteração." });
      return;
    }
    const [before] = await selectRows(db.select().from(ouvidoriaCategories).where(eq(ouvidoriaCategories.id, id)));
    if (!before) {
      res.status(404).json({ message: "Categoria não encontrada." });
      return;
    }
    const update = { ...data, ...(data.description !== undefined ? { description: cleanText(data.description) } : {}), updatedAt: new Date() };
    await db.batch([
      db.update(ouvidoriaCategories).set(update).where(eq(ouvidoriaCategories.id, id)),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: "CONFIG_UPDATED", entityType: "CATEGORY", entityId: id, beforeState: before, afterState: { ...before, ...update },
      })),
    ]);
    const [updated] = await selectRows(db.select().from(ouvidoriaCategories).where(eq(ouvidoriaCategories.id, id)));
    res.json(updated);
  }));

  const relationshipSchema = z.object({
    unitId: uuidSchema,
    subjectId: uuidSchema,
    active: z.boolean().default(true),
  }).strict();
  router.put(`${moduleBase}/unit-subjects`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const data = relationshipSchema.parse(req.body);
    const [before] = await selectRows(db.select().from(ouvidoriaUnitSubjects).where(
      and(eq(ouvidoriaUnitSubjects.unitId, data.unitId), eq(ouvidoriaUnitSubjects.subjectId, data.subjectId)),
    ));
    const id = before?.id ?? randomUUID();
    const now = new Date();
    const values = { id, ...data, createdBy: before?.createdBy ?? actor.id, createdAt: before?.createdAt ?? now, updatedAt: now };
    const operation = db
      .insert(ouvidoriaUnitSubjects)
      .values(values)
      .onConflictDoUpdate({
        target: [ouvidoriaUnitSubjects.unitId, ouvidoriaUnitSubjects.subjectId],
        set: { active: data.active, updatedAt: now },
      });
    await db.batch([
      operation,
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: before ? "RELATIONSHIP_UPDATED" : "RELATIONSHIP_CREATED",
        entityType: "UNIT_SUBJECT",
        entityId: id,
        beforeState: before ?? null,
        afterState: values,
      })),
    ]);
    const [saved] = await selectRows(db.select().from(ouvidoriaUnitSubjects).where(eq(ouvidoriaUnitSubjects.id, id)));
    res.json(saved);
  }));

  const subjectCategorySchema = z.object({
    subjectId: uuidSchema,
    categoryId: uuidSchema,
    active: z.boolean().default(true),
  }).strict();
  router.put(`${moduleBase}/subject-categories`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const data = subjectCategorySchema.parse(req.body);
    const [before] = await selectRows(db.select().from(ouvidoriaSubjectCategories).where(
      and(eq(ouvidoriaSubjectCategories.subjectId, data.subjectId), eq(ouvidoriaSubjectCategories.categoryId, data.categoryId)),
    ));
    const id = before?.id ?? randomUUID();
    const now = new Date();
    const values = { id, ...data, createdBy: before?.createdBy ?? actor.id, createdAt: before?.createdAt ?? now };
    await db.batch([
      db.insert(ouvidoriaSubjectCategories).values(values).onConflictDoUpdate({
        target: [ouvidoriaSubjectCategories.subjectId, ouvidoriaSubjectCategories.categoryId],
        set: { active: data.active },
      }),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: before ? "RELATIONSHIP_UPDATED" : "RELATIONSHIP_CREATED",
        entityType: "SUBJECT_CATEGORY",
        entityId: id,
        beforeState: before ?? null,
        afterState: values,
      })),
    ]);
    const [saved] = await selectRows(db.select().from(ouvidoriaSubjectCategories).where(eq(ouvidoriaSubjectCategories.id, id)));
    res.json(saved);
  }));

  const unitUserSchema = z.object({
    unitId: uuidSchema,
    userId: z.string().trim().min(1).max(255),
    active: z.boolean().default(true),
  }).strict();
  router.put(`${moduleBase}/unit-users`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const data = unitUserSchema.parse(req.body);
    const [before] = await selectRows(db.select().from(ouvidoriaUnitUsers).where(
      and(eq(ouvidoriaUnitUsers.unitId, data.unitId), eq(ouvidoriaUnitUsers.userId, data.userId)),
    ));
    const id = before?.id ?? randomUUID();
    const now = new Date();
    const values = {
      id,
      ...data,
      assignedBy: before?.assignedBy ?? actor.id,
      createdAt: before?.createdAt ?? now,
      updatedAt: now,
    };
    await db.batch([
      db.insert(ouvidoriaUnitUsers).values(values).onConflictDoUpdate({
        target: [ouvidoriaUnitUsers.unitId, ouvidoriaUnitUsers.userId],
        set: { active: data.active, updatedAt: now },
      }),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: before ? "ASSIGNMENT_UPDATED" : "ASSIGNMENT_CREATED",
        entityType: "UNIT_USER",
        entityId: id,
        beforeState: before ?? null,
        afterState: values,
      })),
    ]);
    const [saved] = await selectRows(db.select().from(ouvidoriaUnitUsers).where(eq(ouvidoriaUnitUsers.id, id)));
    res.json(saved);
  }));

  const roleCreateSchema = z.object({
    userId: z.string().trim().min(1).max(255),
    roleName: z.string().refine(isModuleRole, "Papel funcional inválido."),
    unitId: uuidSchema.nullable().optional(),
  }).strict();
  router.post(`${moduleBase}/roles`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const data = roleCreateSchema.parse(req.body);
    if (data.roleName === "UNIT_RESPONSIBLE" && !data.unitId) {
      res.status(400).json({ message: "O papel UNIT_RESPONSIBLE exige uma unidade." });
      return;
    }
    const id = randomUUID();
    const record = {
      id,
      userId: data.userId,
      roleName: data.roleName,
      unitId: data.unitId ?? null,
      scopeKey: data.unitId ?? "*",
      active: true,
      grantedBy: actor.id,
      createdAt: new Date(),
      revokedAt: null,
    };
    await db.batch([
      db.insert(ouvidoriaModuleRoles).values(record),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: "ROLE_GRANTED", entityType: "MODULE_ROLE", entityId: id, afterState: record,
      })),
    ]);
    const [created] = await selectRows(db.select().from(ouvidoriaModuleRoles).where(eq(ouvidoriaModuleRoles.id, id)));
    res.status(201).json(created);
  }));

  router.patch(`${moduleBase}/roles/:id/revoke`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const id = uuidSchema.parse(req.params.id);
    const [before] = await selectRows(db.select().from(ouvidoriaModuleRoles).where(eq(ouvidoriaModuleRoles.id, id)));
    if (!before) {
      res.status(404).json({ message: "Papel não encontrado." });
      return;
    }
    if (!before.active) {
      res.json(before);
      return;
    }
    const update = { active: false, revokedAt: new Date() };
    await db.batch([
      db.update(ouvidoriaModuleRoles).set(update).where(eq(ouvidoriaModuleRoles.id, id)),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: "ROLE_REVOKED", entityType: "MODULE_ROLE", entityId: id, beforeState: before, afterState: { ...before, ...update },
      })),
    ]);
    const [updated] = await selectRows(db.select().from(ouvidoriaModuleRoles).where(eq(ouvidoriaModuleRoles.id, id)));
    res.json(updated);
  }));

  const deadlineSchema = z.object({
    domain: domainSchema,
    manifestationTypeId: uuidSchema.nullable().optional(),
    initialDays: z.coerce.number().int().min(1).max(3650),
    extensionDays: z.coerce.number().int().min(0).max(3650).default(0),
    extensionRequiresReason: z.boolean().default(true),
    effectiveFrom: z.coerce.date(),
    justification: z.string().trim().min(8).max(2000),
  }).strict();
  router.post(`${moduleBase}/deadline-rules`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const data = deadlineSchema.parse(req.body);
    if (data.manifestationTypeId) {
      const [type] = await selectRows(db.select().from(ouvidoriaManifestationTypes).where(
        and(eq(ouvidoriaManifestationTypes.id, data.manifestationTypeId), eq(ouvidoriaManifestationTypes.domain, data.domain)),
      ));
      if (!type) {
        res.status(400).json({ message: "O tipo não pertence ao domínio selecionado." });
        return;
      }
    }
    const matchingRules = await selectRows(db
      .select()
      .from(ouvidoriaDeadlineRules)
      .where(eq(ouvidoriaDeadlineRules.domain, data.domain)));
    const currentVersion = matchingRules
      .filter((rule) => (rule.manifestationTypeId ?? null) === (data.manifestationTypeId ?? null))
      .reduce((version, rule) => Math.max(version, rule.version), 0);
    const id = randomUUID();
    const record = {
      id,
      ...data,
      manifestationTypeId: data.manifestationTypeId ?? null,
      scopeKey: data.manifestationTypeId ?? "*",
      version: currentVersion + 1,
      createdBy: actor.id,
      createdAt: new Date(),
    };
    await db.batch([
      db.insert(ouvidoriaDeadlineRules).values(record),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: "DEADLINE_RULE_CREATED", entityType: "DEADLINE_RULE", entityId: id, afterState: record,
      })),
    ]);
    const [created] = await selectRows(db.select().from(ouvidoriaDeadlineRules).where(eq(ouvidoriaDeadlineRules.id, id)));
    res.status(201).json(created);
  }));

  const protocolSchema = z.object({
    prefix: z.string().trim().min(2).max(8).regex(/^[A-Z0-9]+$/),
    randomCodeLength: z.coerce.number().int().min(6).max(12),
    alphabet: z.string().trim().min(16).max(40).regex(/^[A-Z2-9]+$/),
    privacyPolicyUrl: z.string().trim().max(2048).url().regex(/^https:\/\//i).nullable().optional(),
  }).strict();
  router.patch(`${moduleBase}/protocols/:domain`, moduleAdminGuard, route(async (req, res) => {
    const actor = actorFor(req);
    const domain = domainSchema.parse(req.params.domain);
    const data = protocolSchema.parse(req.body);
    if (new Set(data.alphabet).size !== data.alphabet.length) {
      res.status(400).json({ message: "O alfabeto não pode conter caracteres repetidos." });
      return;
    }
    const [before] = await selectRows(db.select().from(ouvidoriaProtocolConfigurations).where(
      eq(ouvidoriaProtocolConfigurations.domain, domain),
    ));
    if (!before) {
      res.status(404).json({ message: "Configuração de protocolo não encontrada." });
      return;
    }
    const update = { ...data, updatedBy: actor.id, updatedAt: new Date() };
    await db.batch([
      db.update(ouvidoriaProtocolConfigurations).set(update).where(eq(ouvidoriaProtocolConfigurations.domain, domain)),
      db.insert(ouvidoriaAuditEvents).values(auditValues(req, actor.id, {
        action: "PROTOCOL_CONFIG_UPDATED", entityType: "PROTOCOL_CONFIGURATION", entityId: domain,
        beforeState: before, afterState: { ...before, ...update },
      })),
    ]);
    const [updated] = await selectRows(db.select().from(ouvidoriaProtocolConfigurations).where(
      eq(ouvidoriaProtocolConfigurations.domain, domain),
    ));
    res.json(updated);
  }));

  app.use(
    "/api/ouvidoria-esic",
    createStaffManifestationRouter(
      new DrizzleManifestationStore(),
      [requireAuth, moduleAccessGuard],
      async (req): Promise<ManifestationStaffContext | undefined> => {
        const actor = (req as AuthenticatedRequest).ouvidoriaActor;
        if (!actor) return undefined;
        const [roles, assignments] = await Promise.all([
          selectRows(db.select({ roleName: ouvidoriaModuleRoles.roleName, unitId: ouvidoriaModuleRoles.unitId })
            .from(ouvidoriaModuleRoles)
            .where(and(eq(ouvidoriaModuleRoles.userId, actor.id), eq(ouvidoriaModuleRoles.active, true)))),
          selectRows(db.select({ unitId: ouvidoriaUnitUsers.unitId })
            .from(ouvidoriaUnitUsers)
            .where(and(eq(ouvidoriaUnitUsers.userId, actor.id), eq(ouvidoriaUnitUsers.active, true)))),
        ]);
        return {
          userId: actor.id,
          globalRole: actor.role,
          roles,
          assignedUnitIds: assignments.map(({ unitId }) => unitId),
        };
      },
      (input) => new PrivateCitizenAttachmentStorage().openForManifestation(input),
      sendManifestationStatusChangedEmail,
      {
        sql: createPublicSqlAdapter((text, params) => neonSql(text, params)),
        storage: new PrivateCitizenAttachmentStorage(),
      },
    ),
  );
  app.use(router);
}
