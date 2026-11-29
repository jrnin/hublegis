import { simulated } from "../environment/policy";
import { memoryR2Configuration, memoryR2Request } from "../environment/memoryStorage";
import { randomUUID } from "node:crypto";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { MAX_LEGISLATIVE_FILE_BYTES } from "@shared/legislativeFileLimits";

export const MAX_DOCUMENT_FILE_BYTES = 20 * 1024 * 1024;

type R2Configuration = { accountId: string; bucket: string };
type R2Request = (path: string, options: {
  method: string;
  headers?: Record<string, string>;
  body?: Buffer;
}) => Promise<Response>;

const namespace = "documents/";
let connectors: ReplitConnectors | undefined;
const cloudflareRequest: R2Request = (path, options) =>
  simulated() ? memoryR2Request(path, options) : (connectors ??= new ReplitConnectors()).proxy("cloudflare", path, options);

export class DocumentR2Error extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "DocumentR2Error";
  }
}

function configuration(): R2Configuration {
  if (simulated()) return memoryR2Configuration();
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID ?? "";
  const bucket = process.env.CLOUDFLARE_R2_BUCKET ?? "";
  if (!/^[0-9a-f]{32}$/.test(accountId) ||
      !/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(bucket)) {
    throw new DocumentR2Error(503, "O armazenamento Cloudflare R2 não está configurado. Contate o administrador.");
  }
  return { accountId, bucket };
}

const mimeByExtension: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".txt": "text/plain",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export function validateDocumentUpload(
  file: Pick<Express.Multer.File, "buffer" | "originalname">,
  maxFileBytes = MAX_DOCUMENT_FILE_BYTES,
) {
  const fileName = file.originalname.split(/[\\/]/).pop()
    ?.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180) ?? "";
  const extension = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();
  const mimeType = mimeByExtension[extension];
  const bytes = file.buffer;
  if (!bytes.length || bytes.length > maxFileBytes)
    throw new DocumentR2Error(400, `O arquivo deve ter entre 1 byte e ${Math.floor(maxFileBytes / (1024 * 1024))} MB.`);
  if (!mimeType)
    throw new DocumentR2Error(400, "Envie um arquivo PDF, DOC, DOCX, TXT, XLS, XLSX, PPT ou PPTX.");

  const validContent =
    extension === ".pdf" ? bytes.subarray(0, 5).toString() === "%PDF-" :
    [".doc", ".xls", ".ppt"].includes(extension) ? bytes.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) :
    [".docx", ".xlsx", ".pptx"].includes(extension) ? bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b :
    !bytes.includes(0);
  if (!validContent)
    throw new DocumentR2Error(400, "O conteúdo do arquivo não corresponde ao formato informado.");

  return { fileName, mimeType };
}

export class CloudflareR2DocumentFiles {
  constructor(
    private readonly config: () => R2Configuration = configuration,
    private readonly request: R2Request = cloudflareRequest,
  ) {}

  private key(path: string) {
    const { accountId, bucket } = this.config();
    const match = new RegExp(`^r2/${accountId}/${bucket}/documents/(\\d{4})/(\\d{2})/([0-9a-f-]{36})$`).exec(path);
    if (!match || Number(match[2]) < 1 || Number(match[2]) > 12)
      throw new DocumentR2Error(400, "Caminho do documento inválido.");
    return `${namespace}${match[1]}/${match[2]}/${match[3]}`;
  }

  validatePath(path: string) {
    this.key(path);
    return path;
  }

  private async send(path: string, method: "PUT" | "GET" | "DELETE", data?: Buffer, mimeType?: string) {
    const key = this.key(path);
    const { accountId, bucket } = this.config();
    let response: Response;
    try {
      response = await this.request(`/v4/accounts/${accountId}/r2/buckets/${bucket}/objects/${key}`, {
        method,
        ...(data ? {
          body: data,
          headers: { "Content-Type": mimeType ?? "application/octet-stream", "Cache-Control": "private, no-store" },
        } : {}),
      });
    } catch {
      throw new DocumentR2Error(503, "Não foi possível conectar ao armazenamento Cloudflare R2. Tente novamente.");
    }
    if (method === "DELETE" && response.status === 404) return response;
    if (response.ok) return response;
    await response.body?.cancel().catch(() => {});
    if (method === "GET" && response.status === 404)
      throw new DocumentR2Error(404, "Arquivo não encontrado no armazenamento.");
    if (response.status === 401 || response.status === 403)
      throw new DocumentR2Error(503, "O Cloudflare R2 recusou o acesso. Verifique a conexão e as permissões.");
    if (response.status === 429)
      throw new DocumentR2Error(503, "O armazenamento está temporariamente ocupado. Tente novamente.");
    throw new DocumentR2Error(502, "Não foi possível concluir a operação no Cloudflare R2.");
  }

  async save(data: Buffer, mimeType: string, now = new Date(), maxFileBytes = MAX_DOCUMENT_FILE_BYTES) {
    if (!data.length || data.length > maxFileBytes)
      throw new DocumentR2Error(400, `O arquivo deve ter entre 1 byte e ${Math.floor(maxFileBytes / (1024 * 1024))} MB.`);
    const { accountId, bucket } = this.config();
    const year = String(now.getFullYear());
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const id = randomUUID();
    const key = `${namespace}${year}/${month}/${id}`;
    const objectPath = `r2/${accountId}/${bucket}/${key}`;
    try {
      const response = await this.send(objectPath, "PUT", data, mimeType);
      let result: any;
      try { result = await response.json(); }
      catch { throw new DocumentR2Error(502, "O armazenamento não confirmou o envio completo do arquivo."); }
      if (result.success !== true || result.result?.key !== key ||
          Number(result.result?.size) !== data.length) {
        throw new DocumentR2Error(502, "O armazenamento não confirmou o envio completo do arquivo.");
      }
      return objectPath;
    } catch (error) {
      try { await this.remove(objectPath); }
      catch { console.error("Cloudflare R2: não foi possível limpar um upload não confirmado."); }
      if (error instanceof DocumentR2Error) throw error;
      throw new DocumentR2Error(502, "Não foi possível concluir a gravação no armazenamento.");
    }
  }

  async open(path: string, maxFileBytes = MAX_DOCUMENT_FILE_BYTES) {
    const response = await this.send(path, "GET");
    if (!response.body) throw new DocumentR2Error(502, "O armazenamento retornou um arquivo vazio.");
    const contentLength = Number(response.headers.get("content-length"));
    if (contentLength > maxFileBytes) {
      await response.body.cancel();
      throw new DocumentR2Error(502, "O arquivo ultrapassa o tamanho permitido.");
    }

    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxFileBytes)
          throw new DocumentR2Error(502, "O arquivo ultrapassa o tamanho permitido.");
        chunks.push(Buffer.from(value));
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    return Buffer.concat(chunks);
  }

  async remove(path: string) {
    const response = await this.send(path, "DELETE");
    if (response.status === 404) return;
    let result: any;
    try { result = await response.json(); }
    catch { throw new DocumentR2Error(502, "O armazenamento não confirmou a limpeza do arquivo."); }
    if (result.success !== true)
      throw new DocumentR2Error(502, "O armazenamento não confirmou a limpeza do arquivo.");
  }
}
