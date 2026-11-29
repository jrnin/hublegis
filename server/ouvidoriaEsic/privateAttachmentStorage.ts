import { createHash, randomUUID } from "node:crypto";
import { objectStorageClient, ObjectStorageService } from "../objectStorage";
import type {
  PublicAttachmentLimits,
  PublicAttachmentStorage,
  ValidatedStagedAttachment,
} from "./publicAttachmentStorage";

const MIME_EXTENSIONS: Record<string, readonly string[]> = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
};

function splitPrivatePath(path: string) {
  const parts = path.split("/").filter(Boolean);
  if (parts.length < 2) throw new Error("Private storage is not configured");
  return { bucket: parts[0], prefix: parts.slice(1).join("/") };
}

export function detectPublicAttachmentMime(bytes: Uint8Array): string | undefined {
  if (bytes.length >= 8 && bytes[0] === 0x89 &&
    bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "image/png";
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && new TextDecoder().decode(bytes.subarray(0, 5)) === "%PDF-" &&
    new TextDecoder().decode(bytes.subarray(Math.max(0, bytes.length - 1024))).includes("%%EOF")) return "application/pdf";
  return undefined;
}

export class PrivateCitizenAttachmentStorage implements PublicAttachmentStorage {
  private readonly objectStorage = new ObjectStorageService();
  isConfigured(): boolean {
    try { this.objectStorage.getPrivateObjectDir(); return true; }
    catch { return false; }
  }

  async stageValidated(
    input: { contents: Uint8Array; originalName: string; declaredMimeType: string; temporaryOwnerHash: string },
    limits: PublicAttachmentLimits,
  ): Promise<ValidatedStagedAttachment> {
    if (input.contents.byteLength < 1 || input.contents.byteLength > limits.maximumFileBytes) {
      throw new Error("FILE_SIZE");
    }
    const mime = detectPublicAttachmentMime(input.contents);
    const originalName = input.originalName.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180) ?? "";
    const extension = originalName.slice(originalName.lastIndexOf(".")).toLowerCase();
    if (!mime || !limits.allowedMimeTypes.includes(mime) ||
      !MIME_EXTENSIONS[mime]?.includes(extension) ||
      (input.declaredMimeType && input.declaredMimeType !== "application/octet-stream" && input.declaredMimeType !== mime)) {
      throw new Error("UNSUPPORTED_FILE");
    }

    const id = randomUUID();
    const { bucket, prefix } = splitPrivatePath(this.objectStorage.getPrivateObjectDir());
    const objectName = `${prefix}/ouvidoria-attachments/${id}`;
    await objectStorageClient.bucket(bucket).file(objectName).save(Buffer.from(input.contents), {
      resumable: false,
      metadata: {
        contentType: mime,
        cacheControl: "private, no-store",
        metadata: { attachmentId: id, privateCitizenUpload: "true" },
      },
    });
    return {
      id,
      privateObjectKey: `${bucket}/${objectName}`,
      originalName,
      verifiedMimeType: mime,
      byteLength: input.contents.byteLength,
      sha256: createHash("sha256").update(input.contents).digest("hex"),
      temporaryOwnerHash: input.temporaryOwnerHash,
      expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
    };
  }

  async openForManifestation(input: {
    manifestationId: string; attachmentId: string; privateObjectKey: string;
  }): Promise<AsyncIterable<Uint8Array>> {
    const [bucket, ...segments] = input.privateObjectKey.split("/");
    const objectName = segments.join("/");
    const { bucket: expectedBucket, prefix } = splitPrivatePath(this.objectStorage.getPrivateObjectDir());
    if (bucket !== expectedBucket || !objectName.startsWith(`${prefix}/ouvidoria-attachments/`) ||
      !objectName.endsWith(`/${input.attachmentId}`)) throw new Error("Invalid private attachment path");
    const file = objectStorageClient.bucket(bucket).file(objectName);
    const [exists] = await file.exists();
    if (!exists) throw new Error("Attachment not found");
    return file.createReadStream();
  }

  async discardStaged(input: { attachmentIds: readonly string[]; temporaryOwnerHash: string }): Promise<void> {
    const { bucket, prefix } = splitPrivatePath(this.objectStorage.getPrivateObjectDir());
    await Promise.all(input.attachmentIds.map(async (id) => {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return;
      await objectStorageClient.bucket(bucket).file(`${prefix}/ouvidoria-attachments/${id}`).delete({ ignoreNotFound: true });
    }));
  }
}