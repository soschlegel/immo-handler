// Datenbank-Tests des Pakets „mietkonto“: Mietstufen mit Nachführen der Felder, Mietzahlung in einer Eingabe,
// Konto mit Rückstand, Monats-Anpassung, „Konto geführt ab“, Abrechnungsergebnis, Mieterbereich, Schonfrist.

import { describe, expect, it } from "vitest";
import { heute, plusTage } from "@/lib/datum";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { legeAbrechnungAn, setzeAbrechnungsStatus } from "./abrechnungen";
import { setzeAbrechnungsVersand } from "./abrechnung-versand";
import { finanzBestand } from "./finanz-test-hilfe";
import { holeMeinMietkonto } from "./mieterportal-mietkonto";
import { holeMietkonto, holeMietkontoEinstellungen, listeMietrueckstaende, mietkontenKurz, setzeSchonfrist } from "./mietkonto";
import { setzeKontoAb, setzeMietkontoFuerMieter, vorschauKontoAb } from "./mietkonto-altbestand";
import { aendereMonatsAnpassung, erfasseMietzahlung, legeMonatsAnpassungAn, loescheMonatsAnpassung } from "./mietkonto-schreiben";
import { aendereMietstufe, fuehreAlleMietenNach, legeMietstufeAn, listeMietstufen, loescheMietstufe } from "./mietstufen";
import { aendereMietverhaeltnis, holeMietverhaeltnis, legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { admin, akteur, editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank, viewer } from "./test-hilfe";
import { zugangFuer } from "./mieter-test-hilfe";
import { legeBuchungAn } from "./buchungen";
import { mietbuchungenOhneMietverhaeltnis, ordneMietbuchungenZu } from "./mietkonto-zuordnen";
import { vorschauMietzahlung } from "./mietkonto-schreiben";

const editorKey = akteur("EDITOR", "key");
const iso = (d: Date) => d.toISOString().slice(0, 10);
const tag = (n: number) => iso(plusTage(heute(), n));

/** Erster des Monats vor `n` Monaten (als „JJJJ-MM-TT“). */
function monatsErsterVor(n: number) {
  const h = heute();
  return iso(new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() - n, 1)));
}

