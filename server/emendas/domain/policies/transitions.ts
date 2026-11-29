import { DomainError } from "../errors";
import type { AmendmentStatus, EventTransitionPolicy } from "../types";

/** There is deliberately no default/legal transition graph. Callers must provide approved policy. */
export function isTransitionAllowed(
  from: AmendmentStatus,
  to: AmendmentStatus,
  policy: EventTransitionPolicy,
): boolean {
  return from !== to && policy.some(([source, target]) => source === from && target === to);
}

export function assertTransitionAllowed(
  from: AmendmentStatus,
  to: AmendmentStatus,
  policy: EventTransitionPolicy,
): void {
  if (!isTransitionAllowed(from, to, policy))
    throw new DomainError("STATE_TRANSITION", "Transição não permitida pela política fornecida.");
}

/** Schema/aggregate version must increase; gaps remain a caller-owned policy decision. */
export function assertIncreasingVersion(previousVersion: number, nextVersion: number): void {
  if (!Number.isSafeInteger(previousVersion) || previousVersion < 0 ||
      !Number.isSafeInteger(nextVersion) || nextVersion <= previousVersion)
    throw new DomainError("VERSION", "A nova versão deve ser um inteiro seguro maior que a anterior.");
}
