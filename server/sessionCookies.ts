export type SessionCookieOptions = {
  path?: string;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "lax" | "strict" | "none";
  maxAge?: number;
};

export type SessionCookieClearer = {
  clearCookie(name: string, options?: SessionCookieOptions): unknown;
};

export type DestroyableSession = {
  destroy(callback: (error?: Error) => void): void;
};

export function getSessionCookieConfig(development: boolean) {
  return {
    name: development ? "urania.dev.sid" : "connect.sid",
    options: {
      httpOnly: true,
      secure: !development,
      sameSite: "lax" as const,
    },
  };
}

export function getEmailLogoutCookieConfig(development: boolean) {
  return {
    name: development ? "urania.dev.sid" : "connect.sid",
    // Keep the current production clear-cookie attributes unchanged.
    options: development
      ? { path: "/", httpOnly: true, secure: false, sameSite: "lax" as const }
      : { path: "/", httpOnly: true, secure: false },
  };
}

export function clearEmailLogoutCookie(response: SessionCookieClearer, development: boolean) {
  const cookie = getEmailLogoutCookieConfig(development);
  response.clearCookie(cookie.name, cookie.options);
}

export function destroyEmailSession(
  session: DestroyableSession | undefined,
  response: SessionCookieClearer,
  development: boolean,
  complete: (error?: Error) => void,
) {
  const finish = (error?: Error) => {
    clearEmailLogoutCookie(response, development);
    complete(error);
  };
  if (session) session.destroy(finish);
  else finish();
}
