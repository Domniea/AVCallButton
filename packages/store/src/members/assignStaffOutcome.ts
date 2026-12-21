/** API `status` values from POST /events/{eventId}/roster/assignments */
export type AssignStaffApiStatus =
  | "queued_workspace_and_event_invite"
  | "reactivated_and_assigned"
  | "assigned";

export type AssignStaffOutcome = {
  status: AssignStaffApiStatus;
  /** Short success line for Staff / toast UI. */
  message: string;
};

export function assignStaffSuccessMessage(
  status: AssignStaffApiStatus,
  email?: string | null,
): string {
  const who = email?.trim() || "them";
  switch (status) {
    case "queued_workspace_and_event_invite":
      return `Invite sent to ${who}.`;
    case "reactivated_and_assigned":
      return `Assigned now — ${who} was reactivated on this workspace.`;
    case "assigned":
      return `Assigned now — ${who} is on the roster.`;
  }
}

/** Map known assign API / domain errors to clearer copy. */
export function assignStaffErrorMessage(raw: string | null | undefined): string {
  const message = raw?.trim() || "";
  switch (message) {
    case "Event already assigned":
      return "Already on roster.";
    case "User already invited":
      return "Already invited — check pending invites.";
    case "Pending event invite already exists for this event and invite":
      return "Already invited — check pending invites.";
    case "workspaceRoleRank is required when the email is not in this workspace":
      return "Pick an invite level for new workspace members.";
    case "workspaceRoleRank must not be sent for existing workspace members":
      return "This person is already in the workspace — choose event rank only.";
    case "workspaceRoleRank must not be sent when a pending workspace invite already exists for this email":
      return "A workspace invite is already pending — choose event rank only.";
    case "Event rank cannot be greater than the workspace role rank":
      return "Event rank cannot exceed their workspace role.";
    default:
      return message || "Could not assign staff. Try again.";
  }
}
