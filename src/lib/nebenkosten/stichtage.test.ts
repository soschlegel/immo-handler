// Stichtagsprüfungen und Prüfpunkt „fernablesbar“ (Paket „stichtage“): Tabelle, Lage im Zeitraum, Vorschlag nach Tagen, Hinweise.

import { describe, expect, it } from "vitest";
import { fernablesungHinweis, fernablesungLage, fernablesungOffen, fernablesungZusatz } from "./fernablesung";
import { begrenze, begrenzung, grenzVermerk, heuteNichtUmlagefaehig, hinweisVersendet, regelnFuer, seitVermerk, STICHTAGE, stichtagsFunde, stichtagsLage, stichtagsregel, type StichtagsPosten } from "./stichtage";

const tag = (s: string) => new Date(`${s}T00:00:00.000Z`);
const z = (von: string, bis: string) => ({ von: tag(von), bis: tag(bis) });
const kabel = stichtagsregel("kabel-2024")!;
const posten = (p: Partial<StichtagsPosten> = {}): StichtagsPosten => ({ id: "p1", bezeichnung: "Kabelanschluss", kostenart: 15, umlagefaehig: true, stichtagBestaetigt: [], ...p });

describe("Tabelle der Stichtage", () => {
  it("jeder Eintrag ist eindeutig, nennt Fundstelle, amtliche Quelle und Lesedatum", () => {
    expect(new Set(STICHTAGE.map((r) => r.id)).size).toBe(STICHTAGE.length);
    for (const r of STICHTAGE) {
      expect(r.fundstelle).toMatch(/^§ /);
      expect(r.quelle).toMatch(/^https:\/\/www\.gesetze-im-internet\.de\//);
      expect(r.gelesenAm).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.kostenarten.length).toBeGreaterThan(0);
    }
    expect(kabel.letzterTag).toEqual(tag("2024-06-30"));
  });

  it("heute nicht mehr umlagefähig (Paket „co2angaben“): auch aus alten Zeiträumen; bestätigt zählt nur, wenn alles nach dem Stichtag liegt", () => {
    const heute = tag("2026-12-26");
    expect(heuteNichtUmlagefaehig(posten(), undefined, heute)?.id).toBe("kabel-2024");
    expect(heuteNichtUmlagefaehig(posten(), undefined, tag("2024-06-30"))).toBeNull();
    expect(heuteNichtUmlagefaehig(posten({ kostenart: 8 }), undefined, heute)).toBeNull();
    const fund = (lage: "darin" | "danach", stand: "offen" | "bestaetigt" | "quelle" | "aufgeteilt") => ({ regel: "kabel-2024", lage, stand });
    expect(heuteNichtUmlagefaehig(posten(), fund("danach", "bestaetigt"), heute)).toBeNull();
    expect(heuteNichtUmlagefaehig(posten(), fund("danach", "quelle"), heute)).toBeNull();
    expect(heuteNichtUmlagefaehig(posten(), fund("danach", "offen"), heute)).not.toBeNull();
    expect(heuteNichtUmlagefaehig(posten(), fund("darin", "bestaetigt"), heute)).not.toBeNull();
    expect(seitVermerk(kabel)).toBe("seit 01.07.2024 nicht mehr umlagefähig");
  });

  it("gilt nach Kostenart, ohne Kostenart nach der Bezeichnung", () => {
    expect(regelnFuer(posten()).map((r) => r.id)).toEqual(["kabel-2024"]);
    expect(regelnFuer(posten({ kostenart: null })).map((r) => r.id)).toEqual(["kabel-2024"]);
    expect(regelnFuer(posten({ kostenart: 17 }))).toEqual([]);
    expect(regelnFuer(posten({ kostenart: null, bezeichnung: "Hausmeister" }))).toEqual([]);
  });
});

