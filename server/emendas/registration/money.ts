import { decimalToMinorUnits } from "../domain/validators";

export function brlInputToMinorUnits(value: string, field: string, optional = false): number | null {
  const trimmed = value.trim();
  if (!trimmed && optional) return null;
  const hasComma = trimmed.includes(",");
  const valid = hasComma
    ? /^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(trimmed)
    : /^\d+(?:\.\d{1,2})?$/.test(trimmed);
  if (!valid) throw new Error(`${field}: informe um valor em reais com até duas casas decimais.`);
  const normalized = hasComma ? trimmed.replace(/\./g, "").replace(",", ".") : trimmed;
  try {
    const minorUnits = decimalToMinorUnits(normalized, 2);
    if (minorUnits < 0) throw new Error("negative");
    return minorUnits;
  } catch {
    throw new Error(`${field}: informe um valor não negativo dentro da faixa permitida.`);
  }
}
