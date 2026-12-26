import { describe, expect, it } from "vitest";
import { werteNachrichtAus } from "@/server/gmail/nachricht";
import { baueMime, neueMessageId, type MailNachricht } from "./mime";
import { leseMime } from "./test-mime";

const basis = (teil: Partial<MailNachricht> = {}): MailNachricht => ({
  absender: { name: 'Müller, Anna "Haus"', adresse: "absender@example.com" },
  antwortAn: null,
  an: ["erika@example.com"],
  betreff: "Nebenkostenabrechnung – Wohnung Süd",
  text: "Guten Tag,\n\nGrüße aus Köln: ä ö ü ß €\n.\nFrom hier",
  anhaenge: [],
  messageId: "<1@example.com>",
  inReplyTo: null,
  referenzen: null,
  datum: new Date("2026-12-26T10:00:00Z"),
  ...teil,
});

describe("MIME-Nachricht", () => {
  it("Umlaute in Name, Betreff, Text und Dateiname; Anhang bytegleich; nur Text, kein HTML", async () => {
    const inhalt = Buffer.from([0, 255, 10, 13, 46, 13, 10, 200]);
    const roh = await baueMime(basis({ antwortAn: "buero@example.com", an: ["erika@example.com", "max@example.com"], anhaenge: [{ name: "Übergabe – Größe.pdf", mimeTyp: "application/pdf", inhalt }] }));
    const m = leseMime(roh);
    expect(m.kopf("from")).toBe('Müller, Anna "Haus" <absender@example.com>');
    expect(m.kopf("to")).toBe("erika@example.com, max@example.com");
    expect(m.kopf("reply-to")).toBe("buero@example.com");
    expect(m.kopf("subject")).toBe("Nebenkostenabrechnung – Wohnung Süd");
    expect(m.kopf("message-id")).toBe("<1@example.com>");
    expect(m.text).toBe("Guten Tag,\n\nGrüße aus Köln: ä ö ü ß €\n.\nFrom hier");
    expect(m.anhaenge).toEqual([{ name: "Übergabe – Größe.pdf", mimeTyp: "application/pdf", inhalt }]);
    expect(roh.toString("latin1")).not.toMatch(/text\/html/i);
    // reines ASCII und Zeilen unter 998 Zeichen, damit jeder Server sie annimmt
    expect(roh.every((b) => b < 128)).toBe(true);
    expect(roh.toString("latin1").split("\r\n").every((z) => z.length <= 998)).toBe(true);
  });

  it("Antwort: In-Reply-To und References; keine solche Kopfzeile ohne Bezug; nie Bcc", async () => {
    const a = leseMime(await baueMime(basis({ inReplyTo: "<b@x.example>", referenzen: "<a@x.example> <b@x.example>" })));
    expect([a.kopf("in-reply-to"), a.kopf("references")]).toEqual(["<b@x.example>", "<a@x.example> <b@x.example>"]);
    const b = leseMime(await baueMime(basis()));
    expect([b.kopf("in-reply-to"), b.kopf("references"), b.kopf("bcc")]).toEqual([null, null, null]);
  });

  it("lehnt eingeschleuste Zeilen in jeder Kopfzeile ab", async () => {
    const boese = "x\r\nBcc: opfer@example.com";
    for (const teil of [
      { betreff: boese },
      { absender: { name: boese, adresse: "a@example.com" } },
      { absender: { name: null, adresse: `a@example.com\r\nBcc: b@example.com` } },
      { an: ["a@example.com\nBcc: b@example.com"] },
      { an: ["a@example.com, b@example.com"] },
      { an: [] },
      { antwortAn: "a@example.com\r\nX: 1" },
      { messageId: "<a@b>\r\nX: 1" },
      { inReplyTo: "<a@b>\r\nBcc: c@example.com" },
      { referenzen: "<a@b> frei" },
      { anhaenge: [{ name: "a\r\nX: 1.pdf", mimeTyp: "application/pdf", inhalt: Buffer.from("x") }] },
    ] satisfies Partial<MailNachricht>[]) {
      await expect(baueMime(basis(teil)), JSON.stringify(teil)).rejects.toThrow();
    }
  });

  it("Message-ID trägt die Domain des Absenders und ist jedes Mal neu", () => {
    expect(neueMessageId("a@example.com")).toMatch(/^<[0-9a-f-]{36}@example\.com>$/);
    expect(neueMessageId("a@example.com")).not.toBe(neueMessageId("a@example.com"));
  });

  it("die App liest References beim Abruf mit, ohne fremde Zusätze", () => {
    const kopf = (value: string) => werteNachrichtAus({ id: "1", payload: { headers: [{ name: "References", value }] } }).referenzen;
    expect(kopf("<a@x>\r\n <b@x> Bcc: opfer@example.com")).toBe("<a@x> <b@x>");
    expect(kopf("nichts")).toBeNull();
  });
});
