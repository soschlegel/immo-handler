// Datenbank-Tests des Pakets „konto“: Kontoauszug einlesen, sichere Treffer buchen, Prüfliste, zweiter Import ohne
// Doppelbuchung, vorhandene Handbuchung verknüpfen, Restschuld nur vorwärts, Merken, Nicht buchen mit Regel,
// Zurücknehmen, Löschen der Inhalte, Rücklage für den Steuer-Report, Rechte.

import { describe, expect, it } from "vitest";
import { NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { ruecklageAusKontoauszug } from "@/server/kontoabgleich/ruecklage";
import { raeumeKontoabgleichAuf } from "@/server/wartung/kontoabgleich";
import { legeBuchungAn } from "./buchungen";
import { legeDarlehenAn } from "./darlehen";
import { finanzBestand } from "./finanz-test-hilfe";
import { legeGrundsteuerAn } from "./grundsteuer";
import { holeKontoimport, importiereKontoauszug, listeKontoimporte } from "./kontoabgleich";
import {
  bestaetigeKontoVorschlaege,
  bestaetigeKontoVorschlag,
  listeKontoVorschlaege,
  uebergeheKontoumsatz,
  verknuepfeKontoumsatz,
} from "./kontoabgleich-pruefliste";
import { nimmKontoumsatzZurueck } from "./kontoabgleich-zuruecknehmen";
import { legeKontoZuordnungAn, listeKontoRegeln, listeKontoZuordnungen, loescheKontoRegel, loescheKontoZuordnung } from "./kontoabgleich-zuordnungen";
import { admin, akteur, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";

const KOPF =
  "Buchungsdatum;Wertstellungsdatum;Empfaenger;Verwendungszweck;Buchungstext;Betrag;IBAN;BIC;Kategorie;Konto;Umbuchung;Notiz;Schlagworte;SteuerKategorie;ParentKategorie;AbweichenderEmpfaenger;Splitbuchung;Auswertungsdatum";
const KONTO = "DE02500105170137075030";
const IBAN_MIETER = "DE02120300000000202051";
const IBAN_BANK = "DE02300209000106531065";
const IBAN_HV = "DE02100500000054540402";
const IBAN_GEMEINDE = "DE02370502990000684712";
const IBAN_FREMD = "DE02200505501015871393";

const zeile = (datum: string, name: string, zweck: string, betrag: string, iban = "") => `${datum};${datum};${name};${zweck};;${betrag};${iban};;Wohnen;${KONTO};;;;;Wohnen;;false;${datum}`;
const datei = (...zeilen: string[]) => new TextEncoder().encode([KOPF, ...zeilen].join("\r\n") + "\r\n");

const MIETE = zeile("01.12.2026", "Erika Beispiel", "Miete + Nebenkosten", "850,00", IBAN_MIETER);
const RATE_NOV = zeile("30.11.2026", "Max Inhaber", "Darl-Leist. 6040000101 01.11.2026- 30.11.20 Saldo: 79.149,95 Tilg.: 116,48 Zins/Entg: 270,17", "-386,65", IBAN_BANK);
const RATE_OKT = zeile("30.10.2026", "Max Inhaber", "Darl-Leist. 6040000101 01.10.2026- 31.10.20 Saldo: 79.266,43 Tilg.: 116,00 Zins/Entg: 270,65", "-386,65", IBAN_BANK);
const GRUNDSTEUER = zeile("16.11.2026", "Gemeinde Musterdorf", "501000000001/Grundsteuer Rate 2026", "-42,36", IBAN_GEMEINDE);
const HAUSGELD_OKT = zeile("15.10.2026", "WEG Musterstr. 2", "33.10000001-10.26 Hausgeld 686,56 Ruecklage 203,44 2 TEILBETRAEGE", "-890,00", IBAN_HV);
const HAUSGELD_NOV = zeile("15.11.2026", "WEG Musterstr. 2", "33.10000001-11.26 Hausgeld 686,56 Ruecklage 203,44 2 TEILBETRAEGE", "-890,00", IBAN_HV);
const ZINS = zeile("30.09.2026", "Musterbank", "Habenzins", "8,47");
const FREMD = zeile("02.11.2026", "Paul Zahler", "Musterstr. 2", "850,00", IBAN_FREMD);

async function bestand() {
  const b = await finanzBestand(editor);
  const dl = await legeDarlehenAn(editor, { wohnobjektId: b.objekt.id, bank: "Musterbank", darlehensnummer: "604 000 0101", betrag: "100000", restschuld: "80000", restschuldStand: "2026-01-01" });
  await legeGrundsteuerAn(editor, { wohnungId: b.wohnungA.id, jahr: "2026", betrag: "169,44", aktenzeichen: "501000000001" });
  await legeKontoZuordnungAn(editor, { art: "MIETVERHAELTNIS", mietverhaeltnisId: b.mvA.id, iban: IBAN_MIETER });
  await legeKontoZuordnungAn(editor, { art: "DARLEHEN", darlehenId: dl.id, iban: IBAN_BANK });
  await legeKontoZuordnungAn(editor, { art: "HAUSGELD", wohnungId: b.wohnungA.id, schluessel: "33.10000001", iban: IBAN_HV });
  await legeKontoZuordnungAn(editor, { art: "GRUNDSTEUER", wohnungId: b.wohnungA.id, schluessel: "501000000001", iban: IBAN_GEMEINDE });
  return { ...b, dl };
}

async function importiere(a = editor, ...zeilen: string[]) {
  const e = await importiereKontoauszug(a, { dateiname: "Buchungsliste.csv", inhalt: datei(...zeilen) });
  if (e.art !== "ok") throw new Error(`nicht eingelesen: ${e.art}`);
  return e;
}

describe.skipIf(!hatTestDatenbank)("Paket „konto“ (Datenbank)", () => {
  mitLeererDatenbank();

  it("sichere Treffer werden gebucht, der Rest kommt in die Prüfliste; zweiter Import bucht nichts doppelt", async () => {
    const b = await bestand();
    const e = await importiere(editor, MIETE, RATE_NOV, GRUNDSTEUER, HAUSGELD_OKT, ZINS, FREMD);
    expect(e.zahlen).toEqual({ umsaetze: 6, gebucht: 3, verknuepft: 0, bekannt: 0, pruefung: 3, uebergangen: 0, fehlerhaft: 0 });

    // Miete über den Dienst der Mietzahlung, Darlehen in Zins und Tilgung, Grundsteuer an der Einheit
    const buchungen = await db.buchung.findMany({ orderBy: [{ datum: "asc" }, { kategorie: "asc" }] });
    expect(buchungen.map((x) => [x.kategorie, x.betragCent, x.beschreibung])).toEqual([
      ["GRUNDSTEUER", 4236, "Grundsteuer 2026 (Kontoabgleich)"],
      ["DARLEHENSZINSEN", 27017, "Darlehensrate 11/2026 – Zins (Kontoabgleich)"],
      ["TILGUNG", 11648, "Darlehensrate 11/2026 – Tilgung (Kontoabgleich)"],
      ["MIETE", 85000, expect.stringMatching(/^Miete .* \(Kontoabgleich\)$/)],
    ]);
    expect(buchungen.find((x) => x.kategorie === "MIETE")?.mietverhaeltnisId).toBe(b.mvA.id);
    const dl = await db.darlehen.findUniqueOrThrow({ where: { id: b.dl.id } });
    expect([dl.restschuldCent, dl.restschuldStand?.toISOString().slice(0, 10)]).toEqual([7914995, "2026-11-30"]);
    // AuditLog mit Herkunft und Import-Id
    const audit = await db.auditLog.findMany({ where: { objektArt: "Buchung", aktion: "anlegen" } });
    expect(audit.length).toBe(4);
    for (const x of audit) expect(x.details).toMatchObject({ herkunft: "kontoabgleich", importId: e.importId });
    // IBANs nie im Klartext oder als Hash im AuditLog
    const hashes = (await db.kontoZuordnung.findMany({ select: { ibanHash: true } })).map((z) => z.ibanHash!);
    const protokoll = JSON.stringify(await db.auditLog.findMany({ select: { details: true } }));
    for (const geheim of [IBAN_MIETER, IBAN_BANK, IBAN_HV, IBAN_GEMEINDE, IBAN_FREMD, ...hashes]) expect(protokoll).not.toContain(geheim);

    // Prüfliste: Hausgeld (Betrag noch nicht bestätigt), Habenzins (ohne Bezug), fremde IBAN (Warmmiete passt)
    const liste = await listeKontoVorschlaege(editor);
    expect(liste.map((u) => u.vorschlag.art).sort()).toEqual(["HAUSGELD", "MIETE", "OHNE_BEZUG"]);
    const fremd = liste.find((u) => u.vorschlag.art === "MIETE")!;
    expect(fremd).toMatchObject({ gegenseite: "Paul Zahler", ibanMaske: "DE…1393", vorschlag: { sicher: false, ziel: { mietverhaeltnisId: b.mvA.id } } });
    expect(JSON.stringify(liste)).not.toContain(IBAN_FREMD);

    // zweiter Import derselben (und einer überlappenden) Datei: nichts doppelt
    const zwei = await importiere(editor, MIETE, RATE_NOV, GRUNDSTEUER, HAUSGELD_OKT, ZINS, FREMD);
    expect(zwei.zahlen).toMatchObject({ gebucht: 0, bekannt: 6, pruefung: 0 });
    expect(await db.buchung.count()).toBe(4);
    expect((await listeKontoimporte(editor)).map((i) => i.bekannt)).toEqual([6, 0]);
  });

  it("ältere Rate überschreibt die Restschuld nicht; Summe falsch → Vorschlag", async () => {
    const b = await bestand();
    await importiere(editor, RATE_NOV);
    await importiere(editor, RATE_OKT);
    const dl = await db.darlehen.findUniqueOrThrow({ where: { id: b.dl.id } });
    expect(dl.restschuldCent).toBe(7914995);
    expect(await db.buchung.count({ where: { kategorie: "TILGUNG" } })).toBe(2);
    const falsch = zeile("30.12.2026", "Max Inhaber", "Darl-Leist. 6040000101 Saldo: 79.000,00 Tilg.: 100,00 Zins/Entg: 270,00", "-386,65", IBAN_BANK);
    const e = await importiere(editor, falsch);
    expect(e.zahlen).toMatchObject({ gebucht: 0, pruefung: 1 });
  });

  it("vorhandene Handbuchung → Vorschlag „verknüpfen“, nie automatisch; Verknüpfen bucht nichts neu", async () => {
    const b = await bestand();
    await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, mietverhaeltnisId: b.mvA.id, art: "EINNAHME", kategorie: "MIETE", betrag: "850", datum: "2026-11-30" });
    // Paket „abgleich“: derselbe Zahler zweimal im selben Monat → nicht eindeutig, also nur Vorschlag
    const zweite = zeile("03.12.2026", "Erika Beispiel", "Miete + Nebenkosten", "850,00", IBAN_MIETER);
    const e = await importiere(editor, MIETE, zweite);
    expect(e.zahlen).toMatchObject({ gebucht: 0, verknuepft: 0, pruefung: 2 });
    const [u] = await listeKontoVorschlaege(editor);
    expect(u.vorschlag.gruende[0].code).toBe("schon_gebucht_monat");
    expect(u.vorschlag.befund).toBe("monat");
    expect(u.vorschlag.vorhandene).toHaveLength(1);
    await verknuepfeKontoumsatz(editor, u.id, {});
    expect(await db.buchung.count()).toBe(1);
    const nach = await db.kontoumsatz.findUniqueOrThrow({ where: { id: u.id } });
    expect(nach).toMatchObject({ status: "VERKNUEPFT", gegenseite: null, verwendungszweck: null, ibanHash: null, ibanMaske: null, buchungIds: u.vorschlag.vorhandene });
    await expect(verknuepfeKontoumsatz(editor, u.id, {})).rejects.toBeInstanceOf(RegelFehler);
  });

  it("Hausgeld bestätigen und merken; Rücklage als vorläufige Zuführung; nächster Monat sicher", async () => {
    const b = await bestand();
    await importiere(editor, HAUSGELD_OKT);
    const [u] = await listeKontoVorschlaege(editor);
    expect(u.vorschlag).toMatchObject({ art: "HAUSGELD", sicher: false, ziel: { wohnungId: b.wohnungA.id, ruecklageCent: 20344 } });
    const r = await bestaetigeKontoVorschlag(editor, u.id, { merken: true });
    expect(r.gemerkt).toBe(true);
    const nach = await db.kontoumsatz.findUniqueOrThrow({ where: { id: u.id } });
    expect(nach).toMatchObject({ status: "GEBUCHT", automatisch: false, gegenseite: null, verwendungszweck: null, ibanHash: null, wohnungId: b.wohnungA.id, ruecklageCent: 20344 });
    expect(JSON.stringify(nach.vorschlag)).not.toContain("3310000001");
    const e = await importiere(editor, HAUSGELD_NOV);
    expect(e.zahlen.gebucht).toBe(1);
    expect((await ruecklageAusKontoauszug([b.wohnungA.id], 2026)).get(b.wohnungA.id)).toEqual({ cent: 40688, zahlungen: 2 });
    // Buchung gelöscht → zählt nicht mehr
    const hausgeld = await db.buchung.findFirstOrThrow({ where: { kategorie: "HAUSGELD", datum: new Date("2026-10-15") } });
    await db.buchung.delete({ where: { id: hausgeld.id } });
    expect((await ruecklageAusKontoauszug([b.wohnungA.id], 2026)).get(b.wohnungA.id)).toEqual({ cent: 20344, zahlungen: 1 });
  });

  it("unbekannte IBAN bestätigen und merken → beim nächsten Mal sicher; andere Zuordnung wählen", async () => {
    const b = await bestand();
    await importiere(editor, FREMD);
    const [u] = await listeKontoVorschlaege(editor);
    await bestaetigeKontoVorschlag(editor, u.id, { merken: true });
    const zuordnungen = await listeKontoZuordnungen(editor);
    expect(zuordnungen.filter((z) => z.art === "MIETVERHAELTNIS").map((z) => z.ibanMaske).sort()).toEqual(["DE…1393", "DE…2051"]);
    expect(JSON.stringify(zuordnungen)).not.toMatch(/ibanHash|DE02200505501015871393/);
    const e = await importiere(editor, zeile("01.12.2026", "Paul Zahler", "Musterstr. 2", "850,00", IBAN_FREMD));
    expect(e.zahlen.gebucht).toBe(1);

    // andere Zuordnung: Habenzins als freie Buchung am Objekt (Kategorie Sonstige)
    await importiere(editor, ZINS);
    const [z] = await listeKontoVorschlaege(editor);
    await expect(bestaetigeKontoVorschlag(editor, z.id, {})).rejects.toBeInstanceOf(RegelFehler);
    await bestaetigeKontoVorschlag(editor, z.id, { zuordnung: { art: "BUCHUNG", wohnobjektId: b.objekt.id, kategorie: "SONSTIGE" } });
    expect(await db.buchung.count({ where: { kategorie: "SONSTIGE", wohnobjektId: b.objekt.id, betragCent: 847 } })).toBe(1);
  });

  it("nicht buchen mit Regel: nur Fingerabdruck bleibt; künftige Umsätze übergangen; Regel löschbar", async () => {
    await bestand();
    await importiere(editor, ZINS);
    const [u] = await listeKontoVorschlaege(editor);
    await uebergeheKontoumsatz(editor, u.id, { regel: "STICHWORT", stichwort: "Habenzins" });
    const nach = await db.kontoumsatz.findUniqueOrThrow({ where: { id: u.id } });
    expect(nach).toMatchObject({ status: "UEBERGANGEN", gegenseite: null, verwendungszweck: null, ibanHash: null, vorschlag: null, buchungIds: [] });
    const e = await importiere(editor, zeile("31.12.2026", "Musterbank", "Habenzins", "9,12"));
    expect(e.zahlen).toMatchObject({ uebergangen: 1, pruefung: 0 });
    const regeln = await listeKontoRegeln(editor);
    expect(regeln.map((r) => r.anzeige)).toEqual(["Stichwort „Habenzins“"]);
    await loescheKontoRegel(editor, regeln[0].id);
    expect(await listeKontoRegeln(editor)).toEqual([]);
  });

  it("automatische Buchung zurücknehmen: Buchungen gelöscht, Umsatz wieder in der Prüfliste, Restschuld auf den Stand davor", async () => {
    const b = await bestand();
    const e = await importiere(editor, RATE_NOV);
    const imp = await holeKontoimport(editor, e.importId);
    expect(imp.automatisch).toHaveLength(1);
    // Zurücknehmen löscht Buchungen: ab Bearbeiter und nur in der Web-Oberfläche – kein Key, auch kein Schreib-Key
    await expect(nimmKontoumsatzZurueck(akteur("VIEWER", "key"), imp.automatisch[0].id)).rejects.toBeInstanceOf(VerbotenFehler);
    expect((await db.darlehen.findUniqueOrThrow({ where: { id: b.dl.id } })).restschuldCent).toBe(7914995);
    await expect(nimmKontoumsatzZurueck(akteur("EDITOR", "key"), imp.automatisch[0].id)).rejects.toBeInstanceOf(VerbotenFehler);
    const r = await nimmKontoumsatzZurueck(editor, imp.automatisch[0].id);
    expect(r.hinweise[0]).toMatch(/Restschuld auf 80\.000,00/);
    expect(await db.buchung.count()).toBe(0);
    const d = await db.darlehen.findUniqueOrThrow({ where: { id: b.dl.id } });
    expect([d.restschuldCent, d.restschuldStand?.toISOString().slice(0, 10)]).toEqual([8000000, "2026-01-01"]);
    const [u] = await listeKontoVorschlaege(editor);
    expect(u.vorschlag.gruende[0].code).toBe("zurueckgenommen");
    // erneut buchen geht (gesammelt)
    const erg = await bestaetigeKontoVorschlaege(editor, [u.id], false);
    expect(erg).toEqual([{ id: u.id, ok: true }]);
    expect(await db.buchung.count()).toBe(2);
  });

  it("Wartung: offene Vorschläge nach 90 Tagen ohne Inhalt; Zuordnungen gelöschter Ziele entfernt", async () => {
    await bestand();
    await importiere(editor, ZINS, FREMD);
    await db.kontoumsatz.updateMany({ data: { erstelltAm: new Date(Date.now() - 91 * 24 * 3600 * 1000) } });
    const w = await raeumeKontoabgleichAuf();
    expect(w.gekuerzt).toBe(2);
    const alle = await db.kontoumsatz.findMany();
    for (const u of alle) {
      expect(u).toMatchObject({ status: "OFFEN", gegenseite: null, verwendungszweck: null, ibanHash: null, ibanMaske: null });
      expect((u.vorschlag as { gruende: { code: string }[] }).gruende).toEqual([{ code: "inhalt_geloescht" }]);
    }
    const z = await db.kontoZuordnung.findFirstOrThrow({ where: { art: "DARLEHEN" } });
    await db.kontoZuordnung.update({ where: { id: z.id }, data: { darlehenId: "weg" } });
    expect((await raeumeKontoabgleichAuf()).verwaist).toBeGreaterThanOrEqual(1);
  });

  it("Rechte: Leser darf nicht einlesen; Umsätze anderer Personen gibt es nicht; Zuordnung löschen", async () => {
    await bestand();
    await expect(importiereKontoauszug(viewer, { dateiname: "x.csv", inhalt: datei(MIETE) })).rejects.toBeInstanceOf(VerbotenFehler);
    await importiere(editor, ZINS);
    const [u] = await listeKontoVorschlaege(editor);
    expect(await listeKontoVorschlaege(admin)).toEqual([]);
    await expect(bestaetigeKontoVorschlag(admin, u.id, {})).rejects.toBeInstanceOf(NichtGefundenFehler);
    await expect(uebergeheKontoumsatz(admin, u.id, {})).rejects.toBeInstanceOf(NichtGefundenFehler);
    const [z] = await listeKontoZuordnungen(editor);
    await loescheKontoZuordnung(editor, z.id);
    await expect(loescheKontoZuordnung(editor, z.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
  });

  it("unbekannte Spalten: Zuordnung von Hand wird als Profil gemerkt", async () => {
    const inhalt = new TextEncoder().encode("Tag;Text;Summe\n01.12.2026;Habenzins;8,47\n");
    const e = await importiereKontoauszug(editor, { dateiname: "x.csv", inhalt });
    expect(e.art).toBe("spalten");
    const e2 = await importiereKontoauszug(editor, { dateiname: "x.csv", inhalt, zuordnung: { buchungsdatum: 0, zweck: 1, betrag: 2 } });
    expect(e2.art).toBe("ok");
    const e3 = await importiereKontoauszug(editor, { dateiname: "x.csv", inhalt: new TextEncoder().encode("Tag;Text;Summe\n02.12.2026;Habenzins;1,00\n") });
    expect(e3.art).toBe("ok");
  });

  it("Kaution: Eingang bekannter IBAN mit offener Rate → Kautionsbewegung (keine Buchung), zurücknehmen löscht sie; Weiterleitung nie gebucht", async () => {
    const b = await bestand();
    await db.mietverhaeltnis.update({ where: { id: b.mvA.id }, data: { kautionCent: 255000 } });
    const e = await importiere(
      editor,
      zeile("05.12.2026", "Erika Beispiel", "Kaution 1. Rate", "850,00", IBAN_MIETER),
      zeile("06.12.2026", "Max Inhaber", "Kaution Beispiel Weiterleitung", "-850,00", IBAN_FREMD),
    );
    expect(e.zahlen).toMatchObject({ gebucht: 1, pruefung: 1 });
    expect(await db.buchung.count()).toBe(0);
    const bew = await db.kautionsbewegung.findMany({ where: { mietverhaeltnisId: b.mvA.id } });
    expect(bew.map((x) => [x.art, x.betragCent])).toEqual([["EINZAHLUNG", 85000]]);
    const [weiter] = await listeKontoVorschlaege(editor);
    expect(weiter.vorschlag.art).toBe("KAUTION_WEITERLEITUNG");
    await expect(bestaetigeKontoVorschlag(editor, weiter.id, {})).rejects.toBeInstanceOf(RegelFehler);
    const imp = await holeKontoimport(editor, e.importId);
    await nimmKontoumsatzZurueck(editor, imp.automatisch[0].id);
    expect(await db.kautionsbewegung.count({ where: { mietverhaeltnisId: b.mvA.id } })).toBe(0);
    expect(await db.auditLog.count({ where: { objektArt: "Kautionsbewegung", aktion: "loeschen" } })).toBe(1);
  });
});
