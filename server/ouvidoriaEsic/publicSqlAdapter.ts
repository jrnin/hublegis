import type { PublicSql } from "./publicRepository";

type HttpQuery = (text: string, params: unknown[]) => PromiseLike<unknown>;

/**
 * Always return one row with JSON records. Some HTTP database proxies omit
 * column metadata for empty results, which the Neon driver cannot decode.
 * An invalid response still fails explicitly; it is never treated as no data.
 */
export function createPublicSqlAdapter(query: HttpQuery): PublicSql {
  return {
    async query<T extends Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
      if (!/^\s*(SELECT|WITH)\b/i.test(text)) {
        throw new Error("Public SQL requires a result-bearing statement");
      }
      // Data-modifying CTEs must remain top-level in PostgreSQL. Those trusted
      // statements provide their own one-row JSON envelope.
      const statement = /^\s*WITH\b/i.test(text) ? text :
        `SELECT COALESCE(jsonb_agg(public_result), '[]'::jsonb) AS records
         FROM (${text.trim().replace(/;$/, "")}) AS public_result`;
      const result = await query(statement, params);
      if (!Array.isArray(result) || result.length !== 1 ||
          !result[0] || typeof result[0] !== "object" ||
          !Array.isArray(result[0].records)) {
        throw new Error("Invalid public database response");
      }
      return result[0].records as T[];
    },
  };
}