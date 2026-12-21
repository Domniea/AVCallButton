import { canViewRoster, hasPermissionForRank, roleRank } from "@av/store";

export const LEAD_MIN_RANK = roleRank.lead;

export const EVENT_DELETE_MIN_RANK = roleRank.manager;

export type ViewMode = "admin" | "crew";

export const VIEW_MODE_STORAGE_KEY = "viewMode";

/** Lead+ admin dashboard (same floor as `event:create` / assign staff). */
export function canAccessAdminDash(userRoleRank: number): boolean {
  return hasPermissionForRank(userRoleRank, "event:create");
}

export function canDeleteEvent(userRoleRank: number): boolean {
  return hasPermissionForRank(userRoleRank, "event:delete");
}

/** Lead+ may edit event details while status is still DRAFT (Setup). */
export function canEditEventDetails(
  userRoleRank: number,
  eventStatus: string | null | undefined,
): boolean {
  if (!eventStatus) return false;
  if (eventStatus.toUpperCase() !== "DRAFT") return false;
  return hasPermissionForRank(userRoleRank, "event:update");
}

/** Lead+ may start (DRAFT→ACTIVE) or end (ACTIVE→ENDED) an event. */
export function canManageEventLifecycle(userRoleRank: number): boolean {
  return hasPermissionForRank(userRoleRank, "event:update");
}

export { canViewRoster };

export function resolveViewMode(
  userRoleRank: number,
  storedMode: ViewMode | null,
): ViewMode {
  if (!canAccessAdminDash(userRoleRank)) return "crew";
  return storedMode ?? "admin";
}
