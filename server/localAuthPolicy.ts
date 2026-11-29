export interface LocalAuthUser {
  id: string;
  isActive: boolean;
  role: string;
}

export async function loadActiveLocalUser(
  userId: unknown,
  findById: (id: string) => Promise<LocalAuthUser | undefined>,
): Promise<LocalAuthUser | null> {
  if (typeof userId !== "string" || !userId.trim()) {
    return null;
  }

  const user = await findById(userId);
  if (
    !user ||
    user.id !== userId ||
    user.isActive !== true ||
    typeof user.role !== "string" ||
    !user.role.trim()
  ) {
    return null;
  }

  return user;
}

export function canManageAdministeredResources(user: LocalAuthUser | null | undefined): boolean {
  return user?.isActive === true && user.role === "admin";
}

export function canSubmitCouncilorVote(user: LocalAuthUser | null | undefined): boolean {
  return user?.isActive === true && user.role === "councilor";
}
