export type CaseRow = {
  id: string;
  protocol: string;
  domain: "OUVIDORIA" | "ESIC";
  title: string;
  state: string;
  stateLabel: string;
  isTerminal: boolean | null;
  unitId: string;
  unitName: string | null;
  isAnonymous: boolean;
  receivedAt: string;
  currentDueAt: string | null;
  forwarding?: {
    fromUnitName: string | null;
    toUnitName: string | null;
    forwardedAt: string;
  } | null;
};

export type DeadlineKind = "closed" | "unknown" | "no-deadline" | "overdue" | "today" | "soon" | "on-time";

const civilDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
});

function dayIndex(value: string | Date): number | null {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = civilDate.formatToParts(date);
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day")) / 86_400_000;
}

export function caseDeadline(item: CaseRow, now = new Date()): {
  kind: DeadlineKind; days: number | null; label: string;
} {
  if (item.isTerminal === true) return { kind: "closed", days: null, label: "Encerrada" };
  if (item.isTerminal !== false) return { kind: "unknown", days: null, label: "Situação de prazo indisponível" };
  const due = item.currentDueAt ? dayIndex(item.currentDueAt) : null;
  const today = dayIndex(now);
  if (due === null || today === null) return { kind: "no-deadline", days: null, label: "Sem prazo cadastrado" };
  const days = due - today;
  if (days < 0) return { kind: "overdue", days, label: `${Math.abs(days)} dia(s) em atraso` };
  if (days === 0) return { kind: "today", days, label: "Vence hoje" };
  return { kind: days <= 7 ? "soon" : "on-time", days, label: `${days} dia(s) restantes` };
}

export function caseMetrics(items: CaseRow[], now = new Date()) {
  return {
    total: items.length,
    active: items.filter((item) => item.isTerminal === false).length,
    closed: items.filter((item) => item.isTerminal === true).length,
    overdue: items.filter((item) => caseDeadline(item, now).kind === "overdue").length,
    dueSoon: items.filter((item) => ["today", "soon"].includes(caseDeadline(item, now).kind)).length,
    withoutDeadline: items.filter((item) => caseDeadline(item, now).kind === "no-deadline").length,
    unknownState: items.filter((item) => item.isTerminal !== true && item.isTerminal !== false).length,
  };
}

export type CaseFilters = {
  search: string; service: string; state: string; unit: string;
  status: string; deadline: string;
};

export function filterCases(items: CaseRow[], filters: CaseFilters, now = new Date()): CaseRow[] {
  const query = filters.search.trim().toLocaleLowerCase("pt-BR");
  return items.filter((item) => {
    const due = caseDeadline(item, now);
    const matchesDeadline = filters.deadline === "all" || due.kind === filters.deadline ||
      (filters.deadline === "soon" && due.kind === "today") ||
      (filters.deadline === "on-time" && ["today", "soon"].includes(due.kind));
    return (!query || `${item.protocol} ${item.title} ${item.unitName ?? ""} ${item.stateLabel}`.toLocaleLowerCase("pt-BR").includes(query)) &&
      (filters.service === "all" || item.domain === filters.service) &&
      (filters.state === "all" || item.state === filters.state || `${item.domain}:${item.state}` === filters.state) &&
      (filters.unit === "all" || item.unitId === filters.unit) &&
      (filters.status === "all" || (filters.status === "active" ? item.isTerminal === false :
        filters.status === "closed" ? item.isTerminal === true : item.isTerminal !== true && item.isTerminal !== false)) &&
      matchesDeadline;
  });
}

export function sortCasesByDeadline(items: CaseRow[], now = new Date()): CaseRow[] {
  const priority: Record<DeadlineKind, number> = {
    overdue: 0, today: 1, soon: 2, "on-time": 3, "no-deadline": 4, unknown: 5, closed: 6,
  };
  return [...items].sort((left, right) => {
    const a = caseDeadline(left, now), b = caseDeadline(right, now);
    return priority[a.kind] - priority[b.kind] ||
      (a.days ?? 0) - (b.days ?? 0) ||
      new Date(right.receivedAt).getTime() - new Date(left.receivedAt).getTime();
  });
}