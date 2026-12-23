// Paket „konto3“ (Datenbank): Zurücknehmen bestätigter Umsätze je Sonderfall (Miete, Miete mit Nachzahlung,
// verknüpft, Aufteilung, Kaution, Darlehen mit Restschuld, geänderte Buchung, gemerkte Zuordnung, Ablehnungen),
// gemeinsame Grundsteuer-Lastschrift erkennen (eindeutig, mehrdeutig, ohne Anhaltspunkt, über der Obergrenze) und der
// entschärfte Jahresbetrag-Schutz bei aufgeteilten Grundsteuer-Zeilen.

import { describe, expect, it } from "vitest";
import { NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { legeBuchungAn } from "./buchungen";
import { legeDarlehenAn } from "./darlehen";
import { finanzBestand, testDokument } from "./finanz-test-hilfe";
import { legeGrundsteuerAn } from "./grundsteuer";
import { importiereKontoauszug } from "./kontoabgleich";
import { pruefeKontoAufteilung, teileKontoumsatzAuf } from "./kontoabgleich-aufteilen";
import { bestaetigeKontoVorschlag, listeKontoVorschlaege, uebergeheKontoumsatz, verknuepfeKontoumsatz } from "./kontoabgleich-pruefliste";
import { fuehreRestschuldOhneBuchungNach } from "./kontoabgleich-restschuld";
import { legeKontoZuordnungAn } from "./kontoabgleich-zuordnungen";
import { MELDUNG_RESTSCHULD_PRUEFEN, MELDUNG_UNKLAR, nimmKontoumsatzZurueck, planeKontoumsatzZuruecknehmen } from "./kontoabgleich-zuruecknehmen";
import { mietkontenKurz } from "./mietkonto";
import { admin, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeWohnungAn } from "./wohnungen";

const KOPF = "Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN";
const IBAN_BANK = "DE02300209000106531065";
const IBAN_ZAHLER = "DE02200505501015871393";
const GEMEINDE = "DE02370502990000684712";
const datei = (...z: string[]) => new TextEncoder().encode([KOPF, ...z].join("\n") + "\n");
async function importiere(...z: string[]) {
  const e = await importiereKontoauszug(editor, { dateiname: "k.csv", inhalt: datei(...z) });
  if (e.art !== "ok") throw new Error(e.art);
  return e;
}
async function einzigerOffener() {
  const liste = await listeKontoVorschlaege(editor);
  expect(liste).toHaveLength(1);
  return liste[0];
}
const saldo = async (mvId: string) => (await mietkontenKurz(editor, [mvId])).get(mvId)!.saldoCent;
const status = async (id: string) => (await db.kontoumsatz.findUniqueOrThrow({ where: { id } })).status;

describe.skipIf(!hatTestDatenbank)("Paket „konto3“: Zurücknehmen (Datenbank)", () => {
  mitLeererDatenbank();

  it("Mietzahlung von Hand bestätigt: Buchung gelöscht, Mietkonto wie vorher, Umsatz offen; Rechte wie Bestätigen", async () => {
    const b = await finanzBestand(editor);
    const vorher = await saldo(b.mvA.id);
    await importiere(`01.12.2026;Paul Zahler;Musterstr. 2;850,00;${IBAN_ZAHLER}`);
    const u = await einzigerOffener();
    await bestaetigeKontoVorschlag(editor, u.id, { zuordnung: { art: "MIETE", mietverhaeltnisId: b.mvA.id } });
    expect(await db.buchung.count()).toBe(1);
    expect(await saldo(b.mvA.id)).toBe(vorher + 85_000);
    await expect(nimmKontoumsatzZurueck(viewer, u.id)).rejects.toBeInstanceOf(VerbotenFehler);
    await expect(nimmKontoumsatzZurueck(admin, u.id)).rejects.toBeInstanceOf(NichtGefundenFehler);
    const plan = await planeKontoumsatzZuruecknehmen(editor, u.id);
    expect([plan.loeschen.length, plan.loesen.length, plan.bestaetigen]).toEqual([1, 0, false]);
    const r = await nimmKontoumsatzZurueck(editor, u.id);
    expect(r).toMatchObject({ geloescht: 1, geloest: 0 });
    expect(await db.buchung.count()).toBe(0);
    expect(await saldo(b.mvA.id)).toBe(vorher);
    expect(await status(u.id)).toBe("OFFEN");
    const [offen] = await listeKontoVorschlaege(editor);
    expect(offen.vorschlag).toMatchObject({ art: "MIETE", sicher: false, ziel: { mietverhaeltnisId: b.mvA.id } });
    expect(offen.vorschlag.gruende[0].code).toBe("zurueckgenommen");
    // ein zweites Mal geht nicht
    await expect(nimmKontoumsatzZurueck(editor, u.id)).rejects.toBeInstanceOf(RegelFehler);
  });

  it("Miete mit Nachzahlung: beide Buchungen gelöscht (Miete und Nebenkostenabrechnung)", async () => {
    const b = await finanzBestand(editor);
    await importiere(`01.12.2026;Paul Zahler;Musterstr. 2;1.000,00;${IBAN_ZAHLER}`);
    const u = await einzigerOffener();
    await bestaetigeKontoVorschlag(editor, u.id, { zuordnung: { art: "MIETE_MIT_NACHZAHLUNG", mietverhaeltnisId: b.mvA.id, nachzahlung: "150" } });
    expect((await db.buchung.findMany()).map((x) => x.kategorie).sort()).toEqual(["MIETE", "NEBENKOSTEN_ABRECHNUNG"]);
    expect(await nimmKontoumsatzZurueck(editor, u.id)).toMatchObject({ geloescht: 2 });
    expect(await db.buchung.count()).toBe(0);
  });

  it("verknüpft: vorher vorhandene Buchung bleibt und ist wieder frei (Vorschlag „verknüpfen“)", async () => {
    const b = await finanzBestand(editor);
    const hand = await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, art: "AUSGABE", kategorie: "HAUSGELD", betrag: "310", datum: "2026-11-01" });
    await legeKontoZuordnungAn(editor, { art: "HAUSGELD", wohnungId: b.wohnungA.id, schluessel: "33.40000001", iban: IBAN_ZAHLER, betrag: "310" });
    await importiere(`15.11.2026;WEG Nordlicht;33.40000001-11.26 Hausgeld 240,00 Ruecklage 70,00;-310,00;${IBAN_ZAHLER}`);
    const u = await einzigerOffener();
    expect(u.vorschlag).toMatchObject({ befund: "monat", vorhandene: [hand.id] });
    await verknuepfeKontoumsatz(editor, u.id, {});
    expect(await status(u.id)).toBe("VERKNUEPFT");
    const plan = await planeKontoumsatzZuruecknehmen(editor, u.id);
    expect([plan.loeschen.length, plan.loesen.map((x) => x.id)]).toEqual([0, [hand.id]]);
    expect(await nimmKontoumsatzZurueck(editor, u.id)).toMatchObject({ geloescht: 0, geloest: 1 });
    expect(await db.buchung.findUnique({ where: { id: hand.id } })).not.toBeNull();
    const [offen] = await listeKontoVorschlaege(editor);
    expect(offen.vorschlag).toMatchObject({ befund: "monat", vorhandene: [hand.id] });
  });

  it("Aufteilung von Hand mit einer verknüpften Zeile: nur die neue Buchung gelöscht", async () => {
    const b = await finanzBestand(editor);
    const hand = await legeBuchungAn(editor, { wohnungId: b.wohnungB.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "50", datum: "2026-03-02" });
    await importiere(`05.03.2026;Versicherung AG;Beitrag;-100,00;${IBAN_ZAHLER}`);
    const u = await einzigerOffener();
    await teileKontoumsatzAuf(editor, u.id, {
      kategorie: "VERSICHERUNG",
      zeilen: [
        { wohnungId: b.wohnungA.id, betrag: "50" },
        { wohnungId: b.wohnungB.id, betrag: "50", entscheidung: "verknuepfen" },
      ],
    });
    expect(await db.buchung.count()).toBe(2);
    expect(await nimmKontoumsatzZurueck(editor, u.id)).toMatchObject({ geloescht: 1, geloest: 1 });
    expect((await db.buchung.findMany()).map((x) => x.id)).toEqual([hand.id]);
    const [offen] = await listeKontoVorschlaege(editor);
    expect(offen.vorschlag.art).toBe("AUFTEILUNG");
    expect(offen.ziele.zeilen?.map((z) => z.befund ?? null)).toEqual([null, "monat"]);
  });

  it("Kaution von Hand bestätigt: Kautionsbewegung gelöscht; geändert → nur mit Bestätigung", async () => {
    const b = await finanzBestand(editor);
    await importiere(`05.12.2026;Paul Zahler;Kaution;850,00;${IBAN_ZAHLER}`, `06.12.2026;Paul Zahler;Kaution Rest;850,00;${IBAN_ZAHLER}`);
    const [u1, u2] = await listeKontoVorschlaege(editor);
    for (const u of [u1, u2]) await bestaetigeKontoVorschlag(editor, u.id, { zuordnung: { art: "KAUTION", mietverhaeltnisId: b.mvA.id } });
    expect(await db.kautionsbewegung.count()).toBe(2);
    expect(await nimmKontoumsatzZurueck(editor, u1.id)).toMatchObject({ geloescht: 0 });
    expect(await db.kautionsbewegung.count()).toBe(1);
    await db.kautionsbewegung.updateMany({ data: { version: 2 } });
    await expect(nimmKontoumsatzZurueck(editor, u2.id)).rejects.toThrow(/Kautionsbewegung/);
    await nimmKontoumsatzZurueck(editor, u2.id, { bestaetigt: true });
    expect(await db.kautionsbewegung.count()).toBe(0);
  });

  it("Darlehen verknüpft mit Restschuld: zurück auf den Stand davor; von Hand geändert → „bitte prüfen“; nur Restschuld nachgeführt", async () => {
    const b = await finanzBestand(editor);
    const dl = await legeDarlehenAn(editor, { wohnungId: b.wohnungA.id, bank: "Musterbank", darlehensnummer: "DL-4471-0815", betrag: "180.000", restschuld: "132.450", restschuldStand: "2026-06-30" });
    await legeKontoZuordnungAn(editor, { art: "DARLEHEN", darlehenId: dl.id, iban: IBAN_BANK });
    const jahr = await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, art: "AUSGABE", kategorie: "DARLEHENSZINSEN", betrag: "2.468,12", datum: "2026-12-30", beschreibung: "Zinsen laut Jahreskontoauszug" });
    const rate = (d: string, saldo: string) => `${d};Musterbank;Darl-Leist. DL-4471-0815 Saldo: ${saldo} Tilg.: 518,60 Zins/Entg: 201,40;-720,00;${IBAN_BANK}`;
    await importiere(rate("30.10.2026", "132.450,00"), rate("30.11.2026", "131.931,40"));
    const [okt, nov] = await listeKontoVorschlaege(editor);
    const stand = async () => {
      const d = await db.darlehen.findUniqueOrThrow({ where: { id: dl.id } });
      return [d.restschuldCent, d.restschuldStand?.toISOString().slice(0, 10)];
    };
    await verknuepfeKontoumsatz(editor, nov.id, {});
    expect(await stand()).toEqual([13_193_140, "2026-11-30"]);
    expect((await planeKontoumsatzZuruecknehmen(editor, nov.id)).restschuld).toEqual({ art: "zuruecksetzen", cent: 13_245_000, stand: "2026-06-30" });
    const r = await nimmKontoumsatzZurueck(editor, nov.id);
    expect(r).toMatchObject({ geloescht: 0, geloest: 1 });
    expect(r.hinweise[0]).toMatch(/zurückgesetzt/);
    expect(await stand()).toEqual([13_245_000, "2026-06-30"]);
    expect(await db.buchung.findUnique({ where: { id: jahr.id } })).not.toBeNull();

    // nur Restschuld nachgeführt, danach von Hand geändert → Hinweis, nichts geraten
    await fuehreRestschuldOhneBuchungNach(editor, okt.id);
    expect(await stand()).toEqual([13_245_000, "2026-10-30"]);
    await db.darlehen.update({ where: { id: dl.id }, data: { restschuldCent: 13_000_000 } });
    const r2 = await nimmKontoumsatzZurueck(editor, okt.id);
    expect(r2.hinweise).toEqual([MELDUNG_RESTSCHULD_PRUEFEN]);
    expect(await stand()).toEqual([13_000_000, "2026-10-30"]);
    expect(await status(okt.id)).toBe("OFFEN");

    // älterer Umsatz ohne Vermerk der Restschuld → ebenfalls „bitte prüfen“
    await fuehreRestschuldOhneBuchungNach(editor, okt.id);
    const alt = await db.kontoumsatz.findUniqueOrThrow({ where: { id: okt.id } });
    const v = alt.vorschlag as { ziel: Record<string, unknown> };
    delete v.ziel.restschuld;
    await db.kontoumsatz.update({ where: { id: okt.id }, data: { vorschlag: v as object } });
    expect((await nimmKontoumsatzZurueck(editor, okt.id)).hinweise).toEqual([MELDUNG_RESTSCHULD_PRUEFEN]);
  });

  it("geänderte Buchung (Beleg, bearbeitet) wird nur nach ausdrücklicher Bestätigung gelöscht; die Rückfrage nennt sie", async () => {
    const b = await finanzBestand(editor);
    await importiere(`05.03.2026;Handwerker GmbH;Rechnung 12;-200,00;${IBAN_ZAHLER}`);
    const u = await einzigerOffener();
    const { buchungIds } = await bestaetigeKontoVorschlag(editor, u.id, { zuordnung: { art: "BUCHUNG", wohnungId: b.wohnungA.id, kategorie: "INSTANDHALTUNG" } });
    const dok = await testDokument({ wohnungId: b.wohnungA.id });
    await db.buchung.update({ where: { id: buchungIds[0] }, data: { dokumentId: dok.id, version: 2 } });
    const plan = await planeKontoumsatzZuruecknehmen(editor, u.id);
    expect(plan.bestaetigen).toBe(true);
    expect(plan.loeschen[0].gruende).toEqual(["seitdem geändert", "hat einen Beleg"]);
    await expect(nimmKontoumsatzZurueck(editor, u.id)).rejects.toThrow(/hat einen Beleg/);
    expect(await db.buchung.count()).toBe(1);
    await nimmKontoumsatzZurueck(editor, u.id, { bestaetigt: true });
    expect(await db.buchung.count()).toBe(0);
    expect(await db.auditLog.count({ where: { aktion: "zuruecknehmen", objektId: u.id } })).toBe(1);
  });

  it("beim Bestätigen neu gemerkte Zuordnung: bleibt ohne Haken, wird mit Haken gelöscht", async () => {
    const b = await finanzBestand(editor);
    await legeGrundsteuerAn(editor, { wohnungId: b.wohnungA.id, jahr: "2026", betrag: "169,44", aktenzeichen: "501000000001" });
    await importiere(`16.02.2026;Gemeinde Musterdorf;501000000001/Grundsteuer Rate 2026;-42,36;${GEMEINDE}`, `16.05.2026;Gemeinde Musterdorf;501000000001/Grundsteuer Rate 2026;-42,36;${GEMEINDE}`);
    const [feb, mai] = await listeKontoVorschlaege(editor);
    expect(feb.vorschlag).toMatchObject({ art: "GRUNDSTEUER", ziel: { wohnungId: b.wohnungA.id } });
    await bestaetigeKontoVorschlag(editor, feb.id, { merken: true });
    const z = await db.kontoZuordnung.findFirstOrThrow({ where: { art: "GRUNDSTEUER" } });
    expect((await planeKontoumsatzZuruecknehmen(editor, feb.id)).zuordnung).toEqual({ id: z.id });
    await nimmKontoumsatzZurueck(editor, feb.id);
    expect(await db.kontoZuordnung.count()).toBe(1);
    // dieselbe Zuordnung beim Bestätigen nur aktualisiert → nicht „neu“, kein Angebot
    await bestaetigeKontoVorschlag(editor, mai.id, { merken: true });
    expect((await planeKontoumsatzZuruecknehmen(editor, mai.id)).zuordnung).toBeNull();
    // neu gemerkt und mit Haken zurückgenommen → gelöscht
    await db.kontoZuordnung.deleteMany();
    await importiere(`16.08.2026;Gemeinde Musterdorf;501000000001/Grundsteuer Rate 2026;-42,36;${GEMEINDE}`);
    const aug = (await listeKontoVorschlaege(editor)).find((x) => x.datum.toISOString().startsWith("2026-08"))!;
    await bestaetigeKontoVorschlag(editor, aug.id, { merken: true });
    expect(await db.kontoZuordnung.count()).toBe(1);
    expect(await nimmKontoumsatzZurueck(editor, aug.id, { zuordnungLoeschen: true })).toMatchObject({ zuordnungGeloescht: true });
    expect(await db.kontoZuordnung.count()).toBe(0);
  });

  it("abgelehnt: offener und übergangener Umsatz; ältere Aufteilung ohne Buchungen je Zeile", async () => {
    const b = await finanzBestand(editor);
    await importiere(`05.03.2026;Irgendwer;Text;-10,00;${IBAN_ZAHLER}`, `06.03.2026;Irgendwer;Text 2;-20,00;${IBAN_ZAHLER}`);
    const [u1, u2] = await listeKontoVorschlaege(editor);
    await expect(nimmKontoumsatzZurueck(editor, u1.id)).rejects.toBeInstanceOf(RegelFehler);
    await uebergeheKontoumsatz(editor, u1.id, {});
    await expect(nimmKontoumsatzZurueck(editor, u1.id)).rejects.toBeInstanceOf(RegelFehler);
    await teileKontoumsatzAuf(editor, u2.id, { kategorie: "SONSTIGE", zeilen: [{ wohnungId: b.wohnungA.id, betrag: "10" }, { wohnungId: b.wohnungB.id, betrag: "10" }] });
    const alt = await db.kontoumsatz.findUniqueOrThrow({ where: { id: u2.id } });
    const v = alt.vorschlag as { aufteilung: { zeilen: Record<string, unknown>[] } };
    for (const z of v.aufteilung.zeilen) delete z.buchungIds;
    await db.kontoumsatz.update({ where: { id: u2.id }, data: { vorschlag: v as object } });
    await expect(nimmKontoumsatzZurueck(editor, u2.id)).rejects.toThrow(MELDUNG_UNKLAR);
    expect(await db.buchung.count()).toBe(2);
  });
});

