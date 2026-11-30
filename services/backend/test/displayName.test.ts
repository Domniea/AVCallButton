import { describe, expect, it } from "vitest";

import {
  parseDisplayName,
  senderLabelFromEmail,
  shortSenderLabel,
} from "../src/functions/lib/displayName";

describe("shortSenderLabel", () => {
  it("formats first name + last initial", () => {
    expect(shortSenderLabel("Sevro Barca")).toBe("Sevro B.");
    expect(shortSenderLabel("  mary ann evans  ")).toBe("mary E.");
  });

  it("keeps a single name", () => {
    expect(shortSenderLabel("Prince")).toBe("Prince");
  });
});

describe("parseDisplayName", () => {
  it("trims and rejects empty", () => {
    expect(parseDisplayName("  Sevro  Barca ")).toBe("Sevro Barca");
    expect(parseDisplayName("   ")).toBeNull();
    expect(parseDisplayName(12)).toBeNull();
  });
});

describe("senderLabelFromEmail", () => {
  it("uses the local part token", () => {
    expect(senderLabelFromEmail("sevro.barca@example.com")).toBe("Sevro");
    expect(senderLabelFromEmail(null)).toBe("Someone");
  });
});
