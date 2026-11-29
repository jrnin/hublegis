export function normalizeUuidByteString(value: unknown): unknown {
  if (typeof value !== "string" || !/^(?:\d{1,3},){15}\d{1,3}$/.test(value)) return value;
  const bytes = value.split(",").map(Number);
  if (bytes.some((byte) => byte < 0 || byte > 255)) return value;
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}

export function normalizeUuidFields<Row>(row: Row): Row {
  if (!row || typeof row !== "object") return row;
  const normalized = { ...row } as Record<string, unknown>;
  for (const [key, value] of Object.entries(normalized)) {
    if (key === "id" || key.endsWith("Id")) {
      normalized[key] = normalizeUuidByteString(value);
    }
  }
  return normalized as Row;
}