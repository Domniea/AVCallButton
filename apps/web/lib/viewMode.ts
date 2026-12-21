import { hasPermissionForRank } from "@av/store";

export const LEAD_MIN_RANK = 6;

export type ViewMode = "admin" | "crew";

export const VIEW_MODE_STORAGE_KEY = "viewMode";

export function canAccessAdminDash(roleRank: number): boolean {
  return roleRank >= LEAD_MIN_RANK;
}

/** Lead+ may start (DRAFT→ACTIVE) or end (ACTIVE→ENDED) an event. */
export function canManageEventLifecycle(roleRank: number): boolean {
  return hasPermissionForRank(roleRank, "event:update");
}

/** Lead+ may edit event details while status is still DRAFT (Setup). */
export function canEditEventDetails(
  roleRank: number,
  eventStatus: string | null | undefined,
): boolean {
  if (!eventStatus) return false;
  if (eventStatus.toUpperCase() !== "DRAFT") return false;
  return hasPermissionForRank(roleRank, "event:update");
}

export function canDeleteEvent(roleRank: number): boolean {
  return hasPermissionForRank(roleRank, "event:delete");
}

export function resolveViewMode(
  roleRank: number,
  storedMode: ViewMode | null,
): ViewMode {
  if (!canAccessAdminDash(roleRank)) return "crew";
  return storedMode ?? "admin";
}
