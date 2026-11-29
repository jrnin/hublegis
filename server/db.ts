import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { sql as drizzleSql, type SQLWrapper } from "drizzle-orm";
import * as schema from "@shared/schema";
import { configurePostgresBooleanParser } from "./postgresBooleanParser";
import { assertDatabaseConnection } from "./environment/policy";

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Use HTTP connection instead of WebSocket for better stability
assertDatabaseConnection(process.env.DATABASE_URL);
configurePostgresBooleanParser();
const sql = neon(process.env.DATABASE_URL);
export const neonSql = sql;
export const db = drizzle(sql, { schema });

type SelectQuery<Row> = SQLWrapper & PromiseLike<Row[]>;
type SelectExecutor = Pick<typeof db, "execute">;

/**
 * The Neon HTTP adapter can fail decoding a valid SELECT with zero rows
 * because the proxy omits its column metadata. Count the wrapped query first;
 * only a confirmed empty result is converted to an empty array.
 */
export async function selectRows<Row>(
  query: SelectQuery<Row>,
  database: SelectExecutor = db,
): Promise<Row[]> {
  const countResult = await database.execute(drizzleSql`
    SELECT count(*)::int AS row_count
    FROM (${query}) AS selected_rows
  `);
  const countRows = (countResult as unknown as { rows?: Array<{ row_count?: number | string }> }).rows;
  if (!Array.isArray(countRows) || countRows.length !== 1) {
    throw new Error("Unable to validate the row count for a database read");
  }

  const rowCount = Number(countRows[0].row_count);
  if (!Number.isSafeInteger(rowCount) || rowCount < 0) {
    throw new Error("The database returned an invalid row count");
  }
  return rowCount === 0 ? [] : await query;
}

/**
 * Decode timestamp-without-time-zone values as UTC whether the HTTP layer
 * returns PostgreSQL text or an ISO timestamp that already has a timezone.
 */
export function decodeUtcTimestamp(value: unknown): Date {
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) throw new TypeError("Invalid timestamp value");
    return value;
  }
  if (typeof value !== "string" || value.trim() === "") {
    throw new TypeError("Invalid timestamp value");
  }

  let normalized = value.trim().replace(/^(\d{4}-\d{2}-\d{2})\s+/, "$1T");
  if (!/[T]\d{2}:\d{2}/i.test(normalized)) {
    normalized = `${normalized}T00:00:00Z`;
  } else {
    if (/[+-]\d{2}$/.test(normalized)) {
      normalized = normalized.replace(/([+-]\d{2})$/, "$1:00");
    } else if (/[+-]\d{4}$/.test(normalized)) {
      normalized = normalized.replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
    }
    if (!/(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized)) normalized += "Z";
  }

  const date = new Date(normalized);
  if (!Number.isFinite(date.getTime())) throw new TypeError("Invalid timestamp value");
  return date;
}

export function timestampAsUtcDate(column: SQLWrapper) {
  return drizzleSql<Date>`${column}::text`.mapWith(decodeUtcTimestamp);
}
