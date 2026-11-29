import { ReplitConnectors } from "@replit/connectors-sdk";
import { simulated } from "../environment/policy";
import { memoryR2Configuration, memoryR2Request } from "../environment/memoryStorage";
import { MAX_PROCUREMENT_FILE_BYTES } from "../../shared/procurement";
import { ProcurementError } from "./store";
import type { ProcurementFiles } from "./files";
import { procurementObjectName, validProcurementObjectName, type ProcurementFileContext } from "./filePaths";

type R2Configuration = { accountId: string; bucket: string };
type R2Request = (path: string, options: {
  method: string; headers?: Record<string, string>; body?: Buffer;
}) => Promise<Response>;
const prefix = "procurement-attachments/";
let connectors: ReplitConnectors | undefined;
const cloudflareRequest: R2Request = (path, options) =>
  simulated() ? memoryR2Request(path, options) : (connectors ??= new ReplitConnectors()).proxy("cloudflare", path, options);

function configuration(): R2Configuration {
  if (simulated()) return memoryR2Configuration();
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID ?? "";
  const bucket = process.env.CLOUDFLARE_R2_BUCKET ?? "";
  if (!/^[0-9a-f]{32}$/.test(accountId) ||
      !/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(bucket)) {
    throw new ProcurementError(503, "O armazenamento Cloudflare R2 não está configurado. Contate o administrador.");
  }
  return { accountId, bucket };
}

/** R2's authenticated object API; the connector owns the token, never the app. */
export class CloudflareR2ProcurementFiles implements ProcurementFiles {
  constructor(
    private readonly config: () => R2Configuration = configuration,
    private readonly request: R2Request = cloudflareRequest,
  ) {}

  private location(path: string) {
    const { accountId, bucket } = this.config();
    const root = `r2/${accountId}/${bucket}/${prefix}`;
    if (!path.startsWith(root) || !validProcurementObjectName(path.slice(root.length))) {
      throw new ProcurementError(400, "Caminho de documento de licitação inválido.");
    }
    // Cloudflare requires literal slashes within an object key.
    const key = `${prefix}${path.slice(root.length)}`;
    return { endpoint: `/v4/accounts/${accountId}/r2/buckets/${bucket}/objects/${key}`, key };
  }

  private async send(path: string, method: string, data?: Buffer, mimeType?: string) {
    const { endpoint } = this.location(path);
    let response: Response;
    try {
      response = await this.request(endpoint, {
        method,
        ...(data ? { body: data, headers: { "Content-Type": mimeType!, "Cache-Control": "private, no-store" } } : {}),
      });
    } catch {
      throw new ProcurementError(503, "Não foi possível conectar ao armazenamento Cloudflare R2. Tente novamente.");
    }
    if (method === "DELETE" && response.status === 404) return response;
    if (response.ok) return response;
    await response.body?.cancel().catch(() => {});
    if (method === "GET" && response.status === 404)
      throw new ProcurementError(404, "Arquivo não encontrado no armazenamento.");
    if (response.status === 401 || response.status === 403)
      throw new ProcurementError(503, "O Cloudflare R2 recusou o acesso. O administrador deve verificar a conexão e as permissões.");
    if (response.status === 429)
      throw new ProcurementError(503, "O armazenamento está temporariamente ocupado. Aguarde e tente novamente.");
    throw new ProcurementError(502, "Não foi possível concluir a operação no Cloudflare R2.");
  }

  async save(id: string, data: Buffer, mimeType: string, context: ProcurementFileContext): Promise<string> {
    const objectName = procurementObjectName(id, context);
    if (!data.length || data.length > MAX_PROCUREMENT_FILE_BYTES)
      throw new ProcurementError(400, "Cada documento deve ter entre 1 byte e 20 MB.");
    const { accountId, bucket } = this.config();
    const key = `${prefix}${objectName}`;
    const path = `r2/${accountId}/${bucket}/${key}`;
    try {
      const response = await this.send(path, "PUT", data, mimeType);
      const result = await response.json();
      if (result.success !== true || result.result?.key !== key ||
          Number(result.result?.size) !== data.length) {
        throw new ProcurementError(502, "O armazenamento não confirmou a gravação integral do arquivo.");
      }
      return path;
    } catch (error) {
      // This UUID belongs only to the current upload, not an existing record.
      try { await this.remove(path); }
      catch { console.error("Cloudflare R2: não foi possível limpar um upload não confirmado."); }
      if (error instanceof ProcurementError) throw error;
      throw new ProcurementError(502, "O armazenamento não confirmou a gravação do arquivo.");
    }
  }

  async open(path: string): Promise<AsyncIterable<Uint8Array>> {
    const response = await this.send(path, "GET");
    if (!response.body) throw new ProcurementError(502, "O armazenamento retornou um arquivo vazio.");
    if (Number(response.headers.get("content-length")) > MAX_PROCUREMENT_FILE_BYTES) {
      await response.body.cancel();
      throw new ProcurementError(502, "O arquivo no armazenamento ultrapassa o tamanho permitido.");
    }
    return (async function* () {
      const reader = response.body!.getReader();
      let size = 0;
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          size += chunk.value.byteLength;
          if (size > MAX_PROCUREMENT_FILE_BYTES)
            throw new ProcurementError(502, "O arquivo no armazenamento ultrapassa o tamanho permitido.");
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
    const result = await response.json();
    if (result.success !== true)
      throw new ProcurementError(502, "O armazenamento não confirmou a limpeza do arquivo.");
  }
}
