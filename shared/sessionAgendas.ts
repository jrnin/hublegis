import { z } from "zod";

export const sessionAgendaStatuses = [
  "rascunho",
  "revisao",
  "publicada",
  "execucao",
  "concluida",
  "arquivada",
  "cancelada",
] as const;

export type SessionAgendaStatus = (typeof sessionAgendaStatuses)[number];

export const sessionAgendaRoles = ["admin", "councilor", "executive"] as const;
export type SessionAgendaRole = (typeof sessionAgendaRoles)[number];
export const sessionAgendaRoleLabels: Record<SessionAgendaRole, string> = {
  admin: "Administrador",
  councilor: "Vereador",
  executive: "Executivo",
};

const agendaRoleListSchema = z.array(z.enum(sessionAgendaRoles)).max(sessionAgendaRoles.length)
  .refine((roles) => new Set(roles).size === roles.length, "Os perfis não podem se repetir.");

export const sessionAgendaPermissionsSchema = z.object({
  prepareRoles: agendaRoleListSchema,
  reviewRoles: agendaRoleListSchema,
  publishRoles: agendaRoleListSchema,
}).superRefine((permissions, context) => {
  for (const key of ["prepareRoles", "reviewRoles", "publishRoles"] as const) {
    if (!permissions[key].includes("admin")) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "O perfil de administrador deve permanecer autorizado.",
        path: [key],
      });
    }
  }
});

export type SessionAgendaPermissions = z.infer<typeof sessionAgendaPermissionsSchema>;

export const defaultSessionAgendaPermissions: SessionAgendaPermissions = {
  prepareRoles: ["admin"],
  reviewRoles: ["admin"],
  publishRoles: ["admin"],
};

export type SessionAgendaPermission = keyof SessionAgendaPermissions;

export function permissionForSessionAgendaTransition(action: string): SessionAgendaPermission | null {
  if (action === "submit_review") return "prepareRoles";
  if (["return_to_draft", "cancel", "start_execution", "complete", "archive"].includes(action)) {
    return "reviewRoles";
  }
  return null;
}

export function canUseSessionAgendaPermission(
  role: string | null | undefined,
  permission: SessionAgendaPermission,
  settings: SessionAgendaPermissions,
) {
  return role === "admin" || (
    sessionAgendaRoles.includes(role as SessionAgendaRole) &&
    settings[permission].includes(role as SessionAgendaRole)
  );
}

export const sessionAgendaStatusLabels: Record<SessionAgendaStatus, string> = {
  rascunho: "Rascunho",
  revisao: "Em revisão",
  publicada: "Publicada",
  execucao: "Em execução",
  concluida: "Concluída",
  arquivada: "Arquivada",
  cancelada: "Cancelada",
};

export const sessionAgendaItemSchema = z.object({
  id: z.string().trim().min(1).max(80),
  kind: z.enum(["activity", "document", "avulso"]),
  activityId: z.number().int().positive().optional().nullable(),
  documentId: z.number().int().positive().optional().nullable(),
  title: z.string().trim().max(400).default(""),
  appreciationType: z.enum(["leitura", "discussao", "votacao"]).default("leitura"),
  turn: z.string().trim().max(80).default(""),
  quorumRule: z.string().trim().max(240).default(""),
  author: z.string().trim().max(300).default(""),
  ementa: z.string().trim().max(4000).default(""),
  legalBasis: z.string().trim().max(2000).default(""),
});

export const sessionAgendaSectionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1, "Informe o nome da seção").max(160),
  items: z.array(sessionAgendaItemSchema).max(100),
});

export const sessionAgendaSectionsSchema = z.array(sessionAgendaSectionSchema).max(40).superRefine((sections, context) => {
  const sectionIds = new Set<string>();
  const itemIds = new Set<string>();
  sections.forEach((section, sectionIndex) => {
    if (sectionIds.has(section.id)) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "As seções precisam ter identificadores únicos.", path: [sectionIndex, "id"] });
    }
    sectionIds.add(section.id);
    section.items.forEach((item, itemIndex) => {
      if (itemIds.has(item.id)) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: "Os itens precisam ter identificadores únicos.", path: [sectionIndex, "items", itemIndex, "id"] });
      }
      itemIds.add(item.id);
      if (item.kind === "activity" && !item.activityId) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: "Selecione a matéria legislativa.", path: [sectionIndex, "items", itemIndex, "activityId"] });
      }
      if (item.kind === "document" && !item.documentId) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: "Selecione a versão do documento.", path: [sectionIndex, "items", itemIndex, "documentId"] });
      }
      if (item.kind !== "activity" && item.activityId) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: "A matéria deve ser usada em um item do tipo atividade.", path: [sectionIndex, "items", itemIndex, "activityId"] });
      }
      if (item.kind !== "document" && item.documentId) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: "O documento deve ser usado em um item do tipo documento.", path: [sectionIndex, "items", itemIndex, "documentId"] });
      }
      if (item.kind === "avulso" && !item.title.trim()) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: "Informe o título do item avulso.", path: [sectionIndex, "items", itemIndex, "title"] });
      }
    });
  });
});

export type SessionAgendaItem = z.infer<typeof sessionAgendaItemSchema>;
export type SessionAgendaSection = z.infer<typeof sessionAgendaSectionSchema>;

export const createSessionAgendaSchema = z.object({
  eventId: z.number().int().positive(),
});

export const updateSessionAgendaSchema = z.object({
  sections: sessionAgendaSectionsSchema,
  expectedRevision: z.number().int().nonnegative(),
});

export const sessionAgendaTransitionSchema = z.object({
  action: z.enum(["submit_review", "return_to_draft", "start_execution", "complete", "archive", "cancel"]),
  justification: z.string().trim().max(2000).optional().default(""),
  expectedRevision: z.number().int().nonnegative(),
}).superRefine((value, context) => {
  if (["return_to_draft", "cancel"].includes(value.action) && !value.justification) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Informe a justificativa.", path: ["justification"] });
  }
});

export function targetStatusForAgendaAction(
  current: SessionAgendaStatus,
  action: z.infer<typeof sessionAgendaTransitionSchema>["action"],
): SessionAgendaStatus | null {
  const transitions: Record<z.infer<typeof sessionAgendaTransitionSchema>["action"], [SessionAgendaStatus, SessionAgendaStatus]> = {
    submit_review: ["rascunho", "revisao"],
    return_to_draft: ["revisao", "rascunho"],
    start_execution: ["publicada", "execucao"],
    complete: ["execucao", "concluida"],
    archive: ["concluida", "arquivada"],
    cancel: ["rascunho", "cancelada"],
  };
  const [expected, next] = transitions[action];
  if (current === expected) return next;
  if (action === "cancel" && ["revisao", "publicada", "execucao"].includes(current)) return "cancelada";
  return null;
}
