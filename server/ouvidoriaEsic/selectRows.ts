import type { SQLWrapper } from "drizzle-orm";
import { db, selectRows as selectRowsSafely } from "../db";
import { normalizeUuidFields } from "./uuid";

type SelectQuery<Row> = SQLWrapper & PromiseLike<Row[]>;

/**
 * The HTTP driver can return a null RowDescription for a zero-row result.
 * Count the wrapped query first so an empty result can be returned safely.
 */
export async function selectRows<Row>(
  query: SelectQuery<Row>,
  database: typeof db = db,
): Promise<Row[]> {
  return (await selectRowsSafely(query, database)).map(normalizeUuidFields);
}