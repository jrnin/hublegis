/** Fail closed: production effects require explicit configuration and deployment context. */
export function runtimeMode(env: NodeJS.ProcessEnv = process.env): "development" | "production" {
  const mode = env.APP_RUNTIME_MODE ?? "development";
  if (mode !== "development" && mode !== "production")
    throw new Error("APP_RUNTIME_MODE inválido.");
  if (mode === "production" && (env.NODE_ENV !== "production" || env.REPLIT_DEPLOYMENT !== "1"))
    throw new Error("Efeitos produtivos exigem contexto de publicação confirmado.");
  if (mode === "development" && (env.NODE_ENV === "production" || env.REPLIT_DEPLOYMENT === "1"))
    throw new Error("Publicação exige APP_RUNTIME_MODE=production explícito.");
  return mode;
}

export function simulated() { return runtimeMode() === "development"; }

export function assertDevelopmentDatabase(name: string, env: NodeJS.ProcessEnv = process.env) {
  if (runtimeMode(env) !== "development") throw new Error("Operação permitida somente em desenvolvimento.");
  if (!env.DEV_DATABASE_NAME || name !== env.DEV_DATABASE_NAME)
    throw new Error("Destino Development não confirmado; operação bloqueada.");
}

export function assertMaintenance(env: NodeJS.ProcessEnv = process.env) {
  if (runtimeMode(env) !== "development" || env.ALLOW_DEV_SCHEMA_CHANGES !== "explicit" || !env.DEV_DATABASE_NAME)
    throw new Error("Alteração estrutural exige autorização explícita e destino Development confirmado.");
}

/** Compare non-secret target identifiers without logging/parsing credentials into output. */
export function assertDatabaseConnection(connection: string, env: NodeJS.ProcessEnv = process.env) {
  const mode = runtimeMode(env);
  if (mode === "production") return;
  let url: URL;
  try { url = new URL(connection); } catch { throw new Error("Configuração PostgreSQL inválida."); }
  const expectedHost = env.DEV_DATABASE_HOST ?? env.PGHOST;
  if (!expectedHost || !env.DEV_DATABASE_NAME ||
      url.hostname !== expectedHost ||
      decodeURIComponent(url.pathname.slice(1)) !== env.DEV_DATABASE_NAME)
    throw new Error("Identificadores do banco Development ausentes ou divergentes.");
}
