import type { RequestHandler } from "express";

type RateLimitOptions = {
  maxRequests: number;
  windowMs: number;
};

const RATE_LIMIT_MESSAGE = "Limite de envios excedido. Tente novamente em alguns minutos.";

export function createContactRateLimit({ maxRequests, windowMs }: RateLimitOptions): RequestHandler {
  if (!Number.isInteger(maxRequests) || maxRequests < 1 || windowMs < 1) {
    throw new Error("Configuração inválida para o limite do formulário de contato.");
  }

  const attemptsByIp = new Map<string, { count: number; expiresAt: number }>();

  return (req, res, next) => {
    const now = Date.now();
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    let attempt = attemptsByIp.get(ip);

    if (!attempt || attempt.expiresAt <= now) {
      attempt = { count: 0, expiresAt: now + windowMs };
      attemptsByIp.set(ip, attempt);
    }

    if (attempt.count >= maxRequests) {
      res.setHeader("Retry-After", String(Math.max(1, Math.ceil((attempt.expiresAt - now) / 1000))));
      return res.status(429).json({
        success: false,
        message: RATE_LIMIT_MESSAGE,
      });
    }

    attempt.count += 1;

    // Discard expired keys occasionally so stale client IPs do not accumulate.
    if (attemptsByIp.size > 1000) {
      attemptsByIp.forEach((value, key) => {
        if (value.expiresAt <= now) attemptsByIp.delete(key);
      });
    }

    next();
  };
}

export const contactRateLimit = createContactRateLimit({
  maxRequests: 5,
  windowMs: 15 * 60 * 1000,
});
