import { randomUUID } from "node:crypto";
import type { Express, RequestHandler } from "express";
import multer from "multer";
import sharp from "sharp";
import { ReplitConnectors } from "@replit/connectors-sdk";
import type { User } from "../../shared/schema";

const MAX_BYTES = 5 * 1024 * 1024;
const imageName = /^[0-9a-f-]{36}\.webp$/;
class AvatarError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
type RequestObject = (path: string, options: {
  method: string; body?: Buffer; headers?: Record<string, string>;
}) => Promise<Response>;
let connectors: ReplitConnectors | undefined;

export class AvatarFiles {
  constructor(
    private readonly request: RequestObject = (path, options) =>
      (connectors ??= new ReplitConnectors()).proxy("cloudflare", path, options),
    private readonly configuration = () => ({
      account: process.env.CLOUDFLARE_R2_ACCOUNT_ID ?? "",
      bucket: process.env.CLOUDFLARE_R2_BUCKET ?? "",
    }),
  ) {}
  private endpoint(name: string) {
    if (!imageName.test(name)) throw new AvatarError(404, "Imagem não encontrada.");
    const { account, bucket } = this.configuration();
    if (!/^[0-9a-f]{32}$/.test(account) || !/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(bucket))
      throw new AvatarError(503, "O armazenamento Cloudflare R2 não está configurado.");
    return `/v4/accounts/${account}/r2/buckets/${bucket}/objects/avatars/${name}`;
  }
  private async send(name: string, method: string, data?: Buffer) {
    let response: Response;
    const endpoint = this.endpoint(name);
    try {
      response = await this.request(endpoint, {
        method, ...(data ? { body: data, headers: { "Content-Type": "image/webp" } } : {}),
      });
    } catch {
      throw new AvatarError(503, "Não foi possível conectar ao armazenamento. Tente novamente.");
    }
    if (!response.ok && !(method === "DELETE" && response.status === 404)) {
      await response.body?.cancel().catch(() => {});
      throw new AvatarError(method === "GET" && response.status === 404 ? 404 : 503,
        "Não foi possível acessar a imagem no armazenamento.");
    }
    return response;
  }
  async save(data: Buffer) {
    const name = `${randomUUID()}.webp`;
    try {
      const result = await (await this.send(name, "PUT", data)).json();
      if (result.success !== true || result.result?.key !== `avatars/${name}` ||
          Number(result.result?.size) !== data.length)
        throw new AvatarError(502, "O armazenamento não confirmou o envio completo da imagem.");
      return name;
    } catch (error) {
      await this.remove(name).catch(() => {});
      throw error;
    }
  }
  async remove(name: string) {
    const response = await this.send(name, "DELETE");
    if (response.status !== 404 && (await response.json()).success !== true)
      throw new AvatarError(502, "O armazenamento não confirmou a exclusão da imagem temporária.");
  }
  async open(name: string) {
    const response = await this.send(name, "GET");
    const chunks: Buffer[] = [];
    let size = 0;
    if (!response.body) throw new AvatarError(502, "Imagem vazia no armazenamento.");
    const reader = response.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES) throw new AvatarError(502, "Imagem excede o tamanho permitido.");
        chunks.push(Buffer.from(value));
      }
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    return Buffer.concat(chunks);
  }
}

export function registerAvatarRoutes(app: Express, dependencies: {
  requireAuth: RequestHandler;
  storage: {
    getUser(id: string): Promise<User | undefined>;
    updateUser(id: string, data: { profileImageUrl: string }): Promise<User | undefined>;
  };
  files?: AvatarFiles;
}) {
  const { storage, requireAuth } = dependencies;
  const files = dependencies.files ?? new AvatarFiles();
  const multipart = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_BYTES, files: 1, fields: 0 },
  }).single("file");
  const failure = (res: any, error: unknown) => {
    if (!(error instanceof AvatarError)) console.error("Falha no envio de avatar.");
    res.status(error instanceof AvatarError ? error.status : 500).json({
      message: error instanceof AvatarError ? error.message : "Não foi possível salvar a foto. Tente novamente.",
    });
  };
  app.post("/api/users/:id/avatar", requireAuth, async (req: any, res) => {
    try {
      const actor = await storage.getUser(req.userId);
      if (!actor || (actor.id !== req.params.id && actor.role !== "admin"))
        throw new AvatarError(403, "Você não tem permissão para editar este usuário.");
      if (!await storage.getUser(req.params.id))
        throw new AvatarError(404, "Usuário não encontrado.");
      multipart(req, res, async error => {
        try {
          if (error) throw new AvatarError(400, "Envie apenas uma imagem de até 5 MB.");
          if (!req.file) throw new AvatarError(400, "Selecione uma imagem.");
          if (!["image/jpeg", "image/png", "image/gif", "image/webp"].includes(req.file.mimetype))
            throw new AvatarError(400, "Use uma imagem JPG, PNG, GIF ou WebP.");
          let data: Buffer;
          try {
            const image = sharp(req.file.buffer, { limitInputPixels: 16_000_000 });
            const metadata = await image.metadata();
            if (!["jpeg", "png", "gif", "webp"].includes(metadata.format ?? ""))
              throw new Error("invalid format");
            // Decode and re-encode: reject corrupt images and discard embedded metadata.
            data = await image.rotate().resize(512, 512, { fit: "inside", withoutEnlargement: true }).webp().toBuffer();
          } catch { throw new AvatarError(400, "Arquivo de imagem inválido ou com resolução muito alta."); }
          const name = await files.save(data);
          const profileImageUrl = `/api/avatars/${name}`;
          try {
            const user = await storage.updateUser(req.params.id, { profileImageUrl });
            if (!user) throw new AvatarError(404, "Usuário não encontrado.");
          } catch (error) {
            await files.remove(name).catch(() => console.error("Falha ao limpar avatar temporário."));
            throw error;
          }
          res.json({ message: "Avatar atualizado com sucesso", profileImageUrl });
        } catch (error) { failure(res, error); }
      });
    } catch (error) { failure(res, error); }
  });
  // Councilor photos are also displayed on the public portal. The bucket remains private.
  app.get("/api/avatars/:name", async (req, res) => {
    try {
      const data = await files.open(req.params.name);
      res.set({ "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=86400" }).send(data);
    } catch (error) { failure(res, error); }
  });
}
