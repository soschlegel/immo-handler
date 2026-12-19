import { describe, expect, it } from "vitest";
import { auditAdresse, auditBedingung, detailZeilen, leseAuditFilter, schluesselText } from "./audit-filter";

describe("leseAuditFilter", () => {
  it("ohne Parameter: Seite 1, keine Filter", () => {
    expect(leseAuditFilter({})).toEqual({ seite: 1 });
  });

  it("übernimmt gültige Werte", () => {
    expect(
      leseAuditFilter({
        seite: "3",
        von: "2026-12-01",
        bis: "18.12.2026",
        person: "cmabc123",
        kanal: "KEY",
        objektArt: "Wohnobjekt",
        aktion: "rolle-aendern",
      }),
    ).toEqual({
      seite: 3,
      von: "2026-12-01",
      bis: "2026-12-18",
      nutzerId: "cmabc123",
      kanal: "KEY",
      objektArt: "Wohnobjekt",
      aktion: "rolle-aendern",
    });
  });

  it("ignoriert Ungültiges und nimmt bei Listen den ersten Wert", () => {
    expect(
      leseAuditFilter({
        seite: "-2",
        von: "gestern",
        bis: "2026-02-30",
        person: "x'; DROP TABLE",
        kanal: "MAIL",
        objektArt: "",
        aktion: ["loeschen", "anlegen"],
      }),
    ).toEqual({ seite: 1, aktion: "loeschen" });
    expect(leseAuditFilter({ seite: "1.5" }).seite).toBe(1);
  });

  it("vertauschte Grenzen werden getauscht", () => {
    expect(leseAuditFilter({ von: "2026-12-18", bis: "2026-12-01" })).toMatchObject({ von: "2026-12-01", bis: "2026-12-18" });
  });
});

describe("auditBedingung", () => {
  it("leer ohne Filter", () => {
    expect(auditBedingung({ seite: 1 })).toEqual({});
  });

  it("Zeitraum in deutscher Zeit, bis einschließlich", () => {
    // Winter: UTC+1
    expect(auditBedingung({ seite: 1, von: "2026-12-01", bis: "2026-12-18" })).toEqual({
      zeitpunkt: { gte: new Date("2026-11-30T23:00:00.000Z"), lt: new Date("2026-12-18T23:00:00.000Z") },
    });
    // Sommer: UTC+2
    expect(auditBedingung({ seite: 1, von: "2026-07-01" })).toEqual({
      zeitpunkt: { gte: new Date("2026-06-30T22:00:00.000Z") },
    });
  });

  it("übrige Filter als Gleichheit", () => {
    expect(auditBedingung({ seite: 2, nutzerId: "n1", kanal: "WEB", objektArt: "ApiKey", aktion: "widerrufen" })).toEqual({
      nutzerId: "n1",
      kanal: "WEB",
      objektArt: "ApiKey",
      aktion: "widerrufen",
    });
  });
});

describe("auditAdresse", () => {
  it("baut Suchparameter, Seite 1 entfällt, und liest sich zurück", () => {
    const f = leseAuditFilter({ von: "2026-12-01", kanal: "KEY", seite: "2" });
    expect(auditAdresse(f, 1)).toBe("?von=2026-12-01&kanal=KEY");
    const adresse = auditAdresse(f, 3);
    expect(leseAuditFilter(Object.fromEntries(new URLSearchParams(adresse)))).toEqual({ ...f, seite: 3 });
    expect(auditAdresse({ seite: 1 })).toBe("");
  });
});

describe("detailZeilen", () => {
  it("macht Details lesbar", () => {
    expect(detailZeilen(null)).toEqual([]);
    expect(detailZeilen({ name: "Haus", felder: ["name", "ort"], anzahl: 2, leer: null })).toEqual([
      { schluessel: "Name", wert: "Haus" },
      { schluessel: "Geänderte Felder", wert: "name, ort" },
      { schluessel: "Anzahl", wert: "2" },
      { schluessel: "Leer", wert: "–" },
    ]);
  });

  it("verdeckt Geheimnisse, lässt Präfixe stehen", () => {
    const key = "immo_" + "A".repeat(43);
    const zeilen = detailZeilen({
      praefix: "immo_AbCdEfGh",
      key,
      hash: "deadbeef",
      access_token: "x",
      refreshToken: "y",
      notiz: `versehentlich ${key}`,
    });
    expect(zeilen).toEqual([
      { schluessel: "Präfix", wert: "immo_AbCdEfGh" },
      { schluessel: "Key", wert: "(verdeckt)" },
      { schluessel: "Hash", wert: "(verdeckt)" },
      { schluessel: "Access token", wert: "(verdeckt)" },
      { schluessel: "Refresh token", wert: "(verdeckt)" },
      { schluessel: "Notiz", wert: "versehentlich immo_AAAAAAAA…" },
    ]);
  });
});

describe("schluesselText und Kanal SYSTEM", () => {
  it("macht Schlüssel lesbar", () => {
    expect(schluesselText("rolleVorher")).toBe("Rolle vorher");
    expect(schluesselText("mietverhaeltnisId")).toBe("Mietverhältnis");
    expect(schluesselText("importzeitraum")).toBe("Importzeitraum");
    expect(schluesselText("neuerWertHier")).toBe("Neuer wert hier");
    expect(schluesselText("access_token")).toBe("Access token");
  });

  it("Filter Kanal SYSTEM wird übernommen, Unbekanntes nicht", () => {
    expect(leseAuditFilter({ kanal: "SYSTEM" })).toEqual({ seite: 1, kanal: "SYSTEM" });
    expect(auditBedingung({ seite: 1, kanal: "SYSTEM" })).toEqual({ kanal: "SYSTEM" });
    expect(leseAuditFilter({ kanal: "system" })).toEqual({ seite: 1 });
  });
});
