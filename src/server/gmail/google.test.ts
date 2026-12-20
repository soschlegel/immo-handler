import { describe, expect, it } from "vitest";
import { istGmailId, MAX_ANHANG_ID } from "./google";

describe("istGmailId", () => {
  it("Nachrichten-Ids: kurz, nur base64url-Zeichen", () => {
    expect(istGmailId("18c2f0a9b3d4e5f6")).toBe(true);
    expect(istGmailId("")).toBe(false);
    expect(istGmailId("a/b")).toBe(false);
    expect(istGmailId("a?b=c")).toBe(false);
    expect(istGmailId("a".repeat(201))).toBe(false);
  });

  it("Anhang-Ids von Gmail sind mehrere hundert Zeichen lang und werden angenommen", () => {
    const lang = "ANGjdJ8w_-".repeat(60); // 600 Zeichen, wie echte Anhang-Ids
    expect(istGmailId(lang)).toBe(false);
    expect(istGmailId(lang, MAX_ANHANG_ID)).toBe(true);
    expect(istGmailId("a".repeat(MAX_ANHANG_ID + 1), MAX_ANHANG_ID)).toBe(false);
    expect(istGmailId(`${lang}/../x`, MAX_ANHANG_ID)).toBe(false);
  });
});
