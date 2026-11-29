import type { TenderInput } from "../../shared/procurement";
import { ProcurementError } from "./store";

export type ProcurementFileContext = Pick<TenderInput, "year" | "administrativeProcess">;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const yearIsValid = (year: number) => Number.isInteger(year) && year >= 1900 && year <= 2200;
const processSegment = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

export function procurementObjectName(id: string, context: ProcurementFileContext): string {
  if (!uuid.test(id)) throw new ProcurementError(400, "Identificador de documento inválido.");
  if (!context || !yearIsValid(context.year) || typeof context.administrativeProcess !== "string")
    throw new ProcurementError(400, "Informe o exercício e o número do processo para armazenar o documento.");
  // 01/2026 becomes 2026/01, preserving leading zeroes in the process number.
  const process = context.administrativeProcess.trim()
    .replace(new RegExp(`\\s*/\\s*${context.year}$`), "")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-+/g, "-")
    .replace(/^[._-]+|[._-]+$/g, "");
  if (!processSegment.test(process))
    throw new ProcurementError(400, "O número do processo não permite identificar uma pasta válida para os documentos.");
  return `${context.year}/${process}/${id}`;
}

/** Existing flat UUID keys remain readable; new keys have exactly three segments. */
export function validProcurementObjectName(name: string): boolean {
  if (uuid.test(name)) return true;
  const parts = name.split("/");
  return parts.length === 3 && /^\d{4}$/.test(parts[0]) && yearIsValid(Number(parts[0]))
    && processSegment.test(parts[1]) && uuid.test(parts[2]);
}
