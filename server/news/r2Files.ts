import { randomUUID } from "node:crypto";
import { simulated } from "../environment/policy";
import { memoryR2Configuration, memoryR2Request } from "../environment/memoryStorage";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { MAX_NEWS_MEDIA_FILE_BYTES } from "./mediaValidation";

type R2Configuration = { accountId: string; bucket: string };
type R2Request = (path: string, options: {
  method: string;
  headers?: Record<string, string>;
  body?: Buffer;
}) => Promise<Response>;

let connectors: ReplitConnectors | undefined;
const cloudflareRequest: R2Request = (path, options) =>
  simulated() ? memoryR2Request(path, options) : (connectors ??= new ReplitConnectors()).proxy("cloudflare", path, options);

export class NewsR2Error extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "NewsR2Error";
  }
}

function configuration(): R2Configuration {
  if (simulated()) return memoryR2Configuration();
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID ?? "";
  const bucket = process.env.CLOUDFLARE_R2_BUCKET ?? "";
  if (!/^[0-9a-f]{32}$/.test(accountId) ||
      !/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(bucket)) {
    throw new NewsR2Error(503, "O armazenamento Cloudflare R2 não está configurado. Contate o administrador.");
  }
  return { accountId, bucket };
}

const namespace = "news-media/";
const uuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const allowedTypes = new Set([
  "image/jpeg", "image/png", "image/webp", "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export class CloudflareR2NewsFiles {
  constructor(
    private readonly config: () => R2Configuration = configuration,
    private readonly request: R2Request = cloudflareRequest,
  ) {}

  private key(publicUrl: string) {
    this.config();
    const match = new RegExp(`^/api/public/news-media/(\\d{4})/(\\d{2})/(${uuid})$`).exec(publicUrl);
    if (!match || Number(match[2]) < 1 || Number(match[2]) > 12)
      throw new NewsR2Error(400, "Caminho da mídia da notícia inválido.");
    return `${namespace}${match[1]}/${match[2]}/${match[3]}`;
  }

  validatePublicUrl(publicUrl: string) {
    this.key(publicUrl);
    return publicUrl;
  }

  private async send(publicUrl: string, method: "PUT" | "GET" | "DELETE", data?: Buffer, mimeType?: string) {
    const key = this.key(publicUrl);
    const { accountId, bucket } = this.config();
    let response: Response;
    try {
      response = await this.request(`/v4/accounts/${accountId}/r2/buckets/${bucket}/objects/${key}`, {
        method,
        ...(data ? {
          body: data,
          headers: { "Content-Type": mimeType || "application/octet-stream", "Cache-Control": "public, max-age=3600" },
        } : {}),
      });
    } catch {
      throw new NewsR2Error(503, "Não foi possível conectar ao armazenamento Cloudflare R2. Tente novamente.");
    }
    if (method === "DELETE" && response.status === 404) return response;
    if (response.ok) return response;
    await response.body?.cancel().catch(() => {});
    if (method === "GET" && response.status === 404)
      throw new NewsR2Error(404, "Arquivo da notícia não encontrado no armazenamento.");
    if (response.status === 401 || response.status === 403)
      throw new NewsR2Error(503, "O Cloudflare R2 recusou o acesso. Verifique a conexão e as permissões.");
    if (response.status === 429)
      throw new NewsR2Error(503, "O armazenamento está temporariamente ocupado. Tente novamente.");
    throw new NewsR2Error(502, "Não foi possível concluir a operação no Cloudflare R2.");
  }

  async save(data: Buffer, mimeType: string, now = new Date()) {
    if (!data.length || data.length > MAX_NEWS_MEDIA_FILE_BYTES)
      throw new NewsR2Error(400, "Cada arquivo deve ter entre 1 byte e 10 MB.");
    if (!allowedTypes.has(mimeType))
      throw new NewsR2Error(400, "Tipo de mídia da notícia não permitido.");
    const year = String(now.getFullYear());
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const publicUrl = `/api/public/news-media/${year}/${month}/${randomUUID()}`;
    const key = `${namespace}${year}/${month}/${publicUrl.split("/").pop()}`;
    try {
      const response = await this.send(publicUrl, "PUT", data, mimeType);
      let result: any;
      try { result = await response.json(); }
      catch { throw new NewsR2Error(502, "O armazenamento não confirmou o envio completo do arquivo."); }
      if (result.success !== true || result.result?.key !== key ||
          Number(result.result?.size) !== data.length) {
        throw new NewsR2Error(502, "O armazenamento não confirmou o envio completo do arquivo.");
      }
      return publicUrl;
    } catch (error) {
      try { await this.remove(publicUrl); }
      catch { console.error("Cloudflare R2: não foi possível limpar uma mídia não confirmada da notícia."); }
      throw error;
    }
  }

  async open(publicUrl: string) {
    const response = await this.send(publicUrl, "GET");
    if (!response.body) throw new NewsR2Error(502, "O armazenamento retornou um arquivo vazio.");
    const contentLength = Number(response.headers.get("content-length"));
    if (contentLength > MAX_NEWS_MEDIA_FILE_BYTES) {
      await response.body.cancel();
      throw new NewsR2Error(502, "O arquivo ultrapassa o tamanho permitido.");
    }

    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_NEWS_MEDIA_FILE_BYTES)
          throw new NewsR2Error(502, "O arquivo ultrapassa o tamanho permitido.");
        chunks.push(Buffer.from(value));
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    const mimeType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() || "application/octet-stream";
    return { data: Buffer.concat(chunks), mimeType };
  }

  async remove(publicUrl: string) {
    const response = await this.send(publicUrl, "DELETE");
    if (response.status === 404) return;
    let result: any;
    try { result = await response.json(); }
    catch { throw new NewsR2Error(502, "O armazenamento não confirmou a limpeza do arquivo."); }
    if (result.success !== true)
      throw new NewsR2Error(502, "O armazenamento não confirmou a limpeza do arquivo.");
  }
}
