import type { InstitutionalMembership, Municipality, Organization } from "./types";

export type InstitutionalRole =
  | "institutional_admin"
  | "legislative_manager"
  | "parliamentarian"
  | "legislative_technical"
  | "executive_manager"
  | "executive_technical"
  | "internal_control"
  | "institutional_readonly"
  | "public_readonly";

export type AuthorizationAction = string;
export type AuthorizationResource = {
  type: string;
  id: string;
  municipalityId: string;
  organizationId: string;
  state?: string;
};

/** User ID must come from the caller's already-authenticated identity, never request input. */
export type AuthenticatedInstitutionalIdentity = {
  userId: string;
  authenticated: boolean;
};

/** Chosen explicitly for each operation; a user's other memberships grant nothing here. */
export type InstitutionalAuthorizationContext = {
  membershipId: string;
  municipalityId: string;
  organizationId: string;
  role: InstitutionalRole;
};

export type AuthorizationRule = {
  resourceType: string;
  action: AuthorizationAction;
  allowedStates?: readonly string[];
  allowedOrganizationKinds?: readonly Organization["kind"][];
};

/** No built-in grants: callers must supply an explicitly approved role/rule map. */
export type AuthorizationPolicy = Readonly<
  Partial<Record<InstitutionalRole, readonly AuthorizationRule[]>>
>;

export type AuthorizationReason =
  | "ALLOWED"
  | "IDENTITY_MISSING"
  | "CONTEXT_MISSING"
  | "MEMBERSHIP_NOT_FOUND"
  | "MEMBERSHIP_INACTIVE"
  | "ORGANIZATION_NOT_FOUND"
  | "MUNICIPALITY_NOT_FOUND"
  | "CONTEXT_SCOPE_MISMATCH"
  | "RESOURCE_SCOPE_MISMATCH"
  | "PERMISSION_NOT_CONFIGURED"
  | "RESOURCE_STATE_NOT_ALLOWED"
  | "ORGANIZATION_KIND_NOT_ALLOWED";

export type AuthorizationDecision = {
  userId: string | null;
  municipalityId: string | null;
  organizationId: string | null;
  action: AuthorizationAction;
  resourceType: string;
  resourceId: string;
  allowed: boolean;
  reason: AuthorizationReason;
  decidedAt: string;
  correlationId: string;
};

export type AuthorizationInput = {
  identity: AuthenticatedInstitutionalIdentity | null;
  context: InstitutionalAuthorizationContext | null;
  membership: InstitutionalMembership | null;
  municipality: Municipality | null;
  organization: Organization | null;
  resource: AuthorizationResource;
  action: AuthorizationAction;
  policy: AuthorizationPolicy;
  /** Supplied by the caller for deterministic, testable policy evaluation. */
  now: string;
  correlationId: string;
};

/**
 * Pure RBAC + institutional-scope check. A result is an evaluation record, not
 * a persisted audit event and not an authentication/session integration.
 */
export function evaluateAuthorization(input: AuthorizationInput): AuthorizationDecision {
  const { identity, context, resource } = input;
  let reason: AuthorizationReason = "PERMISSION_NOT_CONFIGURED";
  const now = Date.parse(input.now);
  const validEnvelope = Number.isFinite(now) &&
    input.correlationId.trim().length > 0 &&
    input.action.trim().length > 0 &&
    resource.type.trim().length > 0 &&
    resource.id.trim().length > 0;
  if (!identity?.authenticated || !identity.userId.trim()) reason = "IDENTITY_MISSING";
  else if (!validEnvelope) reason = "CONTEXT_MISSING";
  else if (!context) reason = "CONTEXT_MISSING";
  else if (!input.membership || input.membership.id !== context.membershipId ||
    input.membership.userId !== identity.userId ||
    input.membership.organizationId !== context.organizationId) reason = "MEMBERSHIP_NOT_FOUND";
  else if (input.membership.status !== "active" ||
    !Number.isFinite(Date.parse(input.membership.validFrom)) ||
    (input.membership.validUntil !== null && !Number.isFinite(Date.parse(input.membership.validUntil))) ||
    Date.parse(input.membership.validFrom) > now ||
    (input.membership.validUntil !== null && Date.parse(input.membership.validUntil) < now))
    reason = "MEMBERSHIP_INACTIVE";
  else if (!input.municipality) reason = "MUNICIPALITY_NOT_FOUND";
  else if (!input.organization) reason = "ORGANIZATION_NOT_FOUND";
  else if (input.organization.municipalityId !== input.municipality.id)
    reason = "CONTEXT_SCOPE_MISMATCH";
  else if (input.municipality.id !== context.municipalityId ||
    input.organization.id !== context.organizationId) reason = "CONTEXT_SCOPE_MISMATCH";
  else if (resource.municipalityId !== context.municipalityId ||
    resource.organizationId !== context.organizationId) reason = "RESOURCE_SCOPE_MISMATCH";
  else {
    const rules = input.policy[context.role] ?? [];
    const candidates = rules.filter(rule =>
      rule.resourceType === resource.type && rule.action === input.action,
    );
    if (candidates.length === 0) reason = "PERMISSION_NOT_CONFIGURED";
    else if (!candidates.some(rule =>
      (rule.allowedStates === undefined ||
        (resource.state !== undefined && rule.allowedStates.includes(resource.state))) &&
      (rule.allowedOrganizationKinds === undefined ||
        rule.allowedOrganizationKinds.includes(input.organization!.kind)),
    )) {
      const stateMatches = candidates.some(rule =>
        rule.allowedOrganizationKinds === undefined ||
        rule.allowedOrganizationKinds.includes(input.organization!.kind),
      );
      reason = stateMatches ? "RESOURCE_STATE_NOT_ALLOWED" : "ORGANIZATION_KIND_NOT_ALLOWED";
    } else reason = "ALLOWED";
  }
  return {
    userId: identity?.authenticated ? identity.userId : null,
    municipalityId: context?.municipalityId ?? null,
    organizationId: context?.organizationId ?? null,
    action: input.action,
    resourceType: resource.type,
    resourceId: resource.id,
    allowed: reason === "ALLOWED",
    reason,
    decidedAt: input.now,
    correlationId: input.correlationId,
  };
}
