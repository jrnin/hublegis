import type {
  AmendmentStatus,
  DraftListQuery,
  DraftReferences,
  DraftRecord,
  ExactMoneyTotal,
} from "./types";

type ExactMoney = Pick<DraftRecord["proposedAmount"], "currency" | "fractionDigits"> & {
  amountMinorUnits: number | string;
};

export function formatMoneyExact(value: ExactMoney): string {
  if (!/^[A-Z]{3}$/.test(value.currency) ||
      !Number.isInteger(value.fractionDigits) ||
      value.fractionDigits < 0 || value.fractionDigits > 9) {
    return "Valor indisponível";
  }
  if (typeof value.amountMinorUnits === "number" &&
      !Number.isSafeInteger(value.amountMinorUnits)) return "Valor indisponível";
  if (typeof value.amountMinorUnits === "string" &&
      !/^-?\d+$/.test(value.amountMinorUnits)) return "Valor indisponível";

  const rawAmount = String(value.amountMinorUnits);
  const negative = rawAmount.startsWith("-");
  const digits = (negative ? rawAmount.slice(1) : rawAmount)
    .replace(/^0+(?=\d)/, "")
    .padStart(value.fractionDigits + 1, "0");
  const splitAt = value.fractionDigits === 0 ? digits.length : digits.length - value.fractionDigits;
  const wholeText = digits.slice(0, splitAt).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const fractionText = value.fractionDigits ? `,${digits.slice(splitAt)}` : "";
  return `${negative ? "−" : ""}${value.currency} ${wholeText}${fractionText}`;
}

export function formatTotals(totals: readonly ExactMoneyTotal[] | null | undefined): string {
  if (!totals?.length) return "—";
  return totals.map(formatMoneyExact).join(" · ");
}

export function configuredStatusLabel(
  status: AmendmentStatus,
  references: DraftReferences | null,
): string {
  return references?.statuses.find((item) => item.value === status)?.label ??
    "Situação sem rótulo validado";
}

export function authorDisplayNames(
  ids: readonly string[],
  references: DraftReferences | null,
): string {
  if (!references) return "Autoria indisponível";
  const byId = new Map(references.authors.map((author) => [author.id, author.displayName]));
  return ids.map((id) => byId.get(id) ?? "Autoria não disponível").join(", ");
}

export function canEditDraft(status: AmendmentStatus | undefined): boolean {
  return status === "elaboration";
}

export function isValidExactDecimal(value: string, fractionDigits: number): boolean {
  if (!Number.isInteger(fractionDigits) || fractionDigits < 0 || fractionDigits > 9 ||
      !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) return false;
  const negative = value.startsWith("-");
  const unsigned = negative ? value.slice(1) : value;
  const [whole, fraction = ""] = unsigned.split(".");
  if (fraction.length > fractionDigits) return false;
  const digits = `${whole}${fraction.padEnd(fractionDigits, "0")}`.replace(/^0+(?=\d)/, "");
  const max = String(Number.MAX_SAFE_INTEGER);
  return digits.length < max.length || (digits.length === max.length && digits <= max);
}

export function patchListQuery(
  current: DraftListQuery,
  patch: Partial<DraftListQuery>,
): DraftListQuery {
  const filterChanged = ["q", "exerciseYear", "status"].some((key) =>
    Object.prototype.hasOwnProperty.call(patch, key),
  );
  return {
    ...current,
    ...patch,
    page: filterChanged ? 1 : patch.page ?? current.page,
  };
}

export function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Data indisponível";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(date);
}
