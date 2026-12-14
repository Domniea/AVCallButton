import {
  lookupMemberByEmail,
  type MemberLookupResponse,
} from "../api/members.api";
import {
  assignStaff,
  type AssignStaffData,
  type AssignStaffResponse,
} from "../api/roster.api";
import {
  assignStaffErrorMessage,
  assignStaffSuccessMessage,
  type AssignStaffApiStatus,
} from "./assignStaffOutcome";
import { buildAssignStaffPayload } from "./buildAssignStaffPayload";
import type { MemberEmailLookupState } from "./useMemberEmailLookup";
import { normalizeStaffEmail } from "./parseBulkStaffEmails";

export type BulkAssignStaffRowResult = {
  email: string;
  outcome: "success" | "skipped" | "failed";
  message: string;
  status?: AssignStaffApiStatus;
};

export type RunBulkAssignStaffArgs = {
  token: string;
  workspaceId: string;
  eventId: string;
  emails: string[];
  /**
   * Batch level for this event.
   * New/external: workspace role + event rank (mirrored).
   * Already in workspace: event rank only (capped by their WS role).
   */
  rank: number;
  /** Normalized emails already assigned or pending on this event. */
  alreadyOnRoster: Iterable<string>;
  onProgress?: (
    done: number,
    total: number,
    row: BulkAssignStaffRowResult,
  ) => void;
};

function lookupToState(
  email: string,
  result: MemberLookupResponse,
): MemberEmailLookupState {
  if (result.found) {
    return { status: "found", result };
  }
  return { status: "not_found", email };
}

function extractApiError(err: unknown): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    const anyErr = err as {
      response?: { data?: { message?: string; error?: string } };
      message?: string;
    };
    const data = anyErr.response?.data;
    if (typeof data?.message === "string" && data.message.trim()) {
      return data.message;
    }
    if (typeof data?.error === "string" && data.error.trim()) {
      return data.error;
    }
    if (typeof anyErr.message === "string" && anyErr.message.trim()) {
      return anyErr.message;
    }
  }
  return "Could not assign staff";
}

/**
 * Sequentially look up + assign each email. Skips people already on the roster.
 * Uses the same payload rules as single Assign staff.
 */
export async function runBulkAssignStaff(
  args: RunBulkAssignStaffArgs,
): Promise<BulkAssignStaffRowResult[]> {
  const roster = new Set(
    [...args.alreadyOnRoster].map((e) => normalizeStaffEmail(e)).filter(Boolean),
  );
  const results: BulkAssignStaffRowResult[] = [];
  const total = args.emails.length;

  for (let i = 0; i < args.emails.length; i++) {
    const email = normalizeStaffEmail(args.emails[i] ?? "");
    let row: BulkAssignStaffRowResult;

    if (!email) {
      row = {
        email: args.emails[i] ?? "",
        outcome: "failed",
        message: "Invalid email.",
      };
    } else if (roster.has(email)) {
      row = {
        email,
        outcome: "skipped",
        message: "Already on roster or pending.",
      };
    } else {
      try {
        const lookupResult = await lookupMemberByEmail(
          args.token,
          args.workspaceId,
          email,
        );
        const lookup = lookupToState(email, lookupResult);
        const formValues =
          lookup.status === "not_found"
            ? {
                email,
                eventRank: args.rank,
                workspaceRoleRank: args.rank,
              }
            : lookup.status === "found"
              ? {
                  email,
                  // Cap under their workspace ceiling so bulk doesn't fail per-row.
                  eventRank: Math.min(
                    args.rank,
                    lookup.result.workspaceRoleRank,
                  ),
                }
              : null;

        if (!formValues) {
          row = {
            email,
            outcome: "failed",
            message: "Could not resolve workspace membership.",
          };
        } else {
          const { payload, error } = buildAssignStaffPayload(
            formValues,
            lookup,
          );
          if (!payload) {
            row = {
              email,
              outcome: "failed",
              message: error ?? "Could not build assign payload.",
            };
          } else {
            const data: AssignStaffData = { ...payload };
            const response: AssignStaffResponse = await assignStaff(
              args.token,
              args.eventId,
              data,
            );
            const status = response.status as AssignStaffApiStatus;
            row = {
              email,
              outcome: "success",
              status,
              message: assignStaffSuccessMessage(status, email),
            };
            roster.add(email);
          }
        }
      } catch (err) {
        row = {
          email,
          outcome: "failed",
          message: assignStaffErrorMessage(extractApiError(err)),
        };
      }
    }

    results.push(row);
    args.onProgress?.(i + 1, total, row);
  }

  return results;
}

export function summarizeBulkAssignResults(
  results: BulkAssignStaffRowResult[],
): string {
  const success = results.filter((r) => r.outcome === "success").length;
  const skipped = results.filter((r) => r.outcome === "skipped").length;
  const failed = results.filter((r) => r.outcome === "failed").length;
  const parts = [`${success} assigned`];
  if (skipped) parts.push(`${skipped} skipped`);
  if (failed) parts.push(`${failed} failed`);
  return parts.join(" · ");
}
