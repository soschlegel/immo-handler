import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GMAIL_SENDE_SCOPE } from "./oauth";
import { holeSendeToken, sendeGmail, UPLOAD_AB_BYTES } from "./senden";
import { setzeTaktZurueck } from "./takt";
import { starteScheinGoogle } from "./test-google";

const client = { clientId: "c", clientSecret: "geheimes-secret" };
const LESEN = "https://www.googleapis.com/auth/gmail.readonly";
const MIME = Buffer.from("Subject: Test\r\n\r\nHallo =C3=A4\r\n");
let g: Awaited<ReturnType<typeof starteScheinGoogle>>;
let ziele: { zustimmung: string; token: string; widerruf: string; gmail: string };

beforeAll(async () => {
  g = await starteScheinGoogle();
  ziele = { zustimmung: `${g.basis}/auth`, token: `${g.basis}/token`, widerruf: `${g.basis}/revoke`, gmail: g.basis };
  g.zustand.refreshTokens.add("1//lesen").add("1//senden");
  g.zustand.scopes.set("1//lesen", [LESEN]);
  g.zustand.scopes.set("1//senden", [LESEN, GMAIL_SENDE_SCOPE]);
});
afterAll(() => g.schliessen());
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  setzeTaktZurueck({ warte: async () => {} });
  Object.assign(g.zustand, { gesendet: [], sendeModus: "ok", begrenzt: 0, tokenModus: "ok" });
});

const token = async () => {
  const t = await holeSendeToken("1//senden", client, ziele);
  if (!t.ok) throw new Error(t.meldung);
  return t.accessToken;
};

describe("Senden über Gmail", () => {
  it("schickt die Nachricht unverändert als raw, mit threadId", async () => {
    expect(await sendeGmail(await token(), MIME, "t-1", ziele)).toEqual({ art: "gesendet", gmailId: "gesendet-1", abgelehnt: [] });
    expect(g.zustand.gesendet).toEqual([{ raw: MIME.toString("latin1"), threadId: "t-1", weg: "json" }]);
  });
  it("große Nachrichten gehen über den Upload-Weg", async () => {
    const gross = Buffer.concat([MIME, Buffer.alloc(UPLOAD_AB_BYTES, "x\r\n")]);
    expect(await sendeGmail(await token(), gross, "t-2", ziele)).toMatchObject({ art: "gesendet" });
    expect(g.zustand.gesendet[0].weg).toBe("upload");
    expect(g.zustand.gesendet[0].threadId).toBe("t-2");
    expect(Buffer.from(g.zustand.gesendet[0].raw, "latin1").equals(gross)).toBe(true);
  });
  it("ohne Scope gmail.send: kein Token, kein Versuch", async () => {
    expect(await holeSendeToken("1//lesen", client, ziele)).toEqual({ ok: false, meldung: expect.stringContaining("Senden erlauben") });
    expect(await holeSendeToken("1//weg", client, ziele)).toEqual({ ok: false, meldung: expect.stringContaining("widerrufen") });
  });
  it("unbekannter Gesprächsfaden: einmal ohne ihn", async () => {
    expect(await sendeGmail(await token(), MIME, "weg", ziele)).toMatchObject({ art: "gesendet" });
    expect(g.zustand.gesendet).toMatchObject([{ threadId: null }]);
  });
  it("unklar nach 500 oder Abbruch, genau ein Versuch; abgelehnt = nicht gesendet; 200 ohne lesbare Antwort = gesendet", async () => {
    const t = await token();
    g.zustand.sendeModus = "abbruch";
    expect(await sendeGmail(t, MIME, null, ziele)).toEqual({ art: "unklar" });
    expect(g.zustand.gesendet).toHaveLength(1);
    g.zustand.sendeModus = "fehler500";
    expect(await sendeGmail(t, MIME, null, ziele)).toEqual({ art: "unklar" });
    g.zustand.sendeModus = "abgelehnt";
    expect(await sendeGmail(t, MIME, null, ziele)).toEqual({ art: "fehlgeschlagen", meldung: "Google hat die Nachricht abgelehnt (Code 400)." });
    g.zustand.sendeModus = "kein-json";
    expect(await sendeGmail(t, MIME, null, ziele)).toEqual({ art: "gesendet", gmailId: null, abgelehnt: [] });
  });
});
