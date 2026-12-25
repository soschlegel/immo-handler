import { describe, expect, it } from "vitest";
import { baueMitteilung, istEreignis, neutralerText } from "./anlaesse";
import { leseEinstellungen } from "./einstellungen";
import { berlinZeit, gruppeVon, imFenster, inRuhezeit, isoWoche, nebenkostenStufe, tageBis, wochenEnde, wochenuebersichtFaellig, wiederholungFaellig } from "./regeln";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);

describe("Erinnerungen: Zeit in Deutschland", () => {
  it("Tag, Stunde und Wochentag nach Berliner Zeit (Winter- und Sommerzeit)", () => {
    // 22.12.2026 23:30 UTC = 23.12. 00:30 in Berlin (Mittwoch)
    expect(berlinZeit(new Date("2026-12-22T23:30:00Z"))).toEqual({ tag: tag("2026-12-23"), stunde: 0, minute: 30, wochentag: 3 });
    // 29.06.2026 05:00 UTC = 07:00 Sommerzeit, Montag
    expect(berlinZeit(new Date("2026-06-29T05:00:00Z"))).toMatchObject({ stunde: 7, wochentag: 1 });
  });

  it("Wochenübersicht montags ab 7 Uhr deutscher Zeit, Schlüssel je ISO-Woche", () => {
    expect(wochenuebersichtFaellig(new Date("2026-12-21T05:59:00Z"))).toBeNull(); // Mo 06:59
    expect(wochenuebersichtFaellig(new Date("2026-12-21T06:00:00Z"))).toBe("2026-W52"); // Mo 07:00
    expect(wochenuebersichtFaellig(new Date("2026-12-21T22:00:00Z"))).toBe("2026-W52"); // Mo 23:00
    expect(wochenuebersichtFaellig(new Date("2026-12-22T08:00:00Z"))).toBeNull(); // Dienstag
    expect(wochenuebersichtFaellig(new Date("2026-12-20T23:30:00Z"))).toBeNull(); // Mo 00:30 Berlin
  });

  it("ISO-Woche über den Jahreswechsel", () => {
    expect(isoWoche(tag("2026-12-31"))).toBe("2026-W53");
    expect(isoWoche(tag("2027-01-03"))).toBe("2026-W53");
    expect(isoWoche(tag("2027-01-04"))).toBe("2027-W01");
    expect(isoWoche(tag("2025-12-29"))).toBe("2026-W01");
  });
});

describe("Erinnerungen: Fenster und Gruppen", () => {
  const heute = tag("2026-12-22"); // Dienstag

  it("Tage bis und Fenster (Vertrag mit 30 Tagen Vorlauf)", () => {
    expect(tageBis(tag("2027-01-15"), heute)).toBe(24);
    expect(imFenster(tag("2027-01-15"), heute, 30)).toBe(true);
    expect(imFenster(tag("2027-01-21"), heute, 30)).toBe(true); // genau 30 Tage
    expect(imFenster(tag("2027-01-22"), heute, 30)).toBe(false);
    expect(imFenster(tag("2026-12-21"), heute, 30)).toBe(false); // vorbei
    expect(imFenster(tag("2026-12-21"), heute, 90, 30)).toBe(true); // Energieausweis: bis 30 Tage danach
  });

  it("Gruppen: überfällig, diese Woche (bis Sonntag), später", () => {
    expect(wochenEnde(heute)).toEqual(tag("2026-12-27"));
    expect(wochenEnde(tag("2026-12-27"))).toEqual(tag("2026-12-27"));
    expect(gruppeVon(tag("2026-12-21"), heute)).toBe("ueberfaellig");
    expect(gruppeVon(heute, heute)).toBe("woche");
    expect(gruppeVon(tag("2026-12-27"), heute)).toBe("woche");
    expect(gruppeVon(tag("2026-12-28"), heute)).toBe("spaeter");
  });

  it("Frist der Nebenkostenabrechnung: Stufen 90, 30, 7", () => {
    expect(nebenkostenStufe(91)).toBeNull();
    expect(nebenkostenStufe(90)).toBe(90);
    expect(nebenkostenStufe(31)).toBe(90);
    expect(nebenkostenStufe(30)).toBe(30);
    expect(nebenkostenStufe(8)).toBe(30);
    expect(nebenkostenStufe(7)).toBe(7);
    expect(nebenkostenStufe(0)).toBe(7);
    expect(nebenkostenStufe(-1)).toBeNull();
  });

  it("Ruhezeit über Mitternacht und am Tag", () => {
    expect(inRuhezeit(21, 21, 7)).toBe(true);
    expect(inRuhezeit(23, 21, 7)).toBe(true);
    expect(inRuhezeit(6, 21, 7)).toBe(true);
    expect(inRuhezeit(7, 21, 7)).toBe(false);
    expect(inRuhezeit(20, 21, 7)).toBe(false);
    expect(inRuhezeit(13, 12, 14)).toBe(true);
    expect(inRuhezeit(14, 12, 14)).toBe(false);
    expect(inRuhezeit(3, 0, 0)).toBe(false);
  });
});

