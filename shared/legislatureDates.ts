/** Legislature boundaries are calendar dates, not local-time instants. */
export function legislatureDateKey(value: unknown): string | null {
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) return null;
    value = value.toISOString();
  }
  if (typeof value !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2})(?:$|T| )/.exec(value);
  if (!match) return null;
  const key = match[1];
  const date = new Date(`${key}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key ? key : null;
}

export function formatLegislatureDate(value: unknown): string {
  const key = legislatureDateKey(value);
  return key ? key.split("-").reverse().join("/") : "Data não informada";
}

export function legislatureDuration(startValue: unknown, endValue: unknown): string {
  const start = legislatureDateKey(startValue), end = legislatureDateKey(endValue);
  if (!start || !end) return "Período não informado";
  if (end < start) return "Período inválido";
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  const total = Math.max(0, (ey - sy) * 12 + em - sm - (ed < sd ? 1 : 0));
  const years = Math.floor(total / 12), months = total % 12;
  return `${years} ${years === 1 ? "ano" : "anos"} e ${months} ${months === 1 ? "mês" : "meses"}`;
}
