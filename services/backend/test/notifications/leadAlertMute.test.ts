import { describe, expect, it } from "vitest";

import { filterLeadMutedRecipients } from "../../src/functions/lib/alerts/leadAlertMute";
import type { AlertRecipient } from "../../src/functions/lib/resolvers/alerts/resolveAlertRecipients";

describe("filterLeadMutedRecipients", () => {
  const recipients: AlertRecipient[] = [
    { membershipId: "m1", userId: "u-room", source: "room" },
    { membershipId: "m2", userId: "u-zone", source: "zone" },
    { membershipId: "m3", userId: "u-lead", source: "lead" },
    { membershipId: "m4", userId: "u-both", source: "room" },
  ];

  it("removes lead-only muted users", () => {
    const muted = new Set(["u-lead"]);
    expect(filterLeadMutedRecipients(recipients, muted).map((r) => r.userId)).toEqual([
      "u-room",
      "u-zone",
      "u-both",
    ]);
  });

  it("keeps muted users who are on room/zone coverage", () => {
    const muted = new Set(["u-both", "u-lead"]);
    const filtered = filterLeadMutedRecipients(recipients, muted);
    expect(filtered.map((r) => r.userId)).toEqual([
      "u-room",
      "u-zone",
      "u-both",
    ]);
  });

  it("no-ops when mute set is empty", () => {
    expect(filterLeadMutedRecipients(recipients, new Set())).toEqual(recipients);
  });
});
