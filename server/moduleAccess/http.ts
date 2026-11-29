import type { Express, RequestHandler, Request } from "express";
import { ZodError } from "zod";
import { allowedModules, modulesForApi, updateModuleAccessSchema, allAccessModules, type AccessModule } from "../../shared/moduleAccess";
import { loadActiveLocalUser, type LocalAuthUser } from "../localAuthPolicy";
import { moduleAccessRepository, type ModuleAccessRepository } from "./repository";

function candidateId(req: Request): unknown {
  return req.isAuthenticated?.() ? (req.user as any)?.localUserId : (req.session as any)?.userId;
}
const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** Public reads stay public even when an administrator has a session cookie. */
export function isAccessExempt(path: string, method: string): boolean {
  if (under(path, "/api/public")) return true;
  if (under(path, "/api/session-agenda-notifications")) return true;
  if (["/api/auth", "/api/login", "/api/logout", "/api/callback", "/api/verify-email"].some(p => under(path, p))) return true;
  if (path === "/api/register") return true; // existing route explicitly rejects public registration
  if (method === "GET" && ["/api/weather", "/api/avatars"].some(p => under(path, p))) return true;
  if (path === "/api/service-ratings" && method === "POST") return true;
  return false;
}

export function createModuleAccessGuard(
  findUser: (id: string) => Promise<LocalAuthUser | undefined>,
  repository: Pick<ModuleAccessRepository, "read"> = moduleAccessRepository,
): RequestHandler {
  return async (req, res, next) => {
    const path = req.path;
    if (!path.startsWith("/api/") || isAccessExempt(path, req.method)) return next();
    try {
      const user = await loadActiveLocalUser(candidateId(req), findUser);
      if (!user) return res.status(401).json({ message: "Você precisa de uma conta local ativa para acessar este recurso." });
      (req as any).moduleAccessUser = user;
      res.setHeader("Cache-Control", "no-store");
      if (user.role === "admin") return next();
      if (path === "/api/module-access/mine") return next();
      if (under(path, "/api/module-access")) return res.status(403).json({ message: "Somente administradores podem gerenciar permissões." });
      // Keep one's own profile/avatar accessible without granting access to the user directory.
      const own = path.match(/^\/api\/users\/([^/]+)(\/avatar(?:\/upload-url)?)?$/);
      if (own && decodeURIComponent(own[1]) === user.id && (
        own[2] ? ["PUT", "POST"].includes(req.method) : ["GET", "PUT"].includes(req.method)
      )) return next();

      const { permissions } = await repository.read();
      const modules = allowedModules(user.role, permissions);
      const required = modulesForApi(path, req.method);
      let permitted = required?.some(module => modules.includes(module)) ?? false;
      // Cross-module searches include private administrative data; partial access is insufficient.
      if (under(path, "/api/search") || under(path, "/api/mentions/search")) {
        permitted = (["activities", "documents", "events", "users"] as AccessModule[]).every(m => modules.includes(m));
      }
      if (!permitted) return res.status(403).json({ message: "Seu perfil não tem acesso a este módulo." });
      return next();
    } catch {
      return res.status(503).json({ message: "Não foi possível verificar os módulos permitidos. Tente novamente." });
    }
  };
}

export function registerModuleAccessRoutes(
  app: Express,
  requireAuth: RequestHandler,
  requireAdmin: RequestHandler,
  repository: ModuleAccessRepository = moduleAccessRepository,
) {
  app.get("/api/module-access/mine", requireAuth, async (req: any, res) => {
    try {
      const role = req.authorizedUser.role;
      const modules = role === "admin" ? allAccessModules.map(m => m.id) : allowedModules(role, (await repository.read()).permissions);
      res.set("Cache-Control", "no-store").json({ role, modules });
    } catch {
      res.status(503).json({ message: "Não foi possível consultar as permissões de acesso." });
    }
  });
  app.get("/api/module-access/settings", requireAdmin, async (_req, res) => {
    try { res.set("Cache-Control", "no-store").json(await repository.read()); }
    catch { res.status(503).json({ message: "Não foi possível consultar as permissões." }); }
  });
  app.put("/api/module-access/settings", requireAdmin, async (req: any, res) => {
    try {
      const { permissions, revision } = updateModuleAccessSchema.parse(req.body);
      if (!await repository.write(permissions, revision, req.authorizedUser.id)) {
        return res.status(409).json({ message: "As permissões foram alteradas por outro administrador. Recarregue antes de salvar." });
      }
      res.set("Cache-Control", "no-store").json(await repository.read());
    } catch (error) {
      if (error instanceof ZodError) return res.status(400).json({ message: "Configuração de perfis inválida.", errors: error.issues });
      res.status(503).json({ message: "Não foi possível salvar as permissões." });
    }
  });
}
