import { types } from "@neondatabase/serverless";

/**
 * The HTTP database proxy can send native JSON booleans instead of PostgreSQL
 * text values. The default pg parser incorrectly decodes native `true` as false.
 */
export function parsePostgresBoolean(value: unknown): boolean | null {
  if (value === null || typeof value === "boolean") return value;

  if (typeof value === "string") {
    switch (value.trim().toLowerCase()) {
      case "t":
      case "true":
      case "y":
      case "yes":
      case "on":
      case "1":
        return true;
      case "f":
      case "false":
      case "n":
      case "no":
      case "off":
      case "0":
        return false;
    }
  }

  throw new TypeError("Invalid PostgreSQL boolean value");
}

export function configurePostgresBooleanParser(): void {
  // PostgreSQL's scalar boolean type OID. Null cells bypass this parser.
  types.setTypeParser(16, "text", parsePostgresBoolean);
}