describe("Erinnerungen: Einstellungen und Mitteilungstexte", () => {
  it("Vorgaben für leere, alte und kaputte Stände", () => {
    const v = leseEinstellungen(null);
    expect(v).toMatchObject({ vertragVorlaufTage: 30, mitteilungen: true, einzelheiten: false, ruheVon: 21, ruheBis: 7 });
    expect(Object.values(v.anlaesse).every(Boolean)).toBe(true);
    const alt = leseEinstellungen({ anlaesse: { aufgaben: false, unbekannt: 1 }, vertragVorlaufTage: 500, ruheVon: "x" });
    expect(alt.anlaesse.aufgaben).toBe(false);
    expect(alt.anlaesse.vertraege).toBe(true);
    expect(alt.vertragVorlaufTage).toBe(30);
    expect(alt.ruheVon).toBe(21);
    expect(leseEinstellungen([1, 2]).mitteilungen).toBe(true);
  });

  it("tägliche Wiederholung: jeden Morgen ab 7 Uhr, höchstens einmal am Tag, nie in der Ruhezeit", () => {
    const utc = (s: string) => new Date(`2026-12-${s}:00Z`);
    const nacht = { von: 21, bis: 7 };
    const gemeldet = utc("22T21:00"); // 22:00 in Berlin
    expect(wiederholungFaellig(gemeldet, utc("23T05:45"), nacht)).toBe(false);
    expect(wiederholungFaellig(gemeldet, utc("23T06:00"), nacht)).toBe(true);
    // ohne Ruhezeit nicht um Mitternacht, mit langer erst danach
    expect(wiederholungFaellig(utc("22T10:00"), utc("22T23:30"), { von: 0, bis: 0 })).toBe(false);
    expect(wiederholungFaellig(gemeldet, utc("23T07:30"), { von: 21, bis: 9 })).toBe(false);
    // am selben Tag nie, und nicht kurz nach einer späten Meldung
    expect(wiederholungFaellig(utc("23T06:00"), utc("23T19:00"), nacht)).toBe(false);
    expect(wiederholungFaellig(utc("23T22:55"), utc("24T06:00"), nacht)).toBe(false);
    expect(wiederholungFaellig(utc("23T22:55"), utc("24T07:00"), nacht)).toBe(true);
  });

  it("neutrale Texte ohne Namen und Beträge, Mehrzahl", () => {
    expect(neutralerText("rueckstand")).toBe("Ein Mietverhältnis ist im Rückstand");
    expect(neutralerText("aufgabe", 2)).toBe("2 Aufgaben sind fällig");
    expect(neutralerText("woche", 1, { anzahl: 3 })).toBe("Wochenübersicht: 3 Hinweise");
    expect(istEreignis("woche")).toBe(true);
    expect(istEreignis("aufgabe")).toBe(false);
  });

  it("Mitteilung: ein Hinweis neutral bzw. mit Einzelheiten, mehrere gebündelt", () => {
    const a = { anlass: "rueckstand", titel: "Mietrückstand: Erika Muster", text: "1.234,00 € offen", ziel: "/mietverhaeltnisse/x" };
    expect(baueMitteilung([], false)).toBeNull();
    expect(baueMitteilung([a], false)).toEqual({ titel: "Immobilienverwaltung", text: "Ein Mietverhältnis ist im Rückstand", ziel: "/mietverhaeltnisse/x" });
    expect(baueMitteilung([a], true)).toEqual({ titel: "Mietrückstand: Erika Muster", text: "1.234,00 € offen", ziel: "/mietverhaeltnisse/x" });
    const drei = baueMitteilung([a, { ...a }, { anlass: "aufgabe", ziel: "/aufgaben" }], false)!;
    expect(drei.titel).toBe("Immobilienverwaltung: 3 neue Hinweise");
    expect(drei.text).toBe("2 Mietverhältnisse sind im Rückstand\nEine Aufgabe ist fällig");
    expect(drei.ziel).toBe("/was-steht-an");
    expect(JSON.stringify(drei)).not.toContain("Erika");
  });
});
