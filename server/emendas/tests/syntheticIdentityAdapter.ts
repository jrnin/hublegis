import {
  evaluateAuthorization,
  type AuthorizationAction,
  type AuthorizationDecision,
  type AuthorizationPolicy,
  type AuthorizationResource,
  type AuthenticatedInstitutionalIdentity,
  type InstitutionalAuthorizationContext,
  type InstitutionalRole,
} from "../domain/authorization";
import type { InstitutionalMembership, Municipality, Organization } from "../domain/types";

/** Test-only in-memory adapter. It is never registered with the application. */
export type SyntheticIdentityFixture = {
  identity: AuthenticatedInstitutionalIdentity | null;
  memberships: readonly InstitutionalMembership[];
  municipalities: readonly Municipality[];
  organizations: readonly Organization[];
  rolesByMembership: Readonly<Record<string, InstitutionalRole>>;
};

export function evaluateSyntheticIdentity(input: {
  fixture: SyntheticIdentityFixture;
  selectedContext: InstitutionalAuthorizationContext | null;
  resource: AuthorizationResource;
  action: AuthorizationAction;
  policy: AuthorizationPolicy;
  now: string;
  correlationId: string;
}): AuthorizationDecision {
  const { fixture, selectedContext } = input;
  const membership = selectedContext
    ? fixture.memberships.find(item => item.id === selectedContext.membershipId) ?? null
    : null;
  const organization = selectedContext
    ? fixture.organizations.find(item => item.id === selectedContext.organizationId) ?? null
    : null;
  const municipality = selectedContext
    ? fixture.municipalities.find(item => item.id === selectedContext.municipalityId) ?? null
    : null;
  const context = selectedContext && fixture.rolesByMembership[selectedContext.membershipId]
    ? { ...selectedContext, role: fixture.rolesByMembership[selectedContext.membershipId] }
    : selectedContext;

  return evaluateAuthorization({
    identity: fixture.identity,
    context,
    membership,
    municipality,
    organization,
    resource: input.resource,
    action: input.action,
    policy: input.policy,
    now: input.now,
    correlationId: input.correlationId,
  });
}
