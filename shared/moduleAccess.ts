import { z } from "zod";

export const profileLabels = {
  admin: "Administrador",
  restricted: "Restrito",
  councilor: "Vereador",
  executive: "Prefeitura",
} as const;
export type AccessProfile = keyof typeof profileLabels;
export const configurableProfiles = ["restricted", "councilor", "executive"] as const;

/** Module access is an outer boundary, never a replacement for domain authority. */
export const accessModules = [
  { id: "dashboard", label: "Dashboard", path: "/dashboard" },
  { id: "sessions", label: "Gestão de Sessões", path: "/gestao-sessoes" },
  { id: "events", label: "Eventos", path: "/events" },
  { id: "activities", label: "Atividades legislativas", path: "/activities" },
  { id: "documents", label: "Documentos", path: "/documents" },
  { id: "procurement", label: "Licitações", path: "/procurement" },
  { id: "emendas", label: "Emendas Impositivas", path: "/emendas" },
  { id: "ombudsman", label: "Ouvidoria & e-SIC", path: "/ouvidoria-esic" },
  { id: "ratings", label: "Avaliações", path: "/service-ratings" },
  { id: "forms", label: "Formulários", path: "/formularios" },
  { id: "images", label: "Imagens", path: "/images" },
  { id: "users", label: "Usuários", path: "/users" },
  { id: "committees", label: "Comissões", path: "/committees" },
  { id: "councilors", label: "Vereadores", path: "/councilors" },
  { id: "boards", label: "Mesa Diretora", path: "/boards" },
  { id: "legislatures", label: "Legislaturas", path: "/legislatures" },
  { id: "settings", label: "Configurações", path: "/settings" },
  { id: "news", label: "Notícias", path: "/news" },
  { id: "backup", label: "Backup e ferramentas do sistema", path: "/backup" },
] as const;

export const sessionAccessModules = [
  { id: "session-agendas", label: "Gestão de pautas", path: "/gestao-sessoes/pautas" },
  { id: "session-attendance", label: "Gestão de presença", path: "/gestao-sessoes/presenca" },
  { id: "session-board", label: "Mesa diretora", path: "/gestao-sessoes/mesa-diretora" },
  { id: "session-councilor-panel", label: "Painel do vereador", path: "/gestao-sessoes/painel-vereador" },
  { id: "session-public-panel", label: "Painel público do plenário", path: "/gestao-sessoes/painel-publico" },
  { id: "session-results", label: "Resultados e transparência", path: "/gestao-sessoes/resultados" },
  { id: "session-command-center", label: "Central de Comando", path: "/gestao-sessoes/central-comando" },
  { id: "session-speakers", label: "Gestão de Oradores", path: "/gestao-sessoes/oradores" },
  { id: "session-voting", label: "Votação Eletrônica", path: "/gestao-sessoes/votacao-eletronica" },
  { id: "session-reports", label: "Atas e Relatórios", path: "/gestao-sessoes/atas-relatorios" },
] as const;

export const allAccessModules = [...accessModules, ...sessionAccessModules] as const;
export const configurableModules = [
  ...accessModules.filter(module => module.id !== "sessions"),
  ...sessionAccessModules,
] as const;
export type AccessModule = typeof allAccessModules[number]["id"];
export type SessionAccessModule = typeof sessionAccessModules[number]["id"];
const moduleId = z.enum([
  "dashboard", "sessions", "events", "activities", "documents", "procurement",
  "emendas", "ombudsman", "ratings", "forms", "images", "users", "committees",
  "councilors", "boards", "legislatures", "settings", "news", "backup",
  "session-agendas", "session-attendance", "session-board", "session-councilor-panel",
  "session-public-panel", "session-results", "session-command-center", "session-speakers",
  "session-voting", "session-reports",
]);
export const moduleAccessSchema = z.object({
  restricted: z.array(moduleId).max(allAccessModules.length),
  councilor: z.array(moduleId).max(allAccessModules.length),
  executive: z.array(moduleId).max(allAccessModules.length),
}).strict().refine(value => Object.values(value).every(list => new Set(list).size === list.length), "Módulos duplicados");
export type ModuleAccessConfig = z.infer<typeof moduleAccessSchema>;
export const updateModuleAccessSchema = z.object({
  revision: z.number().int().nonnegative(),
  permissions: moduleAccessSchema,
}).strict();
export interface ModuleAccessSettings {
  revision: number;
  permissions: ModuleAccessConfig;
}
const sessionModuleIds = sessionAccessModules.map(module => module.id);
export function normalizeSessionPermissions(modules: AccessModule[]): AccessModule[] {
  if (!modules.includes("sessions")) return [...modules];
  const expanded = [...modules];
  for (const module of sessionModuleIds) {
    if (!expanded.includes(module)) expanded.push(module);
  }
  return expanded;
}
export function normalizeModuleAccess(config: ModuleAccessConfig): ModuleAccessConfig {
  const withoutLegacyWildcard = (modules: AccessModule[]) => normalizeSessionPermissions(modules).filter(module => module !== "sessions");
  return {
    restricted: withoutLegacyWildcard(config.restricted),
    councilor: withoutLegacyWildcard(config.councilor),
    executive: withoutLegacyWildcard(config.executive),
  };
}
const defaultProfileModules = configurableModules.map(module => module.id) as AccessModule[];
export const defaultModuleAccess: ModuleAccessConfig = {
  restricted: [],
  councilor: [...defaultProfileModules],
  executive: [...defaultProfileModules],
};
export function allowedModules(role: string, config: ModuleAccessConfig): AccessModule[] {
  if (role === "admin") return allAccessModules.map(m => m.id);
  if (!configurableProfiles.includes(role as any)) return [];
  return normalizeSessionPermissions(config[role as keyof ModuleAccessConfig]);
}
const inPath = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);
export function moduleForPage(rawPath: string): AccessModule | undefined {
  const path = rawPath.split("?")[0];
  if (["/uploads-audit", "/object-storage-test", "/file-migration", "/object-storage-health",
    "/document-migration", "/orphaned-files", "/cloud-migration", "/system-backups"].some(p => inPath(path, p))) return "backup";
  const sessionModule = sessionAccessModules.find(module => inPath(path, module.path));
  if (sessionModule) return sessionModule.id;
  if (path === "/gestao-sessoes") return "sessions";
  if (inPath(path, "/gestao-sessoes")) return undefined;
  return accessModules.find(m => m.id !== "sessions" && inPath(path, m.path))?.id;
}

