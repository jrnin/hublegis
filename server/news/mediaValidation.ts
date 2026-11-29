import { z } from "zod";

export const newsMediaKindSchema = z.enum(["document", "gallery"]);
export const MAX_NEWS_MEDIA_FILE_BYTES = 10 * 1024 * 1024;
export function verifiedNewsMime(buffer: Buffer, kind: "document" | "gallery"): string | undefined {
  if (kind === "document") {
    if (buffer.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
    if (buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4])) &&
        buffer.includes(Buffer.from("[Content_Types].xml")) && buffer.includes(Buffer.from("word/document.xml"))) {
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    }
    return undefined;
  }
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return undefined;
}
