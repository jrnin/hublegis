import { Readable } from "node:stream";

// Process-local, bounded, synthetic data only. Never falls back to a remote client.
const objects = new Map<string, { data: Buffer; metadata: Record<string, any> }>();
const LIMIT = 100 * 1024 * 1024;
const R2_SIMULATED_LIMIT = 350 * 1024 * 1024;
export function memoryFile(key: string, limit = LIMIT) {
  return {
    name: key,
    async save(data: Buffer, options: any = {}) {
      const used = Array.from(objects.values()).reduce((sum, item) => sum + item.data.length, 0);
      if (used - (objects.get(key)?.data.length ?? 0) + data.length > limit)
        throw new Error(`Armazenamento simulado cheio (${Math.floor(limit / (1024 * 1024))} MB).`);
      objects.set(key, { data, metadata: { ...options.metadata, size: data.length } });
    },
    async exists() { return [objects.has(key)]; },
    async delete() { objects.delete(key); },
    async getMetadata() {
      const item = objects.get(key);
      if (!item) throw new Error("Arquivo simulado não encontrado.");
      return [{ ...item.metadata }];
    },
    async setMetadata(metadata: Record<string, any>) {
      const item = objects.get(key);
      if (!item) throw new Error("Arquivo simulado não encontrado.");
      item.metadata = { ...item.metadata, ...metadata };
    },
    createReadStream() {
      const item = objects.get(key);
      if (!item) throw new Error("Arquivo simulado não encontrado.");
      return Readable.from([Buffer.from(item.data)]);
    },
    async download() {
      const item = objects.get(key);
      if (!item) throw new Error("Arquivo simulado não encontrado.");
      return [Buffer.from(item.data)];
    },
  };
}

export async function memoryR2Request(path: string, options: { method: string; body?: Buffer; headers?: Record<string, string> }) {
  if (!path.startsWith("/v4/accounts/" + "0".repeat(32) + "/r2/buckets/development-simulated/objects/"))
    throw new Error("Destino remoto proibido no armazenamento simulado.");
  const file = memoryFile(path, R2_SIMULATED_LIMIT);
  if (options.method === "PUT") {
    await file.save(options.body ?? Buffer.alloc(0), { metadata: { contentType: options.headers?.["Content-Type"] } });
    return Response.json({ success: true, result: { key: path.split("/objects/")[1], size: options.body?.length ?? 0 } });
  }
  if (options.method === "DELETE") { await file.delete(); return Response.json({ success: true }); }
  if (options.method !== "GET") throw new Error("Operação simulada não suportada.");
  if (!(await file.exists())[0]) return new Response(null, { status: 404 });
  const [data] = await file.download();
  const [metadata] = await file.getMetadata();
  return new Response(new Uint8Array(data), { headers: { "Content-Type": metadata.contentType ?? "application/octet-stream", "Content-Length": String(data.length) } });
}

export const memoryR2Configuration = () => ({ accountId: "0".repeat(32), bucket: "development-simulated" });
