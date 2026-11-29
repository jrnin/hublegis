import { createHash } from "node:crypto";
import { simulated } from "../environment/policy";
import { memoryR2Configuration, memoryR2Request } from "../environment/memoryStorage";
import { readFile } from "node:fs/promises";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { bulkLimits, type BulkModule } from "@shared/bulkRecords";
import type { BulkFile, BulkObjects } from "./http";

type R2Configuration = { accountId: string; bucket: string };
type R2Request = (path: string, options: {
  method: string;
  headers?: Record<string, string>;
  body?: Buffer;
}) => Promise<Response>;

let connectors: ReplitConnectors | undefined;
const cloudflareRequest: R2Request = (path, options) =>
  simulated() ? memoryR2Request(path, options) : (connectors ??= new ReplitConnectors()).proxy("cloudflare", path, options);

export class BulkR2Error extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "BulkR2Error";
  }
}

function configuration(): R2Configuration {
  if (simulated()) return memoryR2Configuration();
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID ?? "";
  const bucket = process.env.CLOUDFLARE_R2_BUCKET ?? "";
  if (!/^[0-9a-f]{32}$/.test(accountId) ||
      !/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(bucket)) {
    throw new BulkR2Error(503, "O armazenamento Cloudflare R2 não está configurado. Contate o administrador.");
  }
  return { accountId, bucket };
}

const uuidPattern = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

export class CloudflareR2BulkFiles implements BulkObjects {
  constructor(
    private readonly config: () => R2Configuration = configuration,
    private readonly request: R2Request = cloudflareRequest,
  ) {}

  prefix(module: BulkModule, actor: string, batchId: string) {
    if (!new RegExp(`^${uuidPattern}$`).test(batchId) || !actor)
      throw new BulkR2Error(400, "Identificação do lote inválida.");
    const { accountId, bucket } = this.config();
    const actorHash = createHash("sha256").update(actor).digest("hex").slice(0, 24);
    return `r2/${accountId}/${bucket}/bulk-records/${module}/${actorHash}/${batchId}/`;
  }

  private location(objectPath: string) {
    const { accountId, bucket } = this.config();
    const root = `r2/${accountId}/${bucket}/bulk-records/`;
    const expression = new RegExp(
      `^${root}(activity|document)/([a-f0-9]{24})/(${uuidPattern})/(${uuidPattern})/(\\d{2}-[a-f0-9]{64})$`,
    );
    const match = expression.exec(objectPath);
    if (!match) throw new BulkR2Error(400, "Caminho do arquivo do lote inválido.");
    return {
      key: `bulk-records/${objectPath.slice(root.length)}`,
      module: match[1] as BulkModule,
      actorHash: match[2],
    };
  }

  private async send(objectPath: string, method: "PUT" | "GET" | "DELETE", data?: Buffer, mimeType?: string) {
    const { key } = this.location(objectPath);
    const { accountId, bucket } = this.config();
    let response: Response;
    try {
      response = await this.request(`/v4/accounts/${accountId}/r2/buckets/${bucket}/objects/${key}`, {
        method,
        ...(data ? {
          body: data,
          headers: { "Content-Type": mimeType || "application/octet-stream", "Cache-Control": "private, no-store" },
        } : {}),
      });
    } catch {
      throw new BulkR2Error(503, "Não foi possível conectar ao armazenamento Cloudflare R2. Tente novamente.");
    }
    if (method === "DELETE" && response.status === 404) return response;
    if (response.ok) return response;
    await response.body?.cancel().catch(() => {});
    if (method === "GET" && response.status === 404)
      throw new BulkR2Error(404, "Arquivo do lote não encontrado no armazenamento.");
    if (response.status === 401 || response.status === 403)
      throw new BulkR2Error(503, "O Cloudflare R2 recusou o acesso. Verifique a conexão e as permissões.");
    if (response.status === 429)
      throw new BulkR2Error(503, "O armazenamento está temporariamente ocupado. Tente novamente.");
    throw new BulkR2Error(502, "Não foi possível concluir a operação no Cloudflare R2.");
  }

  async put(file: BulkFile, objectPath: string, actor: string, module: BulkModule) {
    const location = this.location(objectPath);
    const expectedActor = createHash("sha256").update(actor).digest("hex").slice(0, 24);
    if (location.module !== module || location.actorHash !== expectedActor)
      throw new BulkR2Error(403, "O arquivo não pertence a este lote.");
    const data = await readFile(file.path);
    if (!data.length || data.length > bulkLimits.fileBytes)
      throw new BulkR2Error(400, `Cada arquivo deve ter entre 1 byte e ${Math.floor(bulkLimits.fileBytes / (1024 * 1024))} MB.`);

    try {
      const response = await this.send(objectPath, "PUT", data, file.mime);
      let result: any;
      try { result = await response.json(); }
      catch { throw new BulkR2Error(502, "O armazenamento não confirmou o envio completo do arquivo."); }
      if (result.success !== true || result.result?.key !== location.key ||
          Number(result.result?.size) !== data.length) {
        throw new BulkR2Error(502, "O armazenamento não confirmou o envio completo do arquivo.");
      }
    } catch (error) {
      try { await this.remove(objectPath); }
      catch { console.error("Cloudflare R2: não foi possível limpar um upload não confirmado do lote."); }
      throw error;
    }
  }

  async open(objectPath: string) {
    const response = await this.send(objectPath, "GET");
    if (!response.body) throw new BulkR2Error(502, "O armazenamento retornou um arquivo vazio.");
    const contentLength = Number(response.headers.get("content-length"));
    if (contentLength > bulkLimits.fileBytes) {
      await response.body.cancel();
      throw new BulkR2Error(502, "O arquivo do lote ultrapassa o tamanho permitido.");
    }

    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > bulkLimits.fileBytes)
          throw new BulkR2Error(502, "O arquivo do lote ultrapassa o tamanho permitido.");
        chunks.push(Buffer.from(value));
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    return Buffer.concat(chunks);
  }

  async remove(objectPath: string) {
    const response = await this.send(objectPath, "DELETE");
    if (response.status === 404) return;
    let result: any;
    try { result = await response.json(); }
    catch { throw new BulkR2Error(502, "O armazenamento não confirmou a limpeza do arquivo."); }
    if (result.success !== true)
      throw new BulkR2Error(502, "O armazenamento não confirmou a limpeza do arquivo.");
  }
}