describe.skipIf(!hatTestDatenbank)("Paket „konto3“: gemeinsame Lastschrift erkennen (Datenbank)", () => {
  mitLeererDatenbank();

  it("eindeutig mit Anhaltspunkt; ohne Anhaltspunkt nur auf den Cent; gemerktes Gegenkonto → nicht", async () => {
    const b = await finanzBestand(editor);
    await legeGrundsteuerAn(editor, { wohnungId: b.wohnungA.id, jahr: "2026", betrag: "72,95" });
    await legeGrundsteuerAn(editor, { wohnungId: b.wohnungB.id, jahr: "2026", betrag: "72,97" });
    await importiere(`15.02.2026;Gemeinde Musterdorf;Grundsteuer 2026;-36,47;${GEMEINDE}`, `15.03.2026;Max Muster;Rate;-36,47;${IBAN_ZAHLER}`, `16.03.2026;Max Muster;Rate;-36,48;${IBAN_ZAHLER}`);
    const [feb, mrz1, mrz2] = await listeKontoVorschlaege(editor);
    expect(feb.vorschlag).toMatchObject({ art: "AUFTEILUNG", sicher: false, aufteilung: { erkannt: true, regel: "GRUNDSTEUER" } });
    expect(feb.ziele.zeilen?.map((z) => [z.ort.id, z.betragCent])).toEqual([
      [b.wohnungA.id, 1823],
      [b.wohnungB.id, 1824],
    ]);
    expect(feb.vorschlag.gruende[0]).toMatchObject({ code: "aufteilung_erkannt", wert: "rate", cent: 3647 });
    expect(mrz1.vorschlag.art).not.toBe("AUFTEILUNG");
    expect(mrz2.vorschlag.art).toBe("AUFTEILUNG");
    // gemerktes Kassenzeichen einer anderen Einheit am selben Gemeindekonto schließt nicht aus …
    await legeKontoZuordnungAn(editor, { art: "GRUNDSTEUER", wohnungId: b.wohnungA.id, schluessel: "999999", iban: GEMEINDE });
    await importiere(`15.05.2026;Gemeinde Musterdorf;Grundsteuer 2026;-36,47;${GEMEINDE}`);
    const mai = (await listeKontoVorschlaege(editor)).find((x) => x.datum.toISOString().startsWith("2026-05"))!;
    expect(mai.vorschlag.art).toBe("AUFTEILUNG");
    // … das gemerkte Kassenzeichen im Zweck schon, ebenso das Konto einer Hausverwaltung
    await importiere(`16.05.2026;Gemeinde Musterdorf;999999 Grundsteuer 2026;-36,47;${GEMEINDE}`);
    await legeKontoZuordnungAn(editor, { art: "HAUSGELD", wohnungId: b.wohnungB.id, schluessel: "33.40000009", iban: IBAN_ZAHLER });
    await importiere(`17.05.2026;Max Muster;Rate;-36,48;${IBAN_ZAHLER}`);
    const liste = await listeKontoVorschlaege(editor);
    expect(liste.find((x) => x.datum.toISOString().startsWith("2026-05-16"))!.vorschlag).toMatchObject({ art: "GRUNDSTEUER", ziel: { wohnungId: b.wohnungA.id } });
    expect(liste.find((x) => x.datum.toISOString().startsWith("2026-05-17"))!.vorschlag.art).not.toBe("AUFTEILUNG");
  });

  it("mehrdeutig: Hinweis „mehrere Aufteilungen möglich“, kein Vorschlag; über der Obergrenze kein Versuch", async () => {
    const b = await finanzBestand(editor);
    const c = await legeWohnungAn(editor, b.objekt.id, { bezeichnung: "WE 3" });
    for (const w of [b.wohnungA.id, b.wohnungB.id, c.id]) await legeGrundsteuerAn(editor, { wohnungId: w, jahr: "2026", betrag: "50" });
    await importiere(`15.02.2026;Stadt Musterstadt;Grundsteuer;-25,00;${GEMEINDE}`);
    const [u] = await listeKontoVorschlaege(editor);
    expect(u.vorschlag.art).toBe("GRUNDSTEUER");
    expect(u.vorschlag.gruende.map((g) => g.code)).toContain("aufteilung_mehrdeutig");
    // 13 Einheiten → kein Versuch (auch nicht für ein passendes Paar)
    for (let i = 4; i <= 13; i++) {
      const w = await legeWohnungAn(editor, b.objekt.id, { bezeichnung: `WE ${i}` });
      await legeGrundsteuerAn(editor, { wohnungId: w.id, jahr: "2026", betrag: `${100 + i}` });
    }
    await importiere(`15.03.2026;Stadt Musterstadt;Grundsteuer;-52,25;${GEMEINDE}`);
    const mrz = (await listeKontoVorschlaege(editor)).find((x) => x.datum.toISOString().startsWith("2026-03"))!;
    expect(mrz.vorschlag.art).toBe("GRUNDSTEUER");
    expect(mrz.vorschlag.gruende.map((g) => g.code)).not.toContain("aufteilung_mehrdeutig");
  });
});

