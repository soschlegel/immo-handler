// Paket „sperre“ (Datenbank): gebundene Buchungen lassen sich nicht löschen, nicht in Betrag/Datum/Kategorie/
// Mietverhältnis/„steuerrelevant“ ändern und nicht zurücknehmen – je Fall (Posten mit Herkunft, über Hauskosten,
// gezahlte Vorauszahlungen, Verteilung mit abgelaufenem Jahr); Gegenproben (Entwurf, Grundlage Soll, Verteilung im
// laufenden Jahr); Weg zum Entsperren (Status auf Entwurf, Verteilung aufheben); Liste gebündelt.

import { describe, expect, it } from "vitest";
import { herkunftGebundenBedingung } from "@/lib/buchung-sperre";
import { heute } from "@/lib/datum";
import { RegelFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { setzeAbrechnungsStatus } from "./abrechnungen";
import { ladeBuchungsSperren, buchungsSperrenFuer, SPERR_AUSWAHL } from "./buchung-sperre";
import { aendereBuchung, legeBuchungAn, loescheBuchung } from "./buchungen";
import { finanzBestand } from "./finanz-test-hilfe";
import { importiereKontoauszug } from "./kontoabgleich";
import { bestaetigeKontoVorschlag, listeKontoVorschlaege } from "./kontoabgleich-pruefliste";
import { nimmKontoumsatzZurueck, planeKontoumsatzZuruecknehmen } from "./kontoabgleich-zuruecknehmen";
import { editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";

const J = heute().getUTCFullYear();
const V = J - 1;
const d = (s: string) => new Date(`${s}T00:00:00Z`);
const IBAN_ZAHLER = "DE02200505501015871393";

async function nkAbrechnung(wohnungId: string, mietverhaeltnisId: string, status: "ENTWURF" | "VERSENDET" | "ERLEDIGT", grundlage: "GEZAHLT" | "SOLL" | null = null) {
  return db.abrechnung.create({
    data: { art: "NEBENKOSTEN", jahr: V, zeitraumVon: d(`${V}-01-01`), zeitraumBis: d(`${V}-12-31`), wohnungId, mietverhaeltnisId, status, vorauszahlungGrundlage: grundlage },
  });
}
const posten = (abrechnungId: string, x: { buchungId?: string; hauskostenpostenId?: string }) =>
  db.abrechnungsposten.create({ data: { abrechnungId, bezeichnung: "Versicherung", betragCent: 12_000, umlagefaehig: true, reihenfolge: 0, ...x } });
const ausgabe = (wohnungId: string, datum = `${V}-03-03`, x: Record<string, string> = {}) =>
  legeBuchungAn(editor, { wohnungId, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "120,00", datum, beschreibung: "Gebäudeversicherung", ...x });
const felder = (b: { art: string; kategorie: string; betragCent: number; datum: Date; beschreibung: string | null }) => ({
  art: b.art,
  kategorie: b.kategorie,
  betrag: (b.betragCent / 100).toFixed(2).replace(".", ","),
  datum: b.datum.toISOString().slice(0, 10),
  beschreibung: b.beschreibung ?? "",
});

describe.skipIf(!hatTestDatenbank)("Paket „sperre“: gebundene Buchungen (Datenbank)", () => {
  mitLeererDatenbank();

  it("Posten aus versendeter Abrechnung: Löschen und Betrag ändern abgelehnt mit Grund und Weg; Beschreibung frei; Entwurf entsperrt", async () => {
    const b = await finanzBestand(editor);
    const bu = await ausgabe(b.wohnungA.id);
    const a = await nkAbrechnung(b.wohnungA.id, b.mvA.id, "VERSENDET");
    await posten(a.id, { buchungId: bu.id });

    const fehler = await loescheBuchung(editor, bu.id).catch((e: unknown) => e);
    expect(fehler).toBeInstanceOf(RegelFehler);
    expect((fehler as RegelFehler).message).toBe(
      `Diese Buchung steht in der versendeten Nebenkostenabrechnung ${V} für Erika Muster – erst die Abrechnung auf „Entwurf“ zurücksetzen (an der Abrechnung „Status ändern“).`,
    );
    expect((fehler as RegelFehler).status).toBe(422);
    await expect(aendereBuchung(editor, bu.id, 1, { ...felder(bu), betrag: "130,00" })).rejects.toThrow(/^Betrag lässt sich nicht mehr ändern\. Diese Buchung steht/);
    await expect(aendereBuchung(editor, bu.id, 1, { ...felder(bu), datum: `${V}-03-04`, kategorie: "SONSTIGE" })).rejects.toThrow(/^Kategorie und Datum lassen sich nicht mehr ändern/);
    // Beschreibung bleibt frei
    const neu = await aendereBuchung(editor, bu.id, 1, { ...felder(bu), beschreibung: "Gebäudeversicherung laut Police" });
    expect(neu.beschreibung).toBe("Gebäudeversicherung laut Police");
    expect(await db.buchung.count({ where: { id: bu.id } })).toBe(1);
    // die Bedingung für die Datenbank trifft dieselbe Buchung
    expect(await db.buchung.findMany({ where: herkunftGebundenBedingung(), select: { id: true } })).toEqual([{ id: bu.id }]);

    // Weg: Status auf Entwurf → löschen geht
    await setzeAbrechnungsStatus(editor, a.id, a.version, { status: "ENTWURF" });
    expect(await db.buchung.findMany({ where: herkunftGebundenBedingung() })).toEqual([]);
    await loescheBuchung(editor, bu.id);
    expect(await db.buchung.count({ where: { id: bu.id } })).toBe(0);
  });

  it("Abrechnung im Entwurf oder Hausgeld sperrt nicht; erledigt sperrt", async () => {
    const b = await finanzBestand(editor);
    const b1 = await ausgabe(b.wohnungA.id);
    const b2 = await ausgabe(b.wohnungA.id, `${V}-04-04`);
    const entwurf = await nkAbrechnung(b.wohnungA.id, b.mvA.id, "ENTWURF");
    await posten(entwurf.id, { buchungId: b1.id });
    const hausgeld = await db.abrechnung.create({ data: { art: "HAUSGELD", jahr: V, zeitraumVon: d(`${V}-01-01`), zeitraumBis: d(`${V}-12-31`), wohnungId: b.wohnungA.id, status: "ERLEDIGT" } });
    await posten(hausgeld.id, { buchungId: b1.id });
    await aendereBuchung(editor, b1.id, 1, { ...felder(b1), betrag: "125,00" });
    await loescheBuchung(editor, b1.id);
    await db.abrechnung.update({ where: { id: entwurf.id }, data: { status: "ERLEDIGT" } });
    await posten(entwurf.id, { buchungId: b2.id });
    await expect(loescheBuchung(editor, b2.id)).rejects.toThrow(/in der erledigten Nebenkostenabrechnung/);
  });

  it("über die Hauskosten: Posten der versendeten Abrechnung stammt aus dem Hauskosten-Posten der Buchung", async () => {
    const b = await finanzBestand(editor);
    const bu = await legeBuchungAn(editor, { wohnobjektId: b.objekt.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "480,00", datum: `${V}-02-01` });
    const hk = await db.hauskosten.create({ data: { wohnobjektId: b.objekt.id, jahr: V, zeitraumVon: d(`${V}-01-01`), zeitraumBis: d(`${V}-12-31`) } });
    const hp = await db.hauskostenposten.create({ data: { hauskostenId: hk.id, kostenart: 13, bezeichnung: "Versicherung", betragCent: 48_000, umlageschluessel: "WOHNFLAECHE", reihenfolge: 0, buchungId: bu.id } });
    const a = await nkAbrechnung(b.wohnungA.id, b.mvA.id, "ENTWURF");
    await posten(a.id, { hauskostenpostenId: hp.id });
    // im Entwurf: löschbar (Gegenprobe) – dann neu anlegen und die Abrechnung versenden
    await loescheBuchung(editor, bu.id);
    const bu2 = await legeBuchungAn(editor, { wohnobjektId: b.objekt.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "480,00", datum: `${V}-02-01` });
    await db.hauskostenposten.update({ where: { id: hp.id }, data: { buchungId: bu2.id } });
    await db.abrechnung.update({ where: { id: a.id }, data: { status: "VERSENDET" } });
    await expect(loescheBuchung(editor, bu2.id)).rejects.toThrow(/versendeten Nebenkostenabrechnung/);
  });

  it("gezahlte Vorauszahlungen: Grundlage „gezahlt“ sperrt die Vorauszahlungen der Mietzeit, „Soll“ nicht; Miete nie", async () => {
    const b = await finanzBestand(editor);
    const vz = await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id, art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betrag: "150,00", datum: `${V}-03-03` });
    const spaeter = await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id, art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betrag: "150,00", datum: `${J}-01-03` });
    const miete = await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id, art: "EINNAHME", kategorie: "MIETE", betrag: "850,00", datum: `${V}-03-03` });
    const a = await nkAbrechnung(b.wohnungA.id, b.mvA.id, "VERSENDET", "SOLL");
    const ids = [vz.id, spaeter.id, miete.id];
    expect(await buchungsSperrenFuer(editor, ids)).toEqual({});
    await db.abrechnung.update({ where: { id: a.id }, data: { vorauszahlungGrundlage: "GEZAHLT" } });
    const sperren = await buchungsSperrenFuer(editor, ids);
    expect(Object.keys(sperren)).toEqual([vz.id]);
    expect(sperren[vz.id]).toMatchObject({ href: `/abrechnungen/${a.id}` });
    await expect(aendereBuchung(editor, vz.id, 1, { ...felder(vz), mietverhaeltnisId: "" })).rejects.toThrow(/^Mietverhältnis lässt sich nicht mehr ändern/);
    await expect(loescheBuchung(editor, vz.id)).rejects.toBeInstanceOf(RegelFehler);
    await loescheBuchung(editor, spaeter.id);
    await loescheBuchung(editor, miete.id);
  });

  it("Verteilung: erstes Jahr abgelaufen → gesperrt, Verteilung aufheben entsperrt; Verteilung im laufenden Jahr sperrt nicht", async () => {
    const b = await finanzBestand(editor);
    const inst = (datum: string) => legeBuchungAn(editor, { wohnungId: b.wohnungA.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "3000,00", datum, verteilungJahre: "3" });
    const alt = await inst(`${V}-05-10`);
    const jetzt = await inst(`${J}-05-10`);
    await expect(loescheBuchung(editor, alt.id)).rejects.toThrow(`Diese Buchung ist steuerlich auf ${V}–${V + 2} verteilt, ${V} ist abgelaufen – erst die Verteilung aufheben`);
    await expect(aendereBuchung(editor, alt.id, 1, { ...felder(alt), verteilungJahre: "3", betrag: "2500,00" })).rejects.toThrow(/^Betrag lässt sich nicht mehr ändern/);
    // Weg: Verteilung aufheben (gesperrte Felder unverändert) → danach löschbar
    await aendereBuchung(editor, alt.id, 1, { ...felder(alt), verteilungJahre: "", verteilungBestaetigt: "ja" });
    await loescheBuchung(editor, alt.id);
    // laufendes Jahr: Ändern und Löschen gehen
    await aendereBuchung(editor, jetzt.id, 1, { ...felder(jetzt), verteilungJahre: "3", betrag: "2500,00" });
    await loescheBuchung(editor, jetzt.id);
    // dieselbe Regel mit festem Jahr (rein über die Ladehilfe)
    const x = await inst(`${J}-05-10`);
    const roh = await db.buchung.findMany({ where: { id: x.id }, select: SPERR_AUSWAHL });
    expect((await ladeBuchungsSperren(db, editor, roh, J)).size).toBe(0);
    expect((await ladeBuchungsSperren(db, editor, roh, J + 1)).get(x.id)).toMatchObject({ grund: "verteilung", von: J, bis: J + 2 });
  });

  it("Liste: Sperren gebündelt, nur für Lesende im Bereich; leere Liste ohne Abfrage", async () => {
    const b = await finanzBestand(editor);
    const bu = await ausgabe(b.wohnungA.id);
    const frei = await ausgabe(b.wohnungA.id, `${V}-06-06`);
    const a = await nkAbrechnung(b.wohnungA.id, b.mvA.id, "VERSENDET");
    await posten(a.id, { buchungId: bu.id });
    expect(Object.keys(await buchungsSperrenFuer(viewer, [bu.id, frei.id]))).toEqual([bu.id]);
    expect(await buchungsSperrenFuer(editor, [])).toEqual({});
  });
});

