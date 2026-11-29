import { sessionAgendaSectionsSchema } from "../../shared/sessionAgendas";
import { sessionReportSnapshotSchema, type SessionReportSnapshot } from "../../shared/sessionReports";

function readJson<T>(value: unknown, fallback: T): T {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return (value ?? fallback) as T;
}

export function buildSessionReportSnapshot(record: any): SessionReportSnapshot {
  const rawSections = readJson<any[]>(record?.agenda?.sections, []);
  const sections = sessionAgendaSectionsSchema.parse(rawSections);
  const itemTitles = new Map<string, string>();
  for (const section of rawSections) {
    for (const item of Array.isArray(section?.items) ? section.items : []) {
      if (typeof item?.id === "string" && typeof item?.resolvedTitle === "string") {
        itemTitles.set(item.id, item.resolvedTitle);
      }
    }
  }
  const executedItemIds = new Set(
    readJson<unknown[]>(record?.executedItemIds, [])
      .filter((item): item is string => typeof item === "string"),
  );
  const voteRounds = readJson<any[]>(record?.votingRounds, []);
  for (const round of voteRounds) {
    if (typeof round?.itemId === "string") executedItemIds.add(round.itemId);
  }

  return sessionReportSnapshotSchema.parse({
    event: {
      id: Number(record.event.id),
      eventNumber: Number(record.event.eventNumber),
      eventDate: String(record.event.eventDate ?? ""),
      eventTime: String(record.event.eventTime ?? ""),
      category: String(record.event.category ?? ""),
      status: String(record.event.status ?? ""),
      description: String(record.event.description ?? ""),
      location: String(record.event.location ?? ""),
    },
    agenda: {
      status: String(record.agenda.status ?? ""),
      revision: Number(record.agenda.revision ?? 0),
      sections: sections.map((section) => ({
        id: section.id,
        title: section.title,
        items: section.items.map((item) => ({
          id: item.id,
          title: itemTitles.get(item.id) || item.title || item.ementa || "Item avulso",
          appreciationType: item.appreciationType,
          kind: item.kind,
          executed: executedItemIds.has(item.id),
        })),
      })),
    },
    attendance: readJson<any[]>(record.attendance, []).map((entry) => ({
      name: String(entry.name ?? "Vereador"),
      status: String(entry.status ?? ""),
      registeredAt: entry.registeredAt == null ? null : String(entry.registeredAt),
    })),
    votingRounds: voteRounds.map((round) => ({
      sequence: Number(round.sequence),
      itemId: String(round.itemId ?? ""),
      itemTitle: String(round.itemTitle ?? "Matéria da pauta"),
      closedAt: round.closedAt == null ? null : String(round.closedAt),
      votes: readJson<any[]>(round.votes, []).map((vote) => ({
        name: String(vote.name ?? "Vereador"),
        choice: vote.choice,
        receivedAt: vote.receivedAt == null ? null : String(vote.receivedAt),
      })),
    })),
  });
}

export class SessionReportConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SessionReportConflictError";
  }
}

export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${stableJson(entry)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
