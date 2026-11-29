import { readFile } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";

// Read only the main Word XML entry. No macros, linked resources or external
// entities are executed; decompression is capped to prevent archive bombs.
export async function readDocxText(filePath: string) {
  const buffer = await readFile(filePath);
  let end = buffer.length - 22;
  const minimum = Math.max(0, buffer.length - 65557);
  while (end >= minimum && buffer.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < minimum) throw new Error("Invalid DOCX archive");
  const entries = buffer.readUInt16LE(end + 10);
  let cursor = buffer.readUInt32LE(end + 16);
  if (entries > 5000) throw new Error("DOCX archive too large");
  for (let index = 0; index < entries; index++) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== 0x02014b50) throw new Error("Invalid DOCX entry");
    const method = buffer.readUInt16LE(cursor + 10);
    const flags = buffer.readUInt16LE(cursor + 8);
    const length = buffer.readUInt32LE(cursor + 20);
    const expanded = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const offset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    cursor += 46 + nameLength + extraLength + commentLength;
    if (name !== "word/document.xml") continue;
    if (flags & 1 || expanded > 1024 * 1024 || (method === 0 && length > 1024 * 1024) || offset + 30 > buffer.length ||
      buffer.readUInt32LE(offset) !== 0x04034b50) throw new Error("Unsupported DOCX entry");
    const start = offset + 30 + buffer.readUInt16LE(offset + 26) + buffer.readUInt16LE(offset + 28);
    if (start + length > buffer.length) throw new Error("Invalid DOCX content");
    const compressed = buffer.subarray(start, start + length);
    const xml = (method === 0 ? compressed : method === 8
      ? inflateRawSync(compressed, { maxOutputLength: 1024 * 1024 }) : (() => { throw new Error("Unsupported compression"); })()).toString("utf8");
    return xml.replace(/<\/w:p>/g, "\n").replace(/<w:(?:tab|br)\b[^>]*\/>/g, " ").replace(/<[^>]+>/g, "")
      .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, value) => {
        const number = value[0].toLowerCase() === "x" ? parseInt(value.slice(1), 16) : Number(value);
        return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : "";
      }).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  }
  throw new Error("DOCX text not found");
}
