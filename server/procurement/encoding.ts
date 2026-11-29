import { Buffer } from "node:buffer";

const mojibakeSequence = /(?:Ã[\u0080-\u00bf]|Â[\u0080-\u00bf])/g;

function markerCount(value: string) {
  return value.match(mojibakeSequence)?.length ?? 0;
}

function repairLatin1Segment(segment: string) {
  let current = segment;
  for (let attempt = 0; attempt < 2; attempt++) {
    const markers = markerCount(current);
    if (!markers) break;
    const decoded = Buffer.from(current, "latin1").toString("utf8");
    if (decoded.includes("\uFFFD") || markerCount(decoded) >= markers) break;
    current = decoded;
  }
  return current;
}

/** Repairs UTF-8 text incorrectly decoded as Latin-1 without changing valid text. */
export function repairProcurementText<T>(value: T): T {
  if (typeof value === "string") {
    return value.replace(/[\u0000-\u00ff]+/g, repairLatin1Segment) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => repairProcurementText(item)) as T;
  }
  if (value && typeof value === "object") {
    if (value instanceof Date) return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        repairProcurementText(item),
      ]),
    ) as T;
  }
  return value;
}
