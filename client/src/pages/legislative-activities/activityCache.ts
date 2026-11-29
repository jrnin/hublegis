import type { LegislativeActivity } from "@shared/schema";

type ActivityWithId = Pick<LegislativeActivity, "id">;

export function replaceActivityInList<T extends ActivityWithId>(
  currentActivities: T[] | undefined,
  updatedActivity: T,
): T[] | undefined {
  return currentActivities?.map((activity) =>
    activity.id === updatedActivity.id ? updatedActivity : activity,
  );
}

export function removeActivityFromList<T extends ActivityWithId>(
  currentActivities: T[] | undefined,
  activityId: number,
): T[] | undefined {
  return currentActivities?.filter((activity) => activity.id !== activityId);
}

export function getActivityMutationErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return fallback;
}