/** Explicit aliases keep alternative/legacy APIs behind the same boundary. */
export function modulesForApi(rawPath: string, method = "GET"): AccessModule[] | undefined {
  const path = rawPath.split("?")[0];
  if (inPath(path, "/api/public")) return undefined;
  const segment = path.split("/")[2];
  if (segment === "session-attendance") {
    const isCouncilorSelfService = method.toUpperCase() === "POST" && (
      path === "/api/session-attendance/justifications" ||
      /\/events\/[^/]+\/confirm$/.test(path)
    );
    return isCouncilorSelfService
      ? ["session-attendance", "session-councilor-panel", "session-command-center"]
      : ["session-attendance", "session-command-center"];
  }
  const aliases: Record<string, AccessModule[]> = {
    dashboard: ["dashboard"], events: ["events"],
    activities: ["activities"], "legislative-activities": ["activities"], legislative: ["activities"],
    documents: ["documents"], committees: ["committees"], councilors: ["councilors"],
    boards: ["boards"], legislatures: ["legislatures"], users: ["users"],
    news: ["news"], "news-link-options": ["news"], mentions: ["news"],
    procurement: ["procurement"], emendas: ["emendas"],
    "ouvidoria-esic": ["ombudsman"], "service-ratings": ["ratings"],
    surveys: ["forms"], formularios: ["forms"], forms: ["forms"],
    images: ["images"], "site-popups": ["images"],
    "session-agendas": ["session-agendas", "session-command-center"],
    "session-speakers": ["session-speakers", "session-command-center"],
    "session-voting": ["session-voting", "session-command-center"],
    "session-reports": ["session-reports", "session-command-center"],
    "activity-document-settings": ["activities", "documents", "settings"],
    objects: ["activities", "documents", "images", "news", "events"],
    system: ["backup"], "development-storage": ["backup"],
  };
  if (segment === "bulk-records") {
    if (path.includes("/activities")) return ["activities"];
    if (path.includes("/documents")) return ["documents"];
    return ["activities", "documents"];
  }
  if (segment === "files") {
    const kind = path.split("/")[3];
    return kind === "activities" || kind === "activity" ? ["activities"]
      : kind === "documents" || kind === "document" ? ["documents"] : ["activities", "documents"];
  }
  if (segment === "councilor-panel") {
    return inPath(path, "/api/councilor-panel/control")
      ? ["session-command-center", "session-speakers", "session-voting"]
      : ["session-councilor-panel"];
  }
  if (segment === "admin") {
    if (inPath(path, "/api/admin/ouvidoria-esic")) return ["ombudsman"];
    if (inPath(path, "/api/admin/images")) return ["images"];
    if (inPath(path, "/api/admin/service-ratings")) return ["ratings"];
    if (inPath(path, "/api/admin/site-popups")) return ["images"];
    if (inPath(path, "/api/admin/procurement")) return ["procurement"];
    if (inPath(path, "/api/admin/emendas")) return ["emendas"];
    if (inPath(path, "/api/admin/public-forms")) return ["forms"];
    if (inPath(path, "/api/admin/site-menus")) return ["settings"];
    return ["backup"];
  }
  return aliases[segment];
}
