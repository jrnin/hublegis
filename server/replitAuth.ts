import * as client from "openid-client";
import { Strategy, type VerifyFunction } from "openid-client/passport";

import passport from "passport";
import session from "express-session";
import type { Express, RequestHandler } from "express";
import memoize from "memoizee";
import connectPg from "connect-pg-simple";
import { storage } from "./storage";
import { randomBytes } from "node:crypto";
import { simulated } from "./environment/policy";
import { getSessionCookieConfig } from "./sessionCookies";
import { resolveProvisionedReplitUser } from "./replitAuthIdentity";

const developmentSessionSecret = randomBytes(32).toString("hex");
const developmentSessions = new session.MemoryStore();

if (!process.env.REPLIT_DOMAINS) {
  throw new Error("Environment variable REPLIT_DOMAINS not provided");
}

const getOidcConfig = memoize(
  async () => {
    return await client.discovery(
      new URL(process.env.ISSUER_URL ?? "https://replit.com/oidc"),
      process.env.REPL_ID!
    );
  },
  { maxAge: 3600 * 1000 }
);

export function getSession() {
  const development = simulated();
  const cookie = getSessionCookieConfig(development);
  if (!development && !process.env.SESSION_SECRET)
    throw new Error("SESSION_SECRET obrigatório em produção.");
  const sessionTtl = 7 * 24 * 60 * 60 * 1000; // 1 week
  const pgStore = connectPg(session);
  const sessionStore = development ? developmentSessions : new pgStore({
    conString: process.env.DATABASE_URL,
    createTableIfMissing: false,
    ttl: sessionTtl,
    tableName: "sessions",
  });
  return session({
    name: cookie.name,
    secret: development ? developmentSessionSecret : process.env.SESSION_SECRET!,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      ...cookie.options,
      maxAge: sessionTtl,
    },
  });
}

function updateUserSession(
  user: any,
  tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers
) {
  const claims = tokens.claims();
  user.claims = {
    ...claims,
    ...(user.localUserId ? { sub: user.localUserId } : {}),
  };
  user.access_token = tokens.access_token;
  user.refresh_token = tokens.refresh_token;
  user.expires_at = user.claims?.exp;
}

export async function setupAuth(app: Express) {
  app.set("trust proxy", 1);
  app.use(getSession());
  app.use(passport.initialize());
  app.use(passport.session());

  const config = await getOidcConfig();

  const verify: VerifyFunction = async (
    tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers,
    verified: passport.AuthenticateCallback
  ) => {
    try {
      const claims = tokens.claims();
      if (!claims) {
        verified(null, false);
        return;
      }

      const localUser = await resolveProvisionedReplitUser(
        claims,
        (email) => storage.getUserByEmail(email),
        {
          isDevelopment: simulated(),
          developmentAllowedEmail: process.env.DEV_REPLIT_AUTH_ALLOWED_EMAIL,
        },
      );

      if (!localUser) {
        verified(null, false);
        return;
      }

      const user: Record<string, any> = {
        id: localUser.id,
        localUserId: localUser.id,
        email: localUser.email,
        name: localUser.name,
        role: localUser.role,
        isActive: localUser.isActive,
        emailVerified: localUser.emailVerified,
      };
      updateUserSession(user, tokens);
      verified(null, user);
    } catch {
      verified(new Error("Não foi possível validar a conta local."));
    }
  };

  for (const domain of process.env
    .REPLIT_DOMAINS!.split(",")) {
    const strategy = new Strategy(
      {
        name: `replitauth:${domain}`,
        config,
        scope: "openid email profile offline_access",
        callbackURL: `https://${domain}/api/callback`,
      },
      verify,
    );
    passport.use(strategy);
  }

  passport.serializeUser((user: Express.User, cb) => cb(null, user));
  passport.deserializeUser((user: Express.User, cb) => cb(null, user));

  app.get("/api/login", (req, res, next) => {
    passport.authenticate(`replitauth:${req.hostname}`, {
      prompt: "login consent",
      scope: ["openid", "email", "profile", "offline_access"],
    })(req, res, next);
  });

  app.get("/api/callback", (req, res, next) => {
    passport.authenticate(`replitauth:${req.hostname}`, {
      successReturnToOrRedirect: "/",
      failureRedirect: "/?auth=not-authorized",
    })(req, res, next);
  });

  app.get("/api/logout", (req, res) => {
    req.logout(() => {
      res.redirect(
        client.buildEndSessionUrl(config, {
          client_id: process.env.REPL_ID!,
          post_logout_redirect_uri: `${req.protocol}://${req.hostname}`,
        }).href
      );
    });
  });
}

export const isAuthenticated: RequestHandler = async (req, res, next) => {
  const user = req.user as any;

  if (!req.isAuthenticated() || !user?.localUserId) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const localUser = await storage.getUser(user.localUserId);
    if (!localUser?.isActive) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    Object.assign(user, {
      id: localUser.id,
      localUserId: localUser.id,
      role: localUser.role,
      isActive: localUser.isActive,
      email: localUser.email,
      name: localUser.name,
      claims: { ...user.claims, sub: localUser.id },
    });
  } catch {
    return res.status(401).json({ message: "Unauthorized" });
  }

  if (!user.expires_at) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const now = Math.floor(Date.now() / 1000);
  if (now <= user.expires_at) {
    return next();
  }

  const refreshToken = user.refresh_token;
  if (!refreshToken) {
    return res.redirect("/api/login");
  }

  try {
    const config = await getOidcConfig();
    const tokenResponse = await client.refreshTokenGrant(config, refreshToken);
    updateUserSession(user, tokenResponse);
    return next();
  } catch (error) {
    return res.redirect("/api/login");
  }
};