describe.skipIf(!hatTestDatenbank)("Paket „mietkonto“ (Datenbank)", () => {
  mitLeererDatenbank();

  it("Anlegen legt die erste Stufe an; Erhöhung ab einem künftigen Tag wirkt erst dann, Felder laufen nie auseinander", async () => {
    const { mvA } = await finanzBestand(editor);
    let stufen = await listeMietstufen(viewer, mvA.id);
    expect(stufen).toMatchObject([{ gueltigAb: new Date("2020-01-01"), kaltmieteCent: 85_000, grund: "VEREINBARUNG" }]);

    // Erhöhung ab gestern: sofort heute gültig
    const s2 = await legeMietstufeAn(editor, mvA.id, { gueltigAb: tag(-1), kaltmiete: "900", nebenkostenVorauszahlung: "150", grund: "MIETSPIEGEL" });
    let mv = await holeMietverhaeltnis(viewer, mvA.id);
    expect([mv.kaltmieteCent, mv.nebenkostenVorauszahlungCent]).toEqual([90_000, 15_000]);

    // Erhöhung ab morgen: Felder bleiben, bis der Worker am Stichtag nachführt
    await legeMietstufeAn(editor, mvA.id, { gueltigAb: tag(1), kaltmiete: "950", nebenkostenVorauszahlung: "150", grund: "STAFFEL" });
    mv = await holeMietverhaeltnis(viewer, mvA.id);
    expect(mv.kaltmieteCent).toBe(90_000);
    expect(await fuehreAlleMietenNach()).toBe(0);
    expect(await fuehreAlleMietenNach(plusTage(heute(), 1))).toBe(1);
    mv = await holeMietverhaeltnis(viewer, mvA.id);
    expect(mv.kaltmieteCent).toBe(95_000);
    expect(await db.auditLog.count({ where: { aktion: "miete-nachfuehren", kanal: "SYSTEM" } })).toBe(1);
    await fuehreAlleMietenNach();

    // Tippfehler korrigieren; doppeltes Datum, Datum vor Beginn, erste Stufe verschieben abgelehnt
    await aendereMietstufe(editor, s2.id, 1, { gueltigAb: tag(-1), kaltmiete: "910", nebenkostenVorauszahlung: "150", grund: "MIETSPIEGEL" });
    expect((await holeMietverhaeltnis(viewer, mvA.id)).kaltmieteCent).toBe(91_000);
    await expect(legeMietstufeAn(editor, mvA.id, { gueltigAb: tag(-1), kaltmiete: "1" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(legeMietstufeAn(editor, mvA.id, { gueltigAb: "2019-01-01", kaltmiete: "1" })).rejects.toBeInstanceOf(EingabeFehler);
    stufen = await listeMietstufen(viewer, mvA.id);
    await expect(aendereMietstufe(editor, stufen[0].id, 1, { gueltigAb: "2020-02-01", kaltmiete: "850" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(loescheMietstufe(editor, stufen[0].id)).rejects.toBeInstanceOf(RegelFehler);
    await expect(loescheMietstufe(editorKey, s2.id)).rejects.toBeInstanceOf(VerbotenFehler);

    // update_mietverhaeltnis mit Beträgen ändert die heute gültige Stufe (abwärtsverträglich)
    mv = await holeMietverhaeltnis(viewer, mvA.id);
    await aendereMietverhaeltnis(editor, mvA.id, mv.version, { beginn: "2020-01-01", kaltmiete: "920", nebenkostenVorauszahlung: "150", mieter: mv.mieter });
    stufen = await listeMietstufen(viewer, mvA.id);
    expect(stufen.map((s) => s.kaltmieteCent)).toEqual([85_000, 92_000, 95_000]);

    // Beginn verschieben verschiebt die erste Stufe; über eine spätere hinaus nicht
    mv = await holeMietverhaeltnis(viewer, mvA.id);
    await aendereMietverhaeltnis(editor, mvA.id, mv.version, { beginn: "2020-03-01", kaltmiete: "920", nebenkostenVorauszahlung: "150", mieter: mv.mieter });
    expect(iso((await listeMietstufen(viewer, mvA.id))[0].gueltigAb)).toBe("2020-03-01");
    mv = await holeMietverhaeltnis(viewer, mvA.id);
    await expect(
      aendereMietverhaeltnis(editor, mvA.id, mv.version, { beginn: tag(0), kaltmiete: "920", nebenkostenVorauszahlung: "150", mieter: mv.mieter }),
    ).rejects.toBeInstanceOf(EingabeFehler);

    await loescheMietstufe(editor, s2.id);
    mv = await holeMietverhaeltnis(viewer, mvA.id);
    expect(mv.kaltmieteCent).toBe(85_000);
    for (const s of await db.mietverhaeltnis.findMany({ include: { mietstufen: true } })) {
      expect(s.mietstufen.length).toBeGreaterThan(0);
    }
  });

  it("Mietzahlung teilt nach der Stufe; Teilzahlung → Rückstand nach Schonfrist, Restzahlung → ausgeglichen", async () => {
    const { objekt, wohnungB } = await finanzBestand(editor);
    const beginn = monatsErsterVor(2);
    const mv = await legeMietverhaeltnisAn(editor, wohnungB.id, { beginn, kaltmiete: "800", nebenkostenVorauszahlung: "200", mieter: mieterEingabe });
    await legeMietstufeAn(editor, mv.id, { gueltigAb: monatsErsterVor(0), kaltmiete: "850", nebenkostenVorauszahlung: "200" });
    // Zwei volle Monate (1.000 €) und der laufende Monat (1.050 €)
    const z = await erfasseMietzahlung(editorKey, mv.id, { datum: beginn, betrag: "1.500" });
    expect([z.mieteCent, z.vorauszahlungCent]).toEqual([130_000, 20_000]);
    const buchungen = await db.buchung.findMany({ where: { mietverhaeltnisId: mv.id }, orderBy: { kategorie: "asc" } });
    expect(buchungen.map((b) => [b.kategorie, b.betragCent, b.steuerrelevant])).toEqual([
      ["MIETE", 130_000, true],
      ["NEBENKOSTEN_VORAUSZAHLUNG", 20_000, true],
    ]);
    await setzeSchonfrist(admin, { schonfristTage: "0" });
    let { konto } = await holeMietkonto(viewer, mv.id);
    expect(konto!.saldoCent).toBe(150_000 - 100_000 - 100_000 - 105_000);
    expect(konto!.rueckstandCent).toBeGreaterThanOrEqual(50_000);
    const rueck = await listeMietrueckstaende(viewer);
    expect(rueck.map((r) => r.id)).toContain(mv.id);

    await erfasseMietzahlung(editor, mv.id, { datum: tag(0), betrag: String((-konto!.saldoCent) / 100) });
    ({ konto } = await holeMietkonto(viewer, mv.id));
    expect(konto!.saldoCent).toBe(0);
    expect((await listeMietrueckstaende(viewer)).map((r) => r.id)).not.toContain(mv.id);
    expect((await mietkontenKurz(viewer, [mv.id])).get(mv.id)?.saldoCent).toBe(0);
    await expect(erfasseMietzahlung(viewer, mv.id, { datum: tag(0), betrag: "1" })).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(erfasseMietzahlung(editor, mv.id, { datum: tag(0), betrag: "0" })).rejects.toBeInstanceOf(EingabeFehler);

    // Kaufkandidaten haben kein Mietkonto
    await db.wohnobjekt.update({ where: { id: objekt.id }, data: { status: "KAUFINTERESSE" } });
    expect((await holeMietkonto(viewer, mv.id)).konto).toBeNull();
    await expect(erfasseMietzahlung(editor, mv.id, { datum: tag(0), betrag: "1" })).rejects.toBeInstanceOf(RegelFehler);
    await setzeSchonfrist(admin, { schonfristTage: "7" });
  });

  it("Monats-Anpassung, Konto geführt ab mit Vorschau und Anfangssaldo", async () => {
    const { mvA } = await finanzBestand(editor);
    const vorher = (await holeMietkonto(viewer, mvA.id)).konto!;
    expect(vorher.rueckstandCent).toBeGreaterThan(0); // seit 2020 nichts gezahlt

    const a = await legeMonatsAnpassungAn(editor, mvA.id, { monat: "2020-02", kaltmiete: "0", nebenkostenVorauszahlung: "0", grund: "Wasserschaden" });
    await expect(legeMonatsAnpassungAn(editor, mvA.id, { monat: "2020-02-15", kaltmiete: "1", nebenkostenVorauszahlung: "0", grund: "x" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(legeMonatsAnpassungAn(editor, mvA.id, { monat: "2019-12", kaltmiete: "1", nebenkostenVorauszahlung: "0", grund: "x" })).rejects.toBeInstanceOf(EingabeFehler);
    let k = (await holeMietkonto(viewer, mvA.id)).konto!;
    expect(k.saldoCent).toBe(vorher.saldoCent + 85_000);
    await aendereMonatsAnpassung(editor, a.id, 1, { monat: "2020-02", kaltmiete: "425", nebenkostenVorauszahlung: "0", grund: "Minderung 50 %" });
    k = (await holeMietkonto(viewer, mvA.id)).konto!;
    expect(k.saldoCent).toBe(vorher.saldoCent + 42_500);
    await loescheMonatsAnpassung(editor, a.id);

    const vorschau = await vorschauKontoAb(editor, mvA.id, { kontoAb: monatsErsterVor(0), anfangssaldo: "120" });
    expect(vorschau.vorher.saldoCent).toBe(vorher.saldoCent);
    expect(vorschau.nachher.saldoCent).toBe(-85_000 - 12_000);
    expect(vorschau.entfallendeForderungen).toBeGreaterThan(10);
    const mv = await holeMietverhaeltnis(viewer, mvA.id);
    await setzeKontoAb(editor, mvA.id, mv.version, { kontoAb: tag(0), anfangssaldo: "120" });
    k = (await holeMietkonto(viewer, mvA.id)).konto!;
    expect(k.saldoCent).toBe(-97_000);
    expect(iso(k.kontoAb)).toBe(monatsErsterVor(0));
    expect(await db.auditLog.count({ where: { aktion: "konto-ab", objektId: mvA.id } })).toBe(1);
    // Kontobeginn vor dem Mietbeginn = alles zählt
    await setzeKontoAb(editor, mvA.id, mv.version + 1, { kontoAb: "2019-01-01" });
    expect((await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mvA.id } })).kontoAb).toBeNull();
  });

  it("versendete Abrechnung: Nachzahlung im Konto, fällig 30 Tage nach Versand, Datum änderbar", async () => {
    const { wohnungA, mvA } = await finanzBestand(editor);
    const mv = await holeMietverhaeltnis(viewer, mvA.id);
    await setzeKontoAb(editor, mvA.id, mv.version, { kontoAb: monatsErsterVor(0) });
    const a = await legeAbrechnungAn(editor, wohnungA.id, { art: "NEBENKOSTEN", jahr: "2025", mietverhaeltnisId: mvA.id, ergebnis: "123,45" });
    expect((await holeMietkonto(viewer, mvA.id)).konto!.posten.some((p) => p.art === "ABRECHNUNG")).toBe(false);
    const v = await setzeAbrechnungsStatus(editor, a.id, 1, { status: "VERSENDET" });
    expect(v.versendetAm && iso(v.versendetAm)).toBe(tag(0));
    let posten = (await holeMietkonto(viewer, mvA.id)).konto!.posten.find((p) => p.art === "ABRECHNUNG")!;
    expect([posten.betragCent, iso(posten.faelligAm)]).toEqual([12_345, tag(30)]);
    await setzeAbrechnungsVersand(editor, a.id, 2, { versendetAm: tag(0), ergebnisFaelligAm: tag(10) });
    posten = (await holeMietkonto(viewer, mvA.id)).konto!.posten.find((p) => p.art === "ABRECHNUNG")!;
    expect(iso(posten.faelligAm)).toBe(tag(10));
    const zurueck = await setzeAbrechnungsStatus(editor, a.id, 3, { status: "ENTWURF" });
    expect(zurueck.versendetAm).toBeNull();
    await expect(setzeAbrechnungsVersand(editor, a.id, 4, { versendetAm: tag(0) })).rejects.toBeInstanceOf(RegelFehler);
  });

  it("Mieterbereich: erst nach Einschalten, nur durch einen Menschen", async () => {
    const { mvA } = await finanzBestand(editor);
    const mieterId = (await holeMietverhaeltnis(viewer, mvA.id)).mieter[0].id;
    const { akteur: mieter } = await zugangFuer(admin, mieterId);
    await expect(holeMeinMietkonto(mieter, mvA.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
    const mv = await holeMietverhaeltnis(viewer, mvA.id);
    await expect(setzeMietkontoFuerMieter(editorKey, mvA.id, mv.version, true)).rejects.toBeInstanceOf(VerbotenFehler);
    await setzeMietkontoFuerMieter(editor, mvA.id, mv.version, true);
    const k = await holeMeinMietkonto(mieter, mvA.id);
    expect(k.posten.length).toBeGreaterThan(10);
    expect(k.saldoCent).toBeLessThan(0);
    expect(JSON.stringify(k)).not.toContain("grund");
  });

  it("Mietbuchungen ohne Mietverhältnis zuordnen: nur Einnahmen Miete/Vorauszahlung der Einheit in der Laufzeit", async () => {
    const { objekt, wohnungA, mvA } = await finanzBestand(editor);
    const buche = (e: Record<string, string>) => legeBuchungAn(editor, { wohnungId: wohnungA.id, art: "EINNAHME", kategorie: "MIETE", betrag: "850", datum: "2024-03-03", ...e });
    await buche({});
    await buche({ kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betrag: "150" });
    await buche({ datum: "2019-12-03" }); // vor Mietbeginn
    await buche({ kategorie: "SONSTIGE" });
    await legeBuchungAn(editor, { wohnobjektId: objekt.id, art: "EINNAHME", kategorie: "MIETE", betrag: "1", datum: "2024-03-03" });
    expect(await mietbuchungenOhneMietverhaeltnis(viewer, mvA.id)).toMatchObject({ anzahl: 2, summeCent: 100_000 });
    const vorher = (await holeMietkonto(viewer, mvA.id)).konto!.saldoCent;
    await expect(ordneMietbuchungenZu(viewer, mvA.id)).rejects.toBeInstanceOf(VerbotenFehler);
    expect(await ordneMietbuchungenZu(editorKey, mvA.id)).toMatchObject({ anzahl: 2, summeCent: 100_000 });
    expect((await holeMietkonto(viewer, mvA.id)).konto!.saldoCent).toBe(vorher + 100_000);
    expect(await db.buchung.count({ where: { mietverhaeltnisId: mvA.id, version: 2 } })).toBe(2);
    expect(await db.auditLog.findFirst({ where: { aktion: "mietbuchungen-zuordnen" } })).toMatchObject({ details: expect.objectContaining({ anzahl: 2, summeCent: 100_000 }) });
    expect(await mietbuchungenOhneMietverhaeltnis(viewer, mvA.id)).toMatchObject({ anzahl: 0 });
  });

  it("Mietzahlung über zwei Monate: zwei Buchungen mit den Summen, Vorschau gleich", async () => {
    const { wohnungB } = await finanzBestand(editor);
    const mv = await legeMietverhaeltnisAn(editor, wohnungB.id, { beginn: monatsErsterVor(0), kaltmiete: "640", nebenkostenVorauszahlung: "130", mieter: mieterEingabe });
    const v = await vorschauMietzahlung(editor, mv.id, { datum: tag(0), betrag: "1.540" });
    expect([v.mieteCent, v.vorauszahlungCent, v.monate.length]).toEqual([128_000, 26_000, 2]);
    await erfasseMietzahlung(editor, mv.id, { datum: tag(0), betrag: "1.540" });
    const b = await db.buchung.findMany({ where: { mietverhaeltnisId: mv.id }, orderBy: { kategorie: "asc" } });
    expect(b.map((x) => [x.kategorie, x.betragCent])).toEqual([
      ["MIETE", 128_000],
      ["NEBENKOSTEN_VORAUSZAHLUNG", 26_000],
    ]);
  });

  it("erledigte Abrechnung: kein Rückstand und kein Guthaben, auch ohne Zahlung", async () => {
    const { wohnungA, mvA } = await finanzBestand(editor);
    const mv = await holeMietverhaeltnis(viewer, mvA.id);
    await setzeKontoAb(editor, mvA.id, mv.version, { kontoAb: monatsErsterVor(0) });
    const vorher = (await holeMietkonto(viewer, mvA.id)).konto!;
    const a = await legeAbrechnungAn(editor, wohnungA.id, { art: "NEBENKOSTEN", jahr: "2025", mietverhaeltnisId: mvA.id, ergebnis: "300" });
    await setzeAbrechnungsStatus(editor, a.id, 1, { status: "VERSENDET" });
    expect((await holeMietkonto(viewer, mvA.id)).konto!.saldoCent).toBe(vorher.saldoCent - 30_000);
    await setzeAbrechnungsStatus(editor, a.id, 2, { status: "ERLEDIGT" });
    const k = (await holeMietkonto(viewer, mvA.id)).konto!;
    expect(k.saldoCent).toBe(vorher.saldoCent);
    expect(k.posten.find((p) => p.art === "ABRECHNUNG")).toMatchObject({ erledigt: true, zustand: "bezahlt" });
  });

  it("Schonfrist: lesen ab Betrachter, ändern nur Administratoren", async () => {
    await setzeSchonfrist(admin, { schonfristTage: "10" });
    expect(await holeMietkontoEinstellungen(viewer)).toEqual({ schonfristTage: 10 });
    await expect(setzeSchonfrist(editor, { schonfristTage: "3" })).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(setzeSchonfrist(admin, { schonfristTage: "99" })).rejects.toBeInstanceOf(EingabeFehler);
    await setzeSchonfrist(admin, { schonfristTage: "7" });
  });
});
