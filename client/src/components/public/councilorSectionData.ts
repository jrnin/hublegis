export const activityLabels: Record<string, string> = {
  indicacoes: "Indicações", requerimentos: "Requerimentos", oficios: "Ofícios",
  emendas: "Emendas", projetosLei: "Projetos de Lei", mocoes: "Moções",
};

export interface CouncilorMetrics {
  id: string;
  name: string;
  slug?: string | null;
  profileImageUrl?: string | null;
  partido?: string | null;
  occupation?: string | null;
  education?: string | null;
  city?: string | null;
  state?: string | null;
  maritalStatus?: string | null;
  metricsAvailable?: boolean;
  activities?: Record<string, number>;
  presence?: { presente: number; ausente: number; total?: number; percentage: number };
}

export interface PublicBoard {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  legislature?: { name?: string; number?: number } | null;
  members?: { userId: string; role: string; user?: CouncilorMetrics | null }[];
}

export type DisplayCouncilor = CouncilorMetrics & {
  office: string;
  legislature?: string;
};

const roleOrder = ["Presidente", "1º Vice-Presidente", "2º Vice-Presidente", "Vice-Presidente", "1º Secretário(a)", "2º Secretário(a)"];

/** Select a registered term that covers the reference date, never infer a role from a name. */
export function groupCouncilors(councilors: CouncilorMetrics[], boards: PublicBoard[], year: number, today = new Date().toISOString().slice(0, 10)) {
  const referenceDate = year === Number(today.slice(0, 4)) ? today : `${year}-12-31`;
  const board = [...boards]
    .filter(item => item.startDate <= referenceDate && item.endDate >= referenceDate)
    .sort((a, b) => b.startDate.localeCompare(a.startDate) || b.id - a.id)[0];
  const byId = new Map(councilors.map(councilor => [councilor.id, councilor]));
  const seen = new Set<string>();
  const members: DisplayCouncilor[] = [];
  for (const member of board?.members || []) {
    if (seen.has(member.userId)) continue;
    const person = byId.get(member.userId) || member.user;
    if (!person) continue;
    seen.add(member.userId);
    members.push({
      ...person,
      id: member.userId,
      office: member.role,
      legislature: board?.legislature?.name || (board?.legislature?.number ? `${board.legislature.number}ª Legislatura` : undefined),
      metricsAvailable: byId.has(member.userId) ? person.metricsAvailable : false,
    });
  }
  members.sort((a, b) => {
    const rank = (role: string) => { const index = roleOrder.indexOf(role); return index < 0 ? 99 : index; };
    return rank(a.office) - rank(b.office);
  });
  return {
    board,
    members,
    others: councilors.filter(person => !seen.has(person.id)).map(person => ({ ...person, office: "Vereador" } as DisplayCouncilor)),
  };
}

export function hasAttendance(person: CouncilorMetrics) {
  return person.metricsAvailable !== false && !!person.presence &&
    (person.presence.total ?? person.presence.presente + person.presence.ausente) > 0;
}

export function publicPortraitUrl(url?: string | null) {
  if (!url) return "";
  if (url.startsWith("public/")) return `/public-objects/${url}`;
  return url.replace("/objects/public/", "/public-objects/").replace("/objects/.private/", "/public-objects/");
}
