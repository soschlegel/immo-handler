import { describe, expect, it } from "vitest";
import { abgeschlossenAmNach, istAbgeschlossen, schadenKosten, terminText, zeitfensterFehler } from "./regeln";
import { SCHADEN_STATUS } from "./arten";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);

describe("Regeln der Schäden", () => {
  it("offen ist alles außer erledigt und abgelehnt", () => {
    expect(SCHADEN_STATUS.filter((s) => !istAbgeschlossen(s))).toEqual(["GEMELDET", "IN_PRUEFUNG", "BEAUFTRAGT", "TERMIN"]);
  });

  it("Abschlusstag: beim Abschließen gesetzt, beim Wiederöffnen leer, zwischen den Abschlüssen unverändert", () => {
    const heute = tag("2027-02-10");
    expect(abgeschlossenAmNach({ status: "TERMIN", abgeschlossenAm: null }, "ERLEDIGT", heute)).toEqual(heute);
    expect(abgeschlossenAmNach({ status: "ERLEDIGT", abgeschlossenAm: tag("2027-01-05") }, "ABGELEHNT", heute)).toEqual(tag("2027-01-05"));
    expect(abgeschlossenAmNach({ status: "ERLEDIGT", abgeschlossenAm: tag("2027-01-05") }, "IN_PRUEFUNG", heute)).toBeNull();
  });

  it("Zeitfenster nur mit Tag, mit Beginn und in der richtigen Reihenfolge", () => {
    const t = { terminAm: tag("2027-01-14"), terminVon: "08:00", terminBis: "10:00" };
    expect(zeitfensterFehler(t)).toEqual({});
    expect(zeitfensterFehler({ ...t, terminAm: null })).toHaveProperty("terminAm");
    expect(zeitfensterFehler({ ...t, terminVon: null })).toHaveProperty("terminVon");
    expect(zeitfensterFehler({ ...t, terminBis: "08:00" })).toHaveProperty("terminBis");
    expect(terminText(t)).toBe("14.01.2027, zwischen 08:00 und 10:00 Uhr");
    expect(terminText({ ...t, terminBis: null })).toBe("14.01.2027, ab 08:00 Uhr");
    expect(terminText({ terminAm: t.terminAm, terminVon: null, terminBis: null })).toBe("14.01.2027");
    expect(terminText({ terminAm: null, terminVon: null, terminBis: null })).toBe("");
  });

  it("Kosten: Als Erstattung der Versicherung zählt nur, was so gekennzeichnet ist", () => {
    const einnahme = (betragCent: number, schadenRolle: "VERSICHERUNG" | "MIETER" | "SONSTIGES" | null) => ({ art: "EINNAHME" as const, betragCent, schadenRolle });
    const ausgabe = (betragCent: number) => ({ art: "AUSGABE" as const, betragCent, schadenRolle: null });
    expect(schadenKosten([ausgabe(48000), ausgabe(2000), einnahme(20000, "VERSICHERUNG"), einnahme(5000, "MIETER"), einnahme(3000, null), einnahme(2000, "SONSTIGES")])).toEqual({
      ausgabenCent: 50000,
      einnahmenCent: 30000,
      restCent: 20000,
      erstattungVersicherungCent: 20000,
      einnahmenOhneAngabeCent: 3000,
    });
  });
});
