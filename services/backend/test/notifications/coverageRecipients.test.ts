import { describe, expect, it } from "vitest";

import { mergeCoverageRecipients } from "../../src/functions/lib/alerts/coverageRecipients";
import { MembershipStatus } from "../../src/functions/lib/prismaClient";

function row(membershipId: string, userId: string) {
  return {
    membershipId,
    membership: { userId, status: MembershipStatus.ACTIVE },
  };
}

describe("mergeCoverageRecipients", () => {
  it("unions room and zone with room winning on membership dedupe", () => {
    const merged = mergeCoverageRecipients({
      room: [row("m1", "u1")],
      zone: [row("m1", "u1"), row("m2", "u2")],
    });
    expect(merged).toEqual([
      { membershipId: "m1", userId: "u1", source: "room" },
      { membershipId: "m2", userId: "u2", source: "zone" },
    ]);
  });

  it("skips inactive memberships", () => {
    const merged = mergeCoverageRecipients({
      room: [
        {
          membershipId: "m1",
          membership: {
            userId: "u1",
            status: MembershipStatus.INACTIVE,
          },
        },
      ],
      zone: [row("m2", "u2")],
    });
    expect(merged).toEqual([
      { membershipId: "m2", userId: "u2", source: "zone" },
    ]);
  });
});
