export interface ReplitIdentityClaims {
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
}

export interface ProvisionedAuthUser {
  id: string;
  email: string;
  emailVerified: boolean | null;
  isActive: boolean;
  role: string;
  name?: string | null;
}

export function isReplitAuthEmailAllowed(
  email: string,
  isDevelopment: boolean,
  developmentAllowedEmail?: string,
): boolean {
  if (!isDevelopment) {
    return true;
  }

  const allowedEmail = developmentAllowedEmail?.trim();
  return Boolean(
    allowedEmail &&
    email.trim().toLowerCase() === allowedEmail.toLowerCase(),
  );
}

export async function resolveProvisionedReplitUser(
  claims: ReplitIdentityClaims,
  findByEmail: (email: string) => Promise<ProvisionedAuthUser | undefined>,
  options: {
    isDevelopment: boolean;
    developmentAllowedEmail?: string;
  },
): Promise<ProvisionedAuthUser | null> {
  const subject = typeof claims.sub === "string" ? claims.sub.trim() : "";
  const email = typeof claims.email === "string" ? claims.email.trim() : "";

  if (!subject || !email || claims.email_verified !== true) {
    return null;
  }
  if (!isReplitAuthEmailAllowed(
    email,
    options.isDevelopment,
    options.developmentAllowedEmail,
  )) {
    return null;
  }

  const user = await findByEmail(email);
  if (
    !user ||
    !user.id ||
    !user.email ||
    user.email.trim().toLowerCase() !== email.toLowerCase() ||
    user.emailVerified !== true ||
    user.isActive !== true ||
    !user.role?.trim()
  ) {
    return null;
  }

  return user;
}
