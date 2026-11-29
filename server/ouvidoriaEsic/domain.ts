import { createHash, randomInt, randomBytes } from "node:crypto";

export const manifestationDomains = ["OUVIDORIA", "ESIC"] as const;
export type ManifestationDomain = (typeof manifestationDomains)[number];

export const moduleRoles = [
  "OUVIDORIA_ADMIN",
  "OUVIDORIA_GESTOR",
  "OUVIDORIA_ATENDENTE",
  "SIC_GESTOR",
  "SIC_ATENDENTE",
  "UNIT_RESPONSIBLE",
  "AUDITOR",
] as const;
export type ModuleRole = (typeof moduleRoles)[number];

export type StaffRoleAssignment = { roleName: string; unitId: string | null };
export type ManifestationAccessContext = {
  globalRole: string | null;
  roles: readonly StaffRoleAssignment[];
  assignedUnitIds: readonly string[];
};

export function canAccessManifestation(
  context: ManifestationAccessContext,
  domain: ManifestationDomain,
  unitId: string | null,
): boolean {
  if (context.globalRole === "admin" || context.roles.some((role) => role.roleName === "OUVIDORIA_ADMIN")) {
    return true;
  }
  const fullDomainRole = domain === "OUVIDORIA" ? "OUVIDORIA_GESTOR" : "SIC_GESTOR";
  if (context.roles.some((role) => role.roleName === fullDomainRole && role.unitId === null)) {
    return true;
  }
  if (!unitId) return false;

  const scopedRoles = context.roles.filter((role) => {
    if (role.unitId !== unitId) return false;
    return role.roleName === "UNIT_RESPONSIBLE" ||
      (domain === "OUVIDORIA" && role.roleName === "OUVIDORIA_GESTOR") ||
      (domain === "ESIC" && role.roleName === "SIC_GESTOR") ||
      (domain === "OUVIDORIA" && role.roleName === "OUVIDORIA_ATENDENTE") ||
      (domain === "ESIC" && role.roleName === "SIC_ATENDENTE");
  });
  if (scopedRoles.length) return true;

  const hasDomainAttendantRole = context.roles.some((role) =>
    domain === "OUVIDORIA" ? role.roleName === "OUVIDORIA_ATENDENTE" : role.roleName === "SIC_ATENDENTE",
  );
  return hasDomainAttendantRole && context.assignedUnitIds.includes(unitId);
}

export function hasModuleAccess(globalRole: string | null | undefined, roles: readonly string[]): boolean {
  return globalRole === "admin" || roles.some((role) => moduleRoles.includes(role as ModuleRole));
}

export function canManageModuleConfiguration(
  globalRole: string | null | undefined,
  roles: readonly string[],
): boolean {
  return globalRole === "admin" || roles.includes("OUVIDORIA_ADMIN");
}

export function canViewModuleAudit(
  globalRole: string | null | undefined,
  roles: readonly string[],
): boolean {
  return globalRole === "admin" || roles.includes("OUVIDORIA_ADMIN") || roles.includes("AUDITOR");
}

export function canViewManifestationQueue(
  globalRole: string | null | undefined,
  roles: readonly string[],
): boolean {
  return globalRole === "admin" || roles.some((role) =>
    role === "OUVIDORIA_ADMIN" ||
    role === "OUVIDORIA_GESTOR" ||
    role === "OUVIDORIA_ATENDENTE" ||
    role === "SIC_GESTOR" ||
    role === "SIC_ATENDENTE" ||
    role === "UNIT_RESPONSIBLE",
  );
}

export function isManifestationDomain(value: unknown): value is ManifestationDomain {
  return typeof value === "string" && manifestationDomains.includes(value as ManifestationDomain);
}

export function isModuleRole(value: unknown): value is ModuleRole {
  return typeof value === "string" && moduleRoles.includes(value as ModuleRole);
}

export function canTransition(
  transitions: readonly { domain: string; fromState: string; toState: string; adminOnly: boolean }[],
  domain: ManifestationDomain,
  fromState: string,
  toState: string,
  isAdmin: boolean,
): boolean {
  return transitions.some(
    (transition) =>
      transition.domain === domain &&
      transition.fromState === fromState &&
      transition.toState === toState &&
      (!transition.adminOnly || isAdmin),
  );
}

const protocolAlphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function generatePublicProtocol(
  domain: ManifestationDomain,
  year: number,
  codeLength = 6,
  alphabet = protocolAlphabet,
  configuredPrefix?: string,
): string {
  if (!Number.isInteger(year) || year < 2000 || year > 9999) {
    throw new Error("Ano inválido para protocolo");
  }
  if (!Number.isInteger(codeLength) || codeLength < 6 || codeLength > 12) {
    throw new Error("Tamanho do protocolo deve estar entre 6 e 12 caracteres");
  }
  if (alphabet.length < 16 || new Set(alphabet).size !== alphabet.length) {
    throw new Error("Alfabeto de protocolo inválido");
  }
  const prefix = configuredPrefix ?? (domain === "OUVIDORIA" ? "OUV" : "SIC");
  if (!/^[A-Z0-9]{2,8}$/.test(prefix)) {
    throw new Error("Prefixo de protocolo inválido");
  }
  const suffix = Array.from({ length: codeLength }, () => alphabet[randomInt(alphabet.length)]).join("");
  return `${prefix}-${year}-${suffix}`;
}

export function generateAccessKey(): string {
  return randomBytes(32).toString("base64url");
}

export function hashAccessKey(accessKey: string): string {
  return createHash("sha256").update(accessKey, "utf8").digest("hex");
}

const millisecondsPerDay = 24 * 60 * 60 * 1000;

export type DeadlineStatus = "NO_PRAZO" | "ATENCAO" | "VENCE_HOJE" | "VENCIDO";

export function calculateBaseDeadline(
  openedAt: Date,
  days: number,
  now = new Date(),
): { legalDueAt: Date; currentDueAt: Date; remainingDays: number; deadlineStatus: DeadlineStatus } {
  if (!Number.isFinite(openedAt.getTime()) || !Number.isInteger(days) || days < 1) {
    throw new Error("Data de abertura ou prazo inválido");
  }
  const legalDueAt = new Date(openedAt.getTime() + days * millisecondsPerDay);
  const remainingDays = Math.ceil((legalDueAt.getTime() - now.getTime()) / millisecondsPerDay);
  const deadlineStatus: DeadlineStatus =
    remainingDays < 0 ? "VENCIDO" : remainingDays === 0 ? "VENCE_HOJE" : remainingDays <= 3 ? "ATENCAO" : "NO_PRAZO";
  return { legalDueAt, currentDueAt: legalDueAt, remainingDays, deadlineStatus };
}