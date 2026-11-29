/** Always return one metadata-bearing row, including when a selection is empty. */
export const registrationSelectEnvelope = (selection: string) =>
  `SELECT COALESCE(jsonb_agg(registration_rows), '[]'::jsonb) AS records
   FROM (${selection}) AS registration_rows`;

/** Keep modifying CTEs at the top level so PostgreSQL preserves atomicity. */
export const registrationMutationEnvelope = (statement: string) =>
  `WITH registration_changed AS (${statement})
   SELECT COALESCE(jsonb_agg(registration_changed), '[]'::jsonb) AS records
   FROM registration_changed`;

export function decodeRegistrationRows<T>(result: unknown): T[] {
  const rows = Array.isArray(result) ? result :
    result && typeof result === "object" && Array.isArray((result as { rows?: unknown }).rows)
      ? (result as { rows: unknown[] }).rows : null;
  if (!rows || rows.length !== 1 || !rows[0] || typeof rows[0] !== "object") {
    throw new Error("Resposta inválida do banco de Emendas.");
  }
  let records = (rows[0] as { records?: unknown }).records;
  if (typeof records === "string") records = JSON.parse(records);
  if (!Array.isArray(records)) throw new Error("O banco de Emendas não retornou uma lista válida.");
  return records as T[];
}
