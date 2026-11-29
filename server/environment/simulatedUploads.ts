import { randomUUID } from "node:crypto";
import express, { type Express } from "express";
import { simulated } from "./policy";
import { memoryFile } from "./memoryStorage";

const tickets = new Map<string, { key: string; expires: number; used?: boolean }>();
export function simulatedObjectPath(path: string) {
  const token = path.split("?")[0].split("/api/development-storage/")[1];
  const item = token && tickets.get(token);
  if (!item || item.expires < Date.now()) throw new Error("Referência de upload simulado inválida ou expirada.");
  return `https://storage.googleapis.com/${item.key}`;
}
export function simulatedUploadUrl(key: string, method: string) {
  if (method !== "PUT") throw new Error("Somente upload PUT simulado é permitido.");
  for (const [token, item] of Array.from(tickets)) if (item.expires < Date.now()) tickets.delete(token);
  if (tickets.size >= 1000) throw new Error("Limite de uploads simulados atingido.");
  const token = randomUUID();
  tickets.set(token, { key, expires: Date.now() + 300_000 });
  return `/api/development-storage/${token}`;
}
export function registerSimulatedUploads(app: Express) {
  if (!simulated()) return;
  app.put("/api/development-storage/:token", express.raw({ type: () => true, limit: "20mb" }), async (req, res) => {
    const item = tickets.get(req.params.token);
    if (!simulated() || !item || item.used || item.expires < Date.now()) return res.sendStatus(403);
    item.used = true;
    try {
      await memoryFile(item.key).save(req.body, { metadata: { contentType: req.get("content-type") } });
      res.sendStatus(200);
    } catch { res.status(503).json({ message: "Não foi possível salvar o arquivo simulado." }); }
  });
}