describe.skipIf(!hatTestDatenbank)("Paket „konto3“: Jahresbetrag-Schutz bei aufgeteilten Zeilen (Datenbank)", () => {
  mitLeererDatenbank();

  it("Quartalsrate von Hand 46,60 € → kein Befund in der Zeile; echte Jahresbuchung 186,40 € → Befund", async () => {
    const b = await finanzBestand(editor);
    await legeGrundsteuerAn(editor, { wohnungId: b.wohnungA.id, jahr: "2026", betrag: "186,40" });
    await legeGrundsteuerAn(editor, { wohnungId: b.wohnungB.id, jahr: "2026", betrag: "60,88" });
    const hand = await legeBuchungAn(editor, { wohnungId: b.wohnungA.id, art: "AUSGABE", kategorie: "GRUNDSTEUER", betrag: "46,60", datum: "2026-02-15" });
    await importiere(`15.08.2026;Gemeinde Musterdorf;Grundsteuer 2026;-30,44;${GEMEINDE}`);
    const [u] = await listeKontoVorschlaege(editor);
    const zeilen = [
      { wohnungId: b.wohnungA.id, betrag: "15,22" },
      { wohnungId: b.wohnungB.id, betrag: "15,22" },
    ];
    expect((await pruefeKontoAufteilung(editor, u.id, { kategorie: "GRUNDSTEUER", zeilen })).zeilen.map((z) => z.befund)).toEqual([null, null]);
    await db.buchung.update({ where: { id: hand.id }, data: { betragCent: 18_640 } });
    expect((await pruefeKontoAufteilung(editor, u.id, { kategorie: "GRUNDSTEUER", zeilen })).zeilen.map((z) => z.befund)).toEqual(["jahresbetrag", null]);
  });
});
