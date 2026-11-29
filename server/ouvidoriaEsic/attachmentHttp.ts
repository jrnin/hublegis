import type { Request, Response } from "express";
import type { PublicAttachmentStorage } from "./publicAttachmentStorage";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

export type OpenAttachment = {
  id: string; manifestationId: string; originalName: string; verifiedMimeType: string;
  byteLength: number; privateObjectKey: string;
};

export async function streamAttachment(
  req: Request, res: Response, attachment: OpenAttachment,
  open: PublicAttachmentStorage["openForManifestation"],
) {
  const contents = await open({
    manifestationId: attachment.manifestationId,
    attachmentId: attachment.id, privateObjectKey: attachment.privateObjectKey,
  });
  res.set({
    "Content-Type": attachment.verifiedMimeType,
    "Content-Length": String(attachment.byteLength),
    "Content-Disposition": `${req.query.download === "1" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(attachment.originalName).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)}`,
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'self'; sandbox",
    "X-Frame-Options": "SAMEORIGIN",
  });
  await pipeline(Readable.from(contents), res);
}