describe("Lage des Zeitraums", () => {
  it("vor, über und nach dem Stichtag, tagesgenau", () => {
    expect(stichtagsLage(z("2023-01-01", "2023-12-31"), kabel.letzterTag)).toBe("davor");
    expect(stichtagsLage(z("2023-07-01", "2024-06-30"), kabel.letzterTag)).toBe("davor");
    expect(stichtagsLage(z("2023-07-02", "2024-07-01"), kabel.letzterTag)).toBe("darin");
    expect(stichtagsLage(z("2024-06-30", "2025-06-29"), kabel.letzterTag)).toBe("darin");
    expect(stichtagsLage(z("2024-07-01", "2025-06-30"), kabel.letzterTag)).toBe("danach");
  });

  it("Funde: offen, bestätigt, an der Quelle bestätigt, aufgeteilt; nicht umlagefähig ohne Fund", () => {
    const j = z("2024-01-01", "2024-12-31");
    const stand = (p: Partial<StichtagsPosten>, zeitraum = j) => stichtagsFunde([posten(p)], zeitraum).map((f) => `${f.lage}:${f.stand}`);
    expect(stand({})).toEqual(["darin:offen"]);
    expect(stand({}, z("2025-01-01", "2025-12-31"))).toEqual(["danach:offen"]);
    expect(stand({}, z("2023-01-01", "2023-12-31"))).toEqual([]);
    // Teil-Mietzeit: Auszug vor bzw. Einzug nach dem Stichtag
    expect(stand({}, z("2024-01-01", "2024-05-31"))).toEqual([]);
    expect(stand({}, z("2024-09-01", "2024-12-31"))).toEqual(["danach:offen"]);
    expect(stand({ stichtagBestaetigt: ["kabel-2024"] })).toEqual(["darin:bestaetigt"]);
    expect(stand({ quelleBestaetigt: ["kabel-2024"] })).toEqual(["darin:quelle"]);
    expect(stand({ umlagefaehigBis: tag("2024-06-30") })).toEqual(["darin:aufgeteilt"]);
    expect(stand({ umlagefaehig: false })).toEqual([]);
  });

  it("Texte nennen Posten, Regel und Fundstelle", () => {
    const [f] = stichtagsFunde([posten()], z("2025-01-01", "2025-12-31"));
    expect(f.text).toContain("Kabelanschluss: Kabel-/Breitbandgebühren sind seit dem 1. Juli 2024 nicht mehr umlagefähig");
    expect(f.text).toContain("§ 2 Satz 1 Nr. 15 BetrKV");
    expect(hinweisVersendet(f)).toContain("bleibt unverändert");
    expect(stichtagsFunde([posten()], z("2024-01-01", "2024-12-31"))[0].text).toContain("bis zu diesem Tag");
    expect(grenzVermerk(tag("2024-06-30"))).toContain("30.06.2024");
    expect(grenzVermerk(null)).toBeNull();
  });
});

describe("Aufteilung nach Tagen", () => {
  const t = (zaehler: number, nenner: number, cent = 18300) => ({ betragCent: 0, einheitBetragCent: cent, zeit: { zaehler, nenner } });

  it("Schaltjahr 2024: 182 von 366 Tagen", () => {
    const j = z("2024-01-01", "2024-12-31");
    expect(begrenzung(j, kabel.letzterTag)).toEqual({ tageBis: 182, tageGesamt: 366 });
    expect(begrenze(t(1, 1), j, kabel.letzterTag)).toMatchObject({ betragCent: 9100, zeit: { zaehler: 182, nenner: 366 } });
  });

  it("Teil-Mietzeit: nur die Tage bis zum Stichtag zählen, der Nenner bleibt das Jahr", () => {
    // Einzug 01.04.2024: 275 Tage Mietzeit, davon 91 bis zum 30.06.
    expect(begrenze(t(275, 366), z("2024-04-01", "2024-12-31"), kabel.letzterTag)).toMatchObject({ betragCent: 4550, zeit: { zaehler: 91, nenner: 366 } });
    // Personentage (2 Personen) bleiben Personentage
    expect(begrenze(t(550, 916, 91600), z("2024-04-01", "2024-12-31"), kabel.letzterTag)).toMatchObject({ zeit: { zaehler: 182, nenner: 916 }, betragCent: 18200 });
    // andere Gewichte: anteilig nach Tagen
    expect(begrenze(t(500, 1000, 10000), z("2024-04-01", "2024-12-31"), kabel.letzterTag).betragCent).toBe(1655);
    // ganz vor bzw. ganz nach dem Stichtag
    const vorher = t(152, 366);
    expect(begrenze(vorher, z("2024-01-01", "2024-05-31"), kabel.letzterTag)).toBe(vorher);
    expect(begrenze(t(122, 366), z("2024-09-01", "2024-12-31"), kabel.letzterTag).betragCent).toBe(0);
  });

  it("Zeitraum über den Jahreswechsel und Lohnanteil", () => {
    expect(begrenzung(z("2023-10-01", "2024-09-30"), kabel.letzterTag)).toEqual({ tageBis: 274, tageGesamt: 366 });
    expect(begrenze({ ...t(1, 1), lohnanteilCent: 366 }, z("2024-01-01", "2024-12-31"), kabel.letzterTag).lohnanteilCent).toBe(182);
  });
});

