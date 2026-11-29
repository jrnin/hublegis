import { randomUUID } from "node:crypto";
import { objectStorageClient, ObjectStorageService } from "../objectStorage";
import { MAX_PROCUREMENT_FILE_BYTES, type AttachmentInput } from "../../shared/procurement";
import { ProcurementError, type SavedDocument } from "./store";
import { CloudflareR2ProcurementFiles } from "./r2Files";
import { procurementObjectName, validProcurementObjectName, type ProcurementFileContext } from "./filePaths";
import { repairProcurementText } from "./encoding";

export interface ProcurementFiles {
  save(id: string, data: Buffer, mimeType: string, context: ProcurementFileContext): Promise<string>;
  open(path: string): Promise<AsyncIterable<Uint8Array>>;
  remove(path: string): Promise<void>;
}
export function validatedProcurementFile(file: Pick<Express.Multer.File, "buffer" | "originalname" | "size">) {
  const name = repairProcurementText(file.originalname)
    .split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180) ?? "";
  if (!file.buffer.length || file.buffer.length > MAX_PROCUREMENT_FILE_BYTES) throw new ProcurementError(400, "Cada documento deve ter entre 1 byte e 20 MB.");
  const ext = name.slice(name.lastIndexOf(".")).toLowerCase();
  const bytes = file.buffer;
  const pdf = bytes.subarray(0, 5).toString() === "%PDF-" && bytes.subarray(Math.max(0, bytes.length - 1024)).toString().includes("%%EOF");
  const png = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const zip = bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  const ole = bytes.subarray(0, 8).equals(Buffer.from([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]));
  const recognized: Record<string, [boolean, string]> = {
    ".pdf": [pdf, "application/pdf"], ".png": [png, "image/png"], ".jpg": [jpeg, "image/jpeg"], ".jpeg": [jpeg, "image/jpeg"],
    ".docx": [zip, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    ".xlsx": [zip, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    ".odt": [zip, "application/vnd.oasis.opendocument.text"],
    ".doc": [ole, "application/msword"], ".xls": [ole, "application/vnd.ms-excel"],
  };
  const match = recognized[ext];
  if (!match?.[0]) throw new ProcurementError(400, "Arquivo inválido. Envie PDF, DOC, DOCX, XLS, XLSX, ODT, PNG ou JPG com conteúdo compatível com a extensão.");
  return { fileName: name, mimeType: match[1], size: bytes.length };
}
export async function saveProcurementFile(files: ProcurementFiles, file: Express.Multer.File, metadata: AttachmentInput, context: ProcurementFileContext): Promise<SavedDocument> {
  const verified = validatedProcurementFile(file);
  const id = randomUUID();
  const objectPath = await files.save(id, file.buffer, verified.mimeType, context);
  return { ...repairProcurementText(metadata), ...verified, id, objectPath };
}
export class AppStorageProcurementFiles implements ProcurementFiles {
  private readonly objects = new ObjectStorageService();
  private root() {
    let configuredPath: string;
    try { configuredPath = this.objects.getPrivateObjectDir(); }
    catch { throw new ProcurementError(503, "O armazenamento de documentos não está configurado. Contate o administrador."); }
    const parts = configuredPath.split("/").filter(Boolean);
    if (parts.length < 2) throw new ProcurementError(503, "O armazenamento de documentos não está configurado.");
    return { bucket: parts[0], prefix: `${parts.slice(1).join("/")}/procurement-attachments/` };
  }
  private file(path: string) {
    const { bucket, prefix } = this.root();
    const [actualBucket, ...parts] = path.split("/");
    const object = parts.join("/");
    if (actualBucket !== bucket || !object.startsWith(prefix) || !validProcurementObjectName(object.slice(prefix.length)))
      throw new Error("Caminho de documento de licitação inválido.");
    return objectStorageClient.bucket(bucket).file(object);
  }
  async save(id: string, data: Buffer, mimeType: string, context: ProcurementFileContext): Promise<string> {
    const { bucket, prefix } = this.root(), path = `${bucket}/${prefix}${procurementObjectName(id, context)}`;
    await this.file(path).save(data, { resumable: false, metadata: { contentType: mimeType, cacheControl: "private, no-store" } });
    return path;
  }
  async open(path: string) {
    const file = this.file(path);
    const [exists] = await file.exists();
    if (!exists) throw new ProcurementError(404, "Arquivo não encontrado no armazenamento.");
    return file.createReadStream();
  }
  async remove(path: string) { await this.file(path).delete({ ignoreNotFound: true }); }
}

/** Explicit write provider; old document paths retain their original provider. */
export class CloudProcurementFiles implements ProcurementFiles {
  constructor(
    private readonly r2: ProcurementFiles = new CloudflareR2ProcurementFiles(),
    private readonly appStorage: ProcurementFiles = new AppStorageProcurementFiles(),
    private readonly provider: () => string = () => process.env.PROCUREMENT_STORAGE_PROVIDER ?? "app-storage",
  ) {}
  save(id: string, data: Buffer, mimeType: string, context: ProcurementFileContext) {
    const provider = this.provider();
    if (provider === "r2") return this.r2.save(id, data, mimeType, context);
    if (provider === "app-storage") return this.appStorage.save(id, data, mimeType, context);
    throw new ProcurementError(503, "O provedor de armazenamento de documentos não é válido.");
  }
  open(path: string) {
    return (path.startsWith("r2/") ? this.r2 : this.appStorage).open(path);
  }
  remove(path: string) {
    return (path.startsWith("r2/") ? this.r2 : this.appStorage).remove(path);
  }
}