describe.skipIf(!hatTestDatenbank)("Paket „sperre“: Zurücknehmen gesperrter Buchungen (Datenbank)", () => {
  mitLeererDatenbank();

  it("Buchung in versendeter Abrechnung: Plan zeigt Sperre, Zurücknehmen abgelehnt auch mit Bestätigung; im Entwurf nur mit Bestätigung", async () => {
    const b = await finanzBestand(editor);
    const datei = new TextEncoder().encode(`Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN\n05.03.${V};Versicherung AG;Police 12;-120,00;${IBAN_ZAHLER}\n`);
    const e = await importiereKontoauszug(editor, { dateiname: "k.csv", inhalt: datei });
    expect(e.art).toBe("ok");
    const [u] = await listeKontoVorschlaege(editor);
    const { buchungIds } = await bestaetigeKontoVorschlag(editor, u.id, { zuordnung: { art: "BUCHUNG", wohnungId: b.wohnungA.id, kategorie: "VERSICHERUNG" } });
    const a = await nkAbrechnung(b.wohnungA.id, b.mvA.id, "VERSENDET");
    await posten(a.id, { buchungId: buchungIds[0] });

    const plan = await planeKontoumsatzZuruecknehmen(editor, u.id);
    expect(plan.gesperrt).toBe(true);
    expect(plan.loeschen[0].sperre).toMatch(/versendeten Nebenkostenabrechnung/);
    expect(plan.loeschen[0].gruende).toEqual([]);
    await expect(nimmKontoumsatzZurueck(editor, u.id, { bestaetigt: true })).rejects.toThrow(/^Zurücknehmen geht nicht – eine angelegte Buchung ist gesperrt\./);
    expect(await db.buchung.count({ where: { id: buchungIds[0] } })).toBe(1);

    const aktuell = await db.abrechnung.findUniqueOrThrow({ where: { id: a.id } });
    await setzeAbrechnungsStatus(editor, a.id, aktuell.version, { status: "ENTWURF" });
    const plan2 = await planeKontoumsatzZuruecknehmen(editor, u.id);
    expect([plan2.gesperrt, plan2.bestaetigen, plan2.loeschen[0].gruende]).toEqual([false, true, ["steht in einer Abrechnung"]]);
    await expect(nimmKontoumsatzZurueck(editor, u.id)).rejects.toThrow(/steht in einer Abrechnung/);
    await nimmKontoumsatzZurueck(editor, u.id, { bestaetigt: true });
    expect(await db.buchung.count({ where: { id: buchungIds[0] } })).toBe(0);
  });
});
