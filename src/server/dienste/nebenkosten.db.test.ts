// Nebenkostenabrechnung (Paket „nebenkosten“) gegen DATABASE_URL_TEST: Fall WEG mit Mieterwechsel und
// Zwischenablesung, Einfamilienhaus aus Buchungen (ohne doppelte Grundsteuer), Mehrparteienhaus aus Hauskosten mit
// Leerstand und „weicht ab“, Vorauszahlungen, neue Vorauszahlung als Mietstufe, Frist, Rechte.

import { describe, expect, it } from "vitest";
import { EingabeFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { grundsteuerVorschlag, uebernimmGrundsteuer } from "./abrechnung-grundsteuer";
import { holeAbrechnung, legeAbrechnungAn, setzeAbrechnungsStatus } from "./abrechnungen";
import { legeBuchungAn } from "./buchungen";
import { legeGrundsteuerAn } from "./grundsteuer";
import { aendereHauskosten, erzeugeAbrechnungenAusHauskosten, holeHauskosten, holeHauskostenStand, legeHauskostenAn, uebernimmHauskostenBuchungen } from "./hauskosten";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import {
  aktualisiereNebenkosten,
  entferneNebenkostenPosten,
  erstelleNebenkostenabrechnung,
  holeNebenkostenStand,
  setzeNebenkostenPosten,
  setzeNebenkostenVorauszahlungen,
  uebernimmKosten,
  uebernimmNeueVorauszahlung,
} from "./nebenkosten";
import { nebenkostenFristen } from "./nebenkosten-fristen";
import { hatTestDatenbank } from "./test-hilfe";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";
import { legeZaehlerAn } from "./zaehler";
import { legeZaehlerstandAn } from "./zaehlerstaende";

async function fehlerVon(p: Promise<unknown>): Promise<unknown> {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}



describe.skipIf(!hatTestDatenbank)("Nebenkostenabrechnung (Datenbank)", () => {
  const n = mitNutzern();

  it("WEG mit Mieterwechsel: Grundlage übernommen, Wasser nach Zählern, Hausmeister nach Tagen, Summe = Hausgeld-Posten", async () => {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "WEG", strasse: "Weg 1", plz: "12345", ort: "Berlin", weg: "ja" });
    const wohnung = await legeWohnungAn(ed, objekt.id, { bezeichnung: "WE 3", wohnflaecheQm: "65,4" });
    const a = await legeMietverhaeltnisAn(ed, wohnung.id, { beginn: "2023-01-01", ende: "2025-03-31", kaltmiete: "600", nebenkostenVorauszahlung: "120", mieter: [{ name: "Anna Alt" }] });
    const b = await legeMietverhaeltnisAn(ed, wohnung.id, { beginn: "2025-04-01", kaltmiete: "640", nebenkostenVorauszahlung: "130", mieter: [{ name: "Bernd Neu" }] });
    const z = await legeZaehlerAn(ed, { wohnungId: wohnung.id, art: "WASSER_KALT", nummer: "W-1" });
    for (const [datum, stand] of [["2025-01-01", "100"], ["2025-03-31", "112,5"], ["2025-12-31", "160"]]) {
      await legeZaehlerstandAn(ed, z.id, { datum, stand, quelle: "ABLESUNG" });
    }
    await legeAbrechnungAn(ed, wohnung.id, {
      art: "HAUSGELD",
      jahr: 2025,
      posten: [
        { bezeichnung: "Frischwasser", betrag: "600", umlagefaehig: "ja" },
        { bezeichnung: "Hausmeister", betrag: "365", umlagefaehig: "ja" },
        { bezeichnung: "Verwaltervergütung", betrag: "300", umlagefaehig: "nein" },
      ],
    });

    const ra = await erstelleNebenkostenabrechnung(ed, a.id, { jahr: "2025" });
    const rb = await erstelleNebenkostenabrechnung(ed, b.id, { jahr: "2025" });
    expect(ra.neu && rb.neu).toBe(true);
    expect((await erstelleNebenkostenabrechnung(ed, a.id, { jahr: "2025" })).neu).toBe(false);

    const na = await holeAbrechnung(n.viewer.sitzung, ra.id);
    const nb = await holeAbrechnung(n.viewer.sitzung, rb.id);
    expect(na.zeitraumVon.toISOString().slice(0, 10)).toBe("2025-01-01");
    expect(na.zeitraumBis.toISOString().slice(0, 10)).toBe("2025-03-31");
    const wasser = (x: typeof na) => x.posten.find((p) => p.bezeichnung === "Frischwasser")!;
    const hm = (x: typeof na) => x.posten.find((p) => p.bezeichnung === "Hausmeister")!;
    // Wasser: 12,5 bzw. 47,5 von 60 m³ → 125 € und 475 €
    expect([wasser(na).betragCent, wasser(nb).betragCent]).toEqual([12_500, 47_500]);
    expect(wasser(na)).toMatchObject({ kostenart: 2, umlageschluessel: "HAUSVERWALTUNG", aufteilung: "ZAEHLER", gesamtbetragCent: 60_000 });
    // Hausmeister: 90/365 und 275/365 von 365 €
    expect([hm(na).betragCent, hm(nb).betragCent]).toEqual([9_000, 27_500]);
    expect(na.posten.some((p) => p.bezeichnung === "Verwaltervergütung")).toBe(false);
    // Vorauszahlungen Soll (keine Zahlungen gebucht): 3 × 120 und 9 × 130
    expect(na).toMatchObject({ vorauszahlungenCent: 36_000, vorauszahlungGrundlage: "SOLL", umlagefaehigCent: 21_500, ergebnisCent: 21_500 - 36_000 });
    expect(nb).toMatchObject({ vorauszahlungenCent: 117_000, umlagefaehigCent: 75_000 });

    const stand = await holeNebenkostenStand(n.viewer.sitzung, rb.id);
    expect(stand.fall).toBe("WEG");
    expect(stand.zeitraeume.map((p) => p.art)).toEqual(["MIETE", "MIETE"]);
    expect(stand.vorschlaege.grundlage).toEqual([]);
    expect(stand.abweichungen).toEqual([]);
    // Paket „schreiben“: Jahreskosten der Einheit 600 € + 365 € = 965 € → 80,42 € → 80 € (vorher nach Tagen hochgerechnet: 83 €)
    expect(stand.neueVorauszahlung).toMatchObject({ monatCent: 8_000, einheitCent: 96_500, nachTagen: [] });
    // beendetes Mietverhältnis: kein Vorschlag
    const standAlt = await holeNebenkostenStand(n.viewer.sitzung, ra.id);
    expect(standAlt.neueVorauszahlung).toBeNull();
    expect(standAlt.vorschlagEntfaellt).toMatch(/beendet/);
    expect(stand.posten.find((p) => p.bezeichnung === "Hausmeister")!.zeile!.soGerechnet).toMatch(/275\/365 Tage/);
  });

  it("Einfamilienhaus: Buchungen vorgeschlagen (ohne Instandhaltung), Grundsteuer nicht doppelt, Verteilung nach Tagen", async () => {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "Haus", strasse: "Weg 2", plz: "12345", ort: "Berlin", weg: "nein" });
    const haus = await legeWohnungAn(ed, objekt.id, { bezeichnung: "Haus", art: "HAUS", wohnflaecheQm: "120" });
    const mv = await legeMietverhaeltnisAn(ed, haus.id, { beginn: "2025-04-01", kaltmiete: "1200", nebenkostenVorauszahlung: "200", mieter: [{ name: "Clara" }] });
    await legeGrundsteuerAn(ed, { wohnungId: haus.id, jahr: "2025", betrag: "365" });
    const gs = await legeBuchungAn(ed, { wohnungId: haus.id, art: "AUSGABE", kategorie: "GRUNDSTEUER", betrag: "365", datum: "2025-02-15" });
    const vers = await legeBuchungAn(ed, { wohnobjektId: objekt.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "480", datum: "2025-01-10", beschreibung: "Wohngebäudeversicherung" });
    await legeBuchungAn(ed, { wohnobjektId: objekt.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "999", datum: "2025-05-10" });
    await legeBuchungAn(ed, { wohnobjektId: objekt.id, art: "AUSGABE", kategorie: "SONSTIGE", betrag: "220", datum: "2025-06-01", beschreibung: "Müllgebühren 2025" });

    const r = await erstelleNebenkostenabrechnung(ed, mv.id, { jahr: "2025" });
    let stand = await holeNebenkostenStand(ed, r.id);
    expect(stand.fall).toBe("EINZELN");
    expect(stand.zeitraeume.map((p) => [p.art, p.tage])).toEqual([["LEER", 90], ["MIETE", 275]]);
    expect(stand.vorschlaege.buchungen.map((b) => [b.kategorie, b.kostenart, b.anteilCent])).toEqual([
      ["VERSICHERUNG", 13, 36_164],
      ["GRUNDSTEUER", 1, 27_500],
      ["SONSTIGE", 8, 16_575],
    ]);
    // Erst die Grundsteuer aus der erfassten Grundsteuer übernehmen, dann die Grundsteuer-Buchung: verknüpft statt doppelt.
    await uebernimmGrundsteuer(ed, r.id, (await holeAbrechnung(ed, r.id)).version);
    stand = await holeNebenkostenStand(ed, r.id);
    const gsVorschlag = stand.vorschlaege.buchungen.find((b) => b.id === gs.id)!;
    expect(gsVorschlag.gleicherPostenId).not.toBeNull();
    await uebernimmKosten(ed, r.id, (await holeAbrechnung(ed, r.id)).version, {
      buchungen: stand.vorschlaege.buchungen.map((b) => ({ id: b.id, an: "on", kostenart: String(b.kostenart) })),
    });
    const nk = await holeAbrechnung(ed, r.id);
    expect(nk.posten.filter((p) => p.kostenart === 1 || p.grundsteuerId)).toHaveLength(1);
    expect(nk.posten.map((p) => p.betragCent).sort()).toEqual([16_575, 27_500, 36_164].sort());
    expect(nk.posten.find((p) => p.buchungId === vers.id)).toMatchObject({ umlageschluessel: "DIREKT", aufteilung: "TAGE" });
    expect(await grundsteuerVorschlag(ed, r.id)).toBeNull();
    expect((await holeNebenkostenStand(ed, r.id)).vorschlaege.buchungen).toEqual([]);

    // Eigener Posten mit Angaben, dann entfernen
    const p = await setzeNebenkostenPosten(ed, r.id, (await holeAbrechnung(ed, r.id)).version, {
      bezeichnung: "Schornsteinfeger",
      kostenart: "12",
      umlageschluessel: "DIREKT",
      gesamtbetrag: "73",
    });
    expect(p.betragCent).toBe(5_500); // 7300 × 275/365 = 5500
    await entferneNebenkostenPosten(ed, r.id, (await holeAbrechnung(ed, r.id)).version, p.id);
    expect((await holeAbrechnung(ed, r.id)).umlagefaehigCent).toBe(16_575 + 27_500 + 36_164);
  });

  it("Mehrparteienhaus: Hauskosten mit Leerstand, Abrechnungen erzeugen, versendet → weicht ab", async () => {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "MFH", strasse: "Weg 3", plz: "12345", ort: "Berlin", weg: "nein" });
    const eg = await legeWohnungAn(ed, objekt.id, { bezeichnung: "EG", wohnflaecheQm: "80" });
    const og = await legeWohnungAn(ed, objekt.id, { bezeichnung: "OG", wohnflaecheQm: "60" });
    const dg = await legeWohnungAn(ed, objekt.id, { bezeichnung: "DG", wohnflaecheQm: "60" });
    const m1 = await legeMietverhaeltnisAn(ed, eg.id, { beginn: "2020-01-01", kaltmiete: "800", nebenkostenVorauszahlung: "150", mieter: [{ name: "E" }] });
    const m2 = await legeMietverhaeltnisAn(ed, og.id, { beginn: "2025-04-01", kaltmiete: "600", nebenkostenVorauszahlung: "120", mieter: [{ name: "O" }] });
    await legeMietverhaeltnisAn(ed, dg.id, { beginn: "2019-01-01", kaltmiete: "600", nebenkostenVorauszahlung: "120", mieter: [{ name: "D" }] });
    const muell = await legeBuchungAn(ed, { wohnobjektId: objekt.id, art: "AUSGABE", kategorie: "SONSTIGE", betrag: "1200", datum: "2025-03-01", beschreibung: "Müllabfuhr" });

    const h = await legeHauskostenAn(ed, objekt.id, {
      jahr: "2025",
      posten: [{ kostenart: "4", bezeichnung: "Heizung", betrag: "3000", umlageschluessel: "DIREKT", einzelbetraege: { [eg.id]: "1200", [og.id]: "800", [dg.id]: "1000" } }],
    });
    // Heizkosten nur „direkt“
    expect(
      await fehlerVon(aendereHauskosten(ed, h.id, h.version, { jahr: "2025", posten: [{ kostenart: "4", bezeichnung: "Heizung", betrag: "3000", umlageschluessel: "WOHNFLAECHE" }] })),
    ).toBeInstanceOf(EingabeFehler);
    await uebernimmHauskostenBuchungen(ed, h.id, h.version, { buchungen: [{ id: muell.id, an: "on" }] });
    const stand = await holeHauskostenStand(n.viewer.sitzung, h.id);
    const v = stand.verteilung[(await holeHauskosten(ed, h.id)).posten.find((p) => p.buchungId === muell.id)!.id];
    expect(v.ok && v.zeilen.map((z) => [z.periode.art, z.betragCent])).toEqual([
      ["MIETE", 36_000],
      ["MIETE", 48_000],
      ["LEER", 8_877],
      ["MIETE", 27_123],
    ]);

    const e1 = await erzeugeAbrechnungenAusHauskosten(ed, h.id);
    expect(e1).toMatchObject({ angelegt: 3, aktualisiert: 0, weichtAb: [] });
    const a2 = await db.abrechnung.findFirstOrThrow({ where: { mietverhaeltnisId: m2.id, jahr: 2025 }, include: { posten: true } });
    expect(a2.posten.map((p) => [p.bezeichnung, p.betragCent]).sort()).toEqual([
      ["Heizung", 44_000],
      ["Müllabfuhr", 27_123],
    ]);
    expect(a2.posten.find((p) => p.bezeichnung === "Heizung")).toMatchObject({ aufteilung: "GRADTAGE" });
    expect(a2.posten.find((p) => p.bezeichnung === "Heizung")!.aufteilungVermerk).toContain("Gradtagen");

    // Erste Abrechnung versendet und danach geänderte Hauskosten (nur noch bei älteren Daten: seit „sperre2“ sind sie dann
    // fest, siehe abrechnung-fest.db.test.ts) → weicht ab; Entwürfe werden aktualisiert
    const a1 = await db.abrechnung.findFirstOrThrow({ where: { mietverhaeltnisId: m1.id, jahr: 2025 } });
    const hk = await holeHauskosten(ed, h.id);
    await aendereHauskosten(ed, h.id, hk.version, {
      jahr: "2025",
      posten: hk.posten.map((p) => ({
        id: p.id,
        kostenart: String(p.kostenart),
        bezeichnung: p.bezeichnung,
        betrag: String(p.betragCent === 120_000 ? 1500 : p.betragCent / 100),
        umlageschluessel: p.umlageschluessel,
        einzelbetraege: p.einzelbetraege as Record<string, number>,
        buchungId: p.buchungId,
      })),
    });
    await setzeAbrechnungsStatus(ed, a1.id, a1.version, { status: "VERSENDET" });
    const e2 = await erzeugeAbrechnungenAusHauskosten(ed, h.id);
    expect(e2).toMatchObject({ angelegt: 0, aktualisiert: 2, weichtAb: ["EG"] });
    const versendet = await holeAbrechnung(ed, a1.id);
    expect(versendet.posten.find((p) => p.bezeichnung === "Müllabfuhr")!.betragCent).toBe(48_000);
    expect(await fehlerVon(aktualisiereNebenkosten(ed, a1.id, versendet.version))).toBeInstanceOf(RegelFehler);
  });

  it("Vorauszahlungen wählen, neue Vorauszahlung als Mietstufe (einmal), Frist-Liste, Rechte", async () => {
    const ed = n.editor.sitzung;
    const objekt = await legeWohnobjektAn(ed, { name: "Haus", strasse: "Weg 4", plz: "12345", ort: "Berlin", weg: "nein" });
    const haus = await legeWohnungAn(ed, objekt.id, { bezeichnung: "Haus", art: "HAUS" });
    const mv = await legeMietverhaeltnisAn(ed, haus.id, { beginn: "2024-01-01", kaltmiete: "1000", nebenkostenVorauszahlung: "100", mieter: [{ name: "Dora" }] });
    await legeBuchungAn(ed, { wohnungId: haus.id, mietverhaeltnisId: mv.id, art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betrag: "1100", datum: "2025-06-30" });
    const fristen = await nebenkostenFristen(n.viewer.sitzung, new Date(Date.UTC(2026, 9, 15)));
    expect(fristen).toMatchObject([{ mietverhaeltnisId: mv.id, jahr: 2025, ampel: "gelb", abrechnungId: null }]);
    expect(fristen[0].frist.toISOString().slice(0, 10)).toBe("2026-12-31");

    const r = await erstelleNebenkostenabrechnung(ed, mv.id, { jahr: "2025" });
    let a = await holeAbrechnung(ed, r.id);
    // Mietkonto ab Mietbeginn geführt und Zahlungen gebucht → gegen die gezahlten
    expect(a).toMatchObject({ vorauszahlungGrundlage: "GEZAHLT", vorauszahlungenCent: 110_000 });
    await setzeNebenkostenVorauszahlungen(ed, r.id, a.version, { grundlage: "SOLL", personen: "2" });
    a = await holeAbrechnung(ed, r.id);
    expect(a).toMatchObject({ vorauszahlungGrundlage: "SOLL", vorauszahlungenCent: 120_000, personen: 2 });
    await setzeNebenkostenPosten(ed, r.id, a.version, { bezeichnung: "Grundsteuer", kostenart: "1", umlageschluessel: "DIREKT", gesamtbetrag: "1500" });

    expect(await fehlerVon(uebernimmNeueVorauszahlung(n.viewer.sitzung, r.id, a.version, { gueltigAb: "2026-03-01" }))).toBeInstanceOf(VerbotenFehler);
    a = await holeAbrechnung(ed, r.id);
    const stufe = await uebernimmNeueVorauszahlung(ed, r.id, a.version, { gueltigAb: "2026-03-01" });
    expect(stufe).toMatchObject({ grund: "BETRIEBSKOSTEN", kaltmieteCent: 100_000, nebenkostenVorauszahlungCent: 12_500 });
    a = await holeAbrechnung(ed, r.id);
    expect(a.vorauszahlungStufeId).toBe(stufe.id);
    expect(await fehlerVon(uebernimmNeueVorauszahlung(ed, r.id, a.version, { gueltigAb: "2026-04-01" }))).toBeInstanceOf(RegelFehler);

    await setzeAbrechnungsStatus(ed, r.id, a.version, { status: "VERSENDET" });
    expect(await nebenkostenFristen(n.viewer.sitzung, new Date(Date.UTC(2026, 9, 15)))).toEqual([]);
    a = await holeAbrechnung(ed, r.id);
    expect(await fehlerVon(setzeNebenkostenVorauszahlungen(ed, r.id, a.version, { grundlage: "GEZAHLT" }))).toBeInstanceOf(RegelFehler);
    expect(await fehlerVon(erstelleNebenkostenabrechnung(n.viewer.sitzung, mv.id, { jahr: "2025" }))).toBeInstanceOf(VerbotenFehler);
  });
});