describe("Prüfpunkt „Verbrauchserfassung fernablesbar?“", () => {
  const vorher = tag("2026-12-26");
  const amTag = tag("2026-12-31");
  const nachher = tag("2027-01-01");
  const jahr26 = z("2026-01-01", "2026-12-31");
  const jahr27 = z("2027-01-01", "2027-12-31");
  const s = (fernablesbar: "JA" | "NEIN" | "UNBEKANNT" | "NICHT_NOETIG" | null, verbrauchsinfo: boolean | null = null, weg = false) => ({ fernablesbar, verbrauchsinfo, weg });

  it("offen ohne Antwort, bei nein und weiß nicht", () => {
    expect([null, "NEIN", "UNBEKANNT", "JA", "NICHT_NOETIG"].map((a) => fernablesungOffen(a as never))).toEqual([true, true, true, false, false]);
  });

  it("vor dem Stichtag die Frist, danach das Kürzungsrecht", () => {
    for (const heute of [vorher, amTag]) {
      const h = fernablesungHinweis(s("NEIN"), jahr26, heute)!;
      expect(h.ton).toBe("info");
      expect(h.text).toContain("Bis 31.12.2026 müssen");
    }
    const h = fernablesungHinweis(s("NEIN"), jahr27, nachher)!;
    expect(h.ton).toBe("warnung");
    expect(h.text).toContain("Der Mieter darf seinen Anteil um 3 % kürzen");
    expect(h.text).toContain("Die App kürzt nicht.");
    expect(h.text).not.toContain("nicht ausdrücklich");
    // alter Zeitraum, neue Lage: die Unsicherheit steht dabei
    expect(fernablesungHinweis(s(null), jahr26, nachher)!.text).toContain("sagt die Verordnung nicht ausdrücklich");
    expect(fernablesungHinweis(s("UNBEKANNT"), jahr27, nachher)!.text).toContain("Fehlen fernablesbare Geräte, darf der Mieter");
  });

  it("ja und nicht nötig ohne Hinweis; fehlende Verbrauchsinformation mit Hinweis", () => {
    expect(fernablesungHinweis(s("JA", true), jahr27, nachher)).toBeNull();
    expect(fernablesungHinweis(s("JA"), jahr27, nachher)).toBeNull();
    expect(fernablesungHinweis(s("NICHT_NOETIG", false), jahr27, nachher)).toBeNull();
    expect(fernablesungHinweis(s("JA", false), jahr26, vorher)!.text).toContain("§ 6a Abs. 1 Nr. 2");
    expect(fernablesungHinweis(s("JA", false), z("2021-01-01", "2021-12-31"), vorher)).toBeNull();
    expect(fernablesungLage({ fernablesbar: "JA", verbrauchsinfo: true }, vorher)).toBeNull();
    expect(fernablesungLage({ fernablesbar: null, verbrauchsinfo: null }, vorher)).toContain("bis 31.12.2026");
    expect(fernablesungLage({ fernablesbar: null, verbrauchsinfo: null }, nachher)).toContain("Seit dem 31.12.2026");
  });

  it("WEG: wer entscheidet und wen man fragt", () => {
    expect(fernablesungHinweis(s("NEIN", null, true), jahr26, vorher)!.text).toContain("fragen Sie die Hausverwaltung oder den Messdienst");
    expect(fernablesungHinweis(s("NEIN"), jahr26, vorher)!.text).not.toContain("Hausverwaltung");
    expect(fernablesungZusatz("NEIN", true, vorher)).toBe("nicht fernablesbar – Frist bis 31.12.2026, Hausverwaltung oder Messdienst fragen");
    expect(fernablesungZusatz(null, false, nachher)).toBe("nicht beantwortet – Frist war der 31.12.2026");
    expect(fernablesungZusatz("JA", true, vorher)).toBeNull();
  });
});
