// Paket „konto2“: Sofort gebucht wird nur, was am selben Ort für denselben Zeitraum noch nicht gebucht ist – Hausgeld
// schon von Hand gebucht, Jahreszinsen erfasst, Doppelzahlung eines Mieters → Prüfliste; nach dem Import genau so viele
// Buchungen wie vorher plus die wirklich neuen.

import { describe, expect, it } from "vitest";
import { RegelFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { legeBuchungAn } from "./buchungen";
import { legeDarlehenAn } from "./darlehen";
import { finanzBestand } from "./finanz-test-hilfe";
import { holeKontoimport, importiereKontoauszug } from "./kontoabgleich";
import { bestaetigeKontoVorschlaege, bestaetigeKontoVorschlag, listeKontoVorschlaege, verknuepfeKontoumsatz } from "./kontoabgleich-pruefliste";
import { fuehreRestschuldOhneBuchungNach } from "./kontoabgleich-restschuld";
import { legeKontoZuordnungAn } from "./kontoabgleich-zuordnungen";
import { erfasseMietzahlung } from "./mietkonto-schreiben";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { editor, hatTestDatenbank, mieterEingabe, mitLeererDatenbank } from "./test-hilfe";

const KOPF = "Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN";
const IBAN_HV = "DE02100500000054540402";
const IBAN_BANK = "DE02300209000106531065";
const IBAN_ZAHLER = "DE02200505501015871393";
const datei = (...z: string[]) => new TextEncoder().encode([KOPF, ...z].join("\n") + "\n");
async function importiere(...z: string[]) {
  const e = await importiereKontoauszug(editor, { dateiname: "k.csv", inhalt: datei(...z) });
  if (e.art !== "ok") throw new Error(e.art);
  return e;
}

describe.skipIf(!hatTestDatenbank)("Paket „konto2“: schon gebucht? (Datenbank)", () => {
  mitLeererDatenbank();

  it("Hausgeld schon von Hand gebucht (01.11.) → Umsatz 15.11. nicht gebucht, sondern verknüpfen; trotzdem nur mit Bestätigung", async () => {
    const b = await finanzBestand(editor);
    for (const m of ["10", "11", "12"]) await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, art: "AUSGABE", kategorie: "HAUSGELD", betrag: "310", datum: `2026-${m}-01` });
    await legeKontoZuordnungAn(editor, { art: "HAUSGELD", wohnungId: b.wohnungA.id, schluessel: "33.40000001", iban: IBAN_HV, betrag: "310" });
    const vorher = await db.buchung.count();
    const e = await importiere(`15.11.2026;WEG Nordlicht;33.40000001-11.26 Hausgeld 240,00 Ruecklage 70,00;-310,00;${IBAN_HV}`);
    expect(e.zahlen).toMatchObject({ gebucht: 0, pruefung: 1 });
    expect(await db.buchung.count()).toBe(vorher);
    expect((await holeKontoimport(editor, e.importId)).befunde).toEqual({ monat: 1, jahresbetrag: 0, doppelzahlung: 0, gleicher_betrag: 0 });
    const [u] = await listeKontoVorschlaege(editor);
    const nov = await db.buchung.findFirstOrThrow({ where: { datum: new Date("2026-11-01") } });
    expect(u.vorschlag).toMatchObject({ art: "HAUSGELD", sicher: false, befund: "monat", vorhandene: [nov.id] });
    await expect(bestaetigeKontoVorschlag(editor, u.id, {})).rejects.toBeInstanceOf(RegelFehler);
    expect(await bestaetigeKontoVorschlaege(editor, [u.id], false)).toEqual([expect.objectContaining({ ok: false })]);
    await verknuepfeKontoumsatz(editor, u.id, {});
    expect(await db.buchung.count()).toBe(vorher);
    // ein Monat ohne Handbuchung bleibt sicher
    await db.buchung.deleteMany({ where: { datum: new Date("2026-12-01") } });
    expect((await importiere(`15.12.2026;WEG Nordlicht;33.40000001-12.26 Hausgeld 240,00 Ruecklage 70,00;-310,00;${IBAN_HV}`)).zahlen.gebucht).toBe(1);
  });

  it("Darlehen: Jahreszinsen schon erfasst → Rate nicht gebucht; nur Restschuld nachführen bucht nichts", async () => {
    const b = await finanzBestand(editor);
    const dl = await legeDarlehenAn(editor, { wohnungId: b.wohnungA.id, bank: "Musterbank", darlehensnummer: "DL-4471-0815", betrag: "180.000", restschuld: "132.450", restschuldStand: "2026-06-30" });
    await legeKontoZuordnungAn(editor, { art: "DARLEHEN", darlehenId: dl.id, iban: IBAN_BANK });
    await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, art: "AUSGABE", kategorie: "DARLEHENSZINSEN", betrag: "2.468,12", datum: "2026-12-30", beschreibung: "Zinsen laut Jahreskontoauszug" });
    const vorher = await db.buchung.count();
    const e = await importiere(`30.11.2026;Musterbank;Darl-Leist. DL-4471-0815 Saldo: 131.931,40 Tilg.: 518,60 Zins/Entg: 201,40;-720,00;${IBAN_BANK}`);
    expect(e.zahlen).toMatchObject({ gebucht: 0, pruefung: 1 });
    const [u] = await listeKontoVorschlaege(editor);
    expect(u.vorschlag).toMatchObject({ art: "DARLEHEN", befund: "jahresbetrag" });
    expect(u.vorschlag.gruende[0]).toMatchObject({ code: "jahresbetrag", cent: 246_812 });
    const r = await fuehreRestschuldOhneBuchungNach(editor, u.id);
    expect(r.hinweise[0]).toMatch(/Restschuld auf 131\.931,40/);
    expect(await db.buchung.count()).toBe(vorher);
    expect((await db.darlehen.findUniqueOrThrow({ where: { id: dl.id } })).restschuldCent).toBe(13_193_140);
    expect((await db.kontoumsatz.findUniqueOrThrow({ where: { id: u.id } })).status).toBe("VERKNUEPFT");
  });

  it("Jahresbetrag am Wohnobjekt (ohne Einheit) zählt für die Einheit mit: Rate an der Einheit nicht gebucht; anderes Objekt bleibt unberührt", async () => {
    const b = await finanzBestand(editor);
    const dl = await legeDarlehenAn(editor, { wohnungId: b.wohnungA.id, bank: "Musterbank", darlehensnummer: "DL-4471-0815", betrag: "180.000", restschuld: "132.450", restschuldStand: "2026-06-30" });
    await legeKontoZuordnungAn(editor, { art: "DARLEHEN", darlehenId: dl.id, iban: IBAN_BANK });
    await legeBuchungAn(editor, { wohnobjektId: b.objekt.id, art: "AUSGABE", kategorie: "DARLEHENSZINSEN", betrag: "2.468,12", datum: "2026-12-30", beschreibung: "Zinsen laut Jahreskontoauszug" });
    const vorher = await db.buchung.count();
    const e = await importiere(`30.11.2026;Musterbank;Darl-Leist. DL-4471-0815 Saldo: 131.931,40 Tilg.: 518,60 Zins/Entg: 201,40;-720,00;${IBAN_BANK}`);
    expect(e.zahlen).toMatchObject({ gebucht: 0, pruefung: 1 });
    expect(await db.buchung.count()).toBe(vorher);
    const [u] = await listeKontoVorschlaege(editor);
    expect(u.vorschlag).toMatchObject({ art: "DARLEHEN", befund: "jahresbetrag" });
  });

  it("Doppelzahlung: November und Dezember schon bezahlt → Zahlung vom 20.11. nie sicher; trotzdem buchen nur mit Bestätigung", async () => {
    const b = await finanzBestand(editor);
    const mv = await legeMietverhaeltnisAn(editor, b.wohnungB.id, { beginn: "2026-11-01", kaltmiete: "500", nebenkostenVorauszahlung: "100", mieter: mieterEingabe });
    await erfasseMietzahlung(editor, mv.id, { datum: "2026-11-02", betrag: "1.200" });
    await legeKontoZuordnungAn(editor, { art: "MIETVERHAELTNIS", mietverhaeltnisId: mv.id, iban: IBAN_ZAHLER });
    const vorher = await db.buchung.count();
    const e = await importiere(`20.11.2026;Paul Zahler;Miete;600,00;${IBAN_ZAHLER}`);
    expect(e.zahlen).toMatchObject({ gebucht: 0, pruefung: 1 });
    expect(await db.buchung.count()).toBe(vorher);
    const [u] = await listeKontoVorschlaege(editor);
    expect(u.vorschlag).toMatchObject({ art: "MIETE", befund: "doppelzahlung" });
    expect(u.vorschlag.gruende[0]).toMatchObject({ code: "doppelzahlung", wert: "November 2026|Januar 2027" });
    await expect(bestaetigeKontoVorschlag(editor, u.id, {})).rejects.toBeInstanceOf(RegelFehler);
    await bestaetigeKontoVorschlag(editor, u.id, { trotzdem: true });
    expect(await db.buchung.count()).toBeGreaterThan(vorher);
  });
});
