import { describe, expect, it } from "vitest";

import {
  BULK_STAFF_EMAIL_CAP,
  parseBulkStaffEmails,
} from "../../../packages/store/src/members/parseBulkStaffEmails";

describe("parseBulkStaffEmails", () => {
  it("parses newline and comma lists, drops duplicates, normalizes", () => {
    const parsed = parseBulkStaffEmails(
      "Ada@Example.com\nbob@example.com, ada@example.com; carol@example.com",
    );
    expect(parsed.emails).toEqual([
      "ada@example.com",
      "bob@example.com",
      "carol@example.com",
    ]);
    expect(parsed.duplicatesRemoved).toBe(1);
    expect(parsed.invalid).toEqual([]);
    expect(parsed.truncated).toBe(false);
  });

  it("skips an email header row and collects invalid tokens", () => {
    const parsed = parseBulkStaffEmails("email\nok@x.com\nnot-an-email\n");
    expect(parsed.emails).toEqual(["ok@x.com"]);
    expect(parsed.invalid).toEqual(["not-an-email"]);
  });

  it("truncates past the soft cap", () => {
    const lines = Array.from(
      { length: BULK_STAFF_EMAIL_CAP + 5 },
      (_, i) => `user${i}@example.com`,
    ).join("\n");
    const parsed = parseBulkStaffEmails(lines);
    expect(parsed.emails).toHaveLength(BULK_STAFF_EMAIL_CAP);
    expect(parsed.truncated).toBe(true);
  });
});
