import { describe, expect, it } from "vitest";

import {
  parseDisplayName,
  senderLabelFromEmail,
  shortSenderLabel,
} from "../src/functions/lib/displayName";

describe("shortSenderLabel", () => {
  it("formats first name + last initial", () => {
    expect(shortSenderLabel("Ada Lovelace")).toBe("Ada L.");
    expect(shortSenderLabel("  mary ann evans  ")).toBe("mary E.");
  });

  it("keeps a single name", () => {
    expect(shortSenderLabel("Prince")).toBe("Prince");
  });
});

describe("parseDisplayName", () => {
  it("trims and rejects empty", () => {
    expect(parseDisplayName("  Ada  Lovelace ")).toBe("Ada Lovelace");
    expect(parseDisplayName("   ")).toBeNull();
    expect(parseDisplayName(12)).toBeNull();
  });
});

describe("senderLabelFromEmail", () => {
  it("uses the local part token", () => {
    expect(senderLabelFromEmail("ada.lovelace@example.com")).toBe("Ada");
    expect(senderLabelFromEmail(null)).toBe("Someone");
  });
});
