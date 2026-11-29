import sharp from "sharp";
import { z } from "zod";
import type { PopupInput } from "./store";

export const MAX_POPUP_BYTES = 5 * 1024 * 1024;
export const popupId = z.string().uuid();
export const popupActivation = z.object({ isActive: z.boolean() }).strict();
export const popupDisplaySize = z.enum(["small", "medium", "large"]);
const optionalText = (max: number) => z.string().trim().max(max).optional().default("")
  .transform((value) => value || null);
export const popupFields = z.object({
  title: optionalText(180),
  redirectUrl: optionalText(2048).refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
    } catch { return false; }
  }, "Informe um link completo começando com http:// ou https://."),
  displaySize: popupDisplaySize.default("medium"),
  isActive: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
}).strict();

export async function validatePopupImage(file: {
  buffer: Buffer; originalname: string; mimetype: string;
}): Promise<NonNullable<PopupInput["image"]>> {
  if (file.buffer.length < 1 || file.buffer.length > MAX_POPUP_BYTES) {
    throw new Error("A imagem deve ter no máximo 5MB.");
  }
  const mimeByFormat: Record<string, string> = {
    jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp",
  };
  let mimeType: string | undefined;
  try {
    const image = sharp(file.buffer, { limitInputPixels: 25_000_000 });
    const metadata = await image.metadata();
    mimeType = mimeByFormat[metadata.format ?? ""];
    if (!mimeType || !metadata.width || !metadata.height) throw new Error("format");
    // Decode the image, not only its claimed MIME or filename.
    await image.resize(1, 1).png().toBuffer();
  } catch {
    throw new Error("Envie uma imagem válida nos formatos JPG, PNG, GIF ou WebP.");
  }
  return {
    data: file.buffer.toString("base64"),
    mimeType,
    fileName: file.originalname.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 180) || "imagem",
    fileSize: file.buffer.length,
  };
}