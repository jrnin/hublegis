import { randomUUID } from "node:crypto";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { runtimeMode } from "../../environment/policy";
import { MAX_EMENDA_ATTACHMENT_BYTES } from "../../../shared/emendas";

type R2Configuration = { accountId: string; bucket: string };
type R2Request = (path: string, options: {
  method: string;
  headers?: Record<string, string>;
  body?: Buffer;
}) => Promise<Response>;

let connectors: ReplitConnectors | undefined;
const cloudflareRequest: R2Request = (path, options) =>
  (connectors ??= new ReplitConnectors()).proxy("cloudflare", path, options);

export class EmendaAttachmentError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "EmendaAttachmentError";
  }
}

function configuration(): R2Configuration {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID ?? "";
  const bucket = process.env.CLOUDFLARE_R2_BUCKET ?? "";
  if (!/^[0-9a-f]{32}$/.test(accountId) ||
      !/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(bucket)) {
    throw new EmendaAttachmentError(503, "O armazenamento Cloudflare R2 não está configurado. Contate o administrador.");
  }
  return { accountId, bucket };
}

const uuidPattern = "[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const mimeByExtension: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".txt": "text/plain",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

export function validateEmendaAttachmentSize(size: number) {
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_EMENDA_ATTACHMENT_BYTES) {
    throw new EmendaAttachmentError(400, "Cada arquivo deve ter entre 1 byte e 200 MB.");
  }
}

export function validateEmendaAttachment(file: Pick<Express.Multer.File, "buffer" | "originalname">) {
  const fileName = file.originalname.split(/[\\/]/).pop()
    ?.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 180) ?? "";
  const extension = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();
  const mimeType = mimeByExtension[extension];
  const bytes = file.buffer;
  validateEmendaAttachmentSize(bytes.length);
  if (!mimeType) {
    throw new EmendaAttachmentError(400, "Envie PDF, DOC, DOCX, TXT, XLS, XLSX, PPT, PPTX, PNG ou JPG.");
  }

  const pdf = extension === ".pdf" &&
    bytes.subarray(0, 5).toString() === "%PDF-" &&
    bytes.subarray(Math.max(0, bytes.length - 1024)).toString().includes("%%EOF");
  const ole = [".doc", ".xls", ".ppt"].includes(extension) &&
    bytes.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  const zippedOffice = [".docx", ".xlsx", ".pptx"].includes(extension) &&
    bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  const plainText = extension === ".txt" && !bytes.includes(0);
  const png = extension === ".png" &&
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = [".jpg", ".jpeg"].includes(extension) &&
    bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!(pdf || ole || zippedOffice || plainText || png || jpeg)) {
    throw new EmendaAttachmentError(400, "O conteúdo do arquivo não corresponde ao formato informado.");
  }
  if (!fileName || !extension) throw new EmendaAttachmentError(400, "O arquivo precisa ter um nome e uma extensão válidos.");
  return { fileName, mimeType, sizeBytes: bytes.length };
}

export type EmendaAttachmentEnvironment = "development" | "production";

export class CloudflareR2EmendaAttachments {
  constructor(
    private readonly config: () => R2Configuration = configuration,
    private readonly request: R2Request = cloudflareRequest,
    private readonly environment: () => EmendaAttachmentEnvironment = runtimeMode,
  ) {}

  private location(path: string) {
    const { accountId, bucket } = this.config();
    const root = `r2/${accountId}/${bucket}/emendas-attachments/`;
    const match = new RegExp(`^${root}(development|production)/(${uuidPattern})/(${uuidPattern})$`).exec(path);
    if (!match) throw new EmendaAttachmentError(400, "Caminho do anexo inválido.");
    if (match[1] !== this.environment()) {
      throw new EmendaAttachmentError(403, "O anexo pertence a outro ambiente.");
    }
    const key = `emendas-attachments/${match[1]}/${match[2]}/${match[3]}`;
    return {
      key,
      endpoint: `/v4/accounts/${accountId}/r2/buckets/${bucket}/objects/${key}`,
    };
  }

  private async send(path: string, method: "PUT" | "GET" | "DELETE", data?: Buffer, mimeType?: string) {
    const location = this.location(path);
    let response: Response;
    try {
      response = await this.request(location.endpoint, {
        method,
        ...(data ? { body: data, headers: { "Content-Type": mimeType ?? "application/octet-stream", "Cache-Control": "private, no-store" } } : {}),
      });
    } catch {
      throw new EmendaAttachmentError(503, "Não foi possível conectar ao armazenamento Cloudflare R2. Tente novamente.");
    }
    if (method === "DELETE" && response.status === 404) return response;
    if (response.ok) return response;
    await response.body?.cancel().catch(() => {});
    if (method === "GET" && response.status === 404) {
      throw new EmendaAttachmentError(404, "Arquivo não encontrado no armazenamento.");
    }
    if (response.status === 401 || response.status === 403) {
      throw new EmendaAttachmentError(503, "O Cloudflare R2 recusou o acesso. Verifique a conexão e as permissões.");
    }
    if (response.status === 429) {
      throw new EmendaAttachmentError(503, "O armazenamento está temporariamente ocupado. Tente novamente.");
    }
    throw new EmendaAttachmentError(502, "Não foi possível concluir a operação no Cloudflare R2.");
  }

  async save(amendmentId: string, data: Buffer, mimeType: string) {
    if (!new RegExp(`^${uuidPattern}$`).test(amendmentId)) {
      throw new EmendaAttachmentError(400, "Identificação da emenda inválida.");
    }
    validateEmendaAttachmentSize(data.length);
    const { accountId, bucket } = this.config();
    const environment = this.environment();
    const documentId = randomUUID();
    const key = `emendas-attachments/${environment}/${amendmentId}/${documentId}`;
    const path = `r2/${accountId}/${bucket}/${key}`;
    try {
      const response = await this.send(path, "PUT", data, mimeType);
      const result = await response.json();
      if (result.success !== true || result.result?.key !== key ||
          Number(result.result?.size) !== data.length) {
        throw new EmendaAttachmentError(502, "O armazenamento não confirmou a gravação integral do arquivo.");
      }
      return { id: documentId, objectPath: path };
    } catch (error) {
      try { await this.remove(path); }
      catch { console.error("Cloudflare R2: não foi possível limpar um anexo não confirmado."); }
      if (error instanceof EmendaAttachmentError) throw error;
      throw new EmendaAttachmentError(502, "O armazenamento não confirmou a gravação do anexo.");
    }
  }

  async open(path: string): Promise<AsyncIterable<Uint8Array>> {
    const response = await this.send(path, "GET");
    if (!response.body) throw new EmendaAttachmentError(502, "O armazenamento retornou um arquivo vazio.");
    const contentLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_EMENDA_ATTACHMENT_BYTES) {
      await response.body.cancel();
      throw new EmendaAttachmentError(502, "O arquivo armazenado ultrapassa o limite de 200 MB.");
    }
    return (async function* () {
      const reader = response.body!.getReader();
      let size = 0;
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          size += chunk.value.byteLength;
          if (size > MAX_EMENDA_ATTACHMENT_BYTES) {
            throw new EmendaAttachmentError(502, "O arquivo armazenado ultrapassa o limite de 200 MB.");
          }
          yield chunk.value;
        }
      } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
      }
    })();
  }

  async remove(path: string) {
    const response = await this.send(path, "DELETE");
    if (response.status === 404) return;
    const result = await response.json().catch(() => null);
    if (result?.success !== true) {
      throw new EmendaAttachmentError(502, "O armazenamento não confirmou a limpeza do anexo.");
    }
  }
}
