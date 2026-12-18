import { describe, expect, it } from "vitest";
import { GOOGLE_ZIELE, googleZiele, UMLENKUNG_API, UMLENKUNG_OAUTH } from "./ziele";

const url = (name: string) => `postgresql://immo:immo@localhost:5433/${name}`;
const umlenkung = { [UMLENKUNG_OAUTH]: "http://127.0.0.1:9999/", [UMLENKUNG_API]: "http://127.0.0.1:9998" };

describe("googleZiele", () => {
  it("ohne Umlenkung: die festen Ziele bei Google", () => {
    expect(googleZiele("development", url("immo_dev"), {})).toEqual(GOOGLE_ZIELE);
    expect(GOOGLE_ZIELE.zustimmung.startsWith("https://accounts.google.com/")).toBe(true);
    expect(GOOGLE_ZIELE.token.startsWith("https://oauth2.googleapis.com/")).toBe(true);
    expect(GOOGLE_ZIELE.gmail).toBe("https://gmail.googleapis.com");
  });

  it.each(["immo_dev", "immo_test", "immo_e2e"])("lenkt außerhalb von production mit %s um", (name) => {
    expect(googleZiele("development", url(name), umlenkung)).toEqual({
      zustimmung: "http://127.0.0.1:9999/auth",
      token: "http://127.0.0.1:9999/token",
      widerruf: "http://127.0.0.1:9999/revoke",
      gmail: "http://127.0.0.1:9998",
    });
  });

  it("wirkt nie in production", () => {
    expect(googleZiele("production", url("immo_dev"), umlenkung)).toEqual(GOOGLE_ZIELE);
  });

  it.each(["immo", "immo_prod", "immo_dev_kopie", "immo-dev"])("wirkt nicht mit Datenbank %s", (name) => {
    expect(googleZiele("development", url(name), umlenkung)).toEqual(GOOGLE_ZIELE);
  });

  it("wirkt nicht ohne DATABASE_URL", () => {
    expect(googleZiele("test", undefined, umlenkung)).toEqual(GOOGLE_ZIELE);
  });

  it("ignoriert ungültige Adressen (anderes Protokoll, Zugangsdaten, Abfrageteil)", () => {
    for (const w of ["ftp://x", "http://u:p@x", "http://x/?a=1", "kein url"]) {
      expect(googleZiele("test", url("immo_test"), { [UMLENKUNG_OAUTH]: w, [UMLENKUNG_API]: w })).toEqual(GOOGLE_ZIELE);
    }
  });
});
