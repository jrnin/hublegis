import { DomainError } from "../errors";
import { parseIntegrationEvent } from "../validators";
import type { IntegrationEvent } from "../types";

export function validateIntegrationEvent(value: unknown): IntegrationEvent {
  return parseIntegrationEvent(value);
}

/** Pure simulation only: returns repeated IDs without retaining or mutating events. */
export function duplicateEventIds(events: readonly IntegrationEvent[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const event of events) {
    if (seen.has(event.eventId)) duplicates.add(event.eventId);
    seen.add(event.eventId);
  }
  return Array.from(duplicates);
}

export function assertNoDuplicateEventIds(events: readonly IntegrationEvent[]): void {
  const duplicateIds = duplicateEventIds(events);
  if (duplicateIds.length > 0)
    throw new DomainError("DUPLICATE_EVENT", "A simulação contém identificadores de evento repetidos.");
}
