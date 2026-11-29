import type { ManifestationStaffContext } from "./manifestationApi";
import { canAccessManifestation, type ManifestationDomain } from "./domain";

export function canExtendDeadline(
  context: ManifestationStaffContext,
  domain: ManifestationDomain,
  unitId: string,
): boolean {
  if (!canAccessManifestation(context, domain, unitId)) return false;
  return context.globalRole === "admin" || context.roles.some((role) =>
    role.roleName === "OUVIDORIA_ADMIN" ||
    (role.roleName === (domain === "ESIC" ? "SIC_GESTOR" : "OUVIDORIA_GESTOR") &&
      (role.unitId === null || role.unitId === unitId)),
  );
}

export function remainingExtensionDays(snapshot: unknown, legalDueAt: Date, currentDueAt: Date): number {
  const days = snapshot && typeof snapshot === "object" && !Array.isArray(snapshot)
    ? (snapshot as Record<string, unknown>).extensionDays : undefined;
  if (typeof days !== "number" || !Number.isInteger(days) || days < 0 || days > 3650) return 0;
  const remaining = (legalDueAt.getTime() + days * 86400000 - currentDueAt.getTime()) / 86400000;
  return Number.isFinite(remaining) ? Math.max(0, Math.min(days, Math.floor(remaining))) : 0;
}