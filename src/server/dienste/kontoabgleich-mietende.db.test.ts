// Paket „abgleich“, Punkt 3: Miete im letzten Monat eines Mietverhältnisses. Ursache des Fehlers: (1) Ohne bekannte IBAN kamen im
// letzten Monat von A zwei Mietverhältnisse in Frage – A und das ab dem Folgemonat laufende B –, der Umsatz blieb „unbekannt“
// und damit ungeprüft; (2) nach dem Merken der IBAN lief nur der Erkenner neu, nicht „schon gebucht?“: Der Umsatz wurde
// „sicher“ ohne Befund. Dazu die Ränder: erster Monat, Mietende mitten im Monat, Zahlung Ende des Monats, in dem A endet.

import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { legeBuchungAn } from "./buchungen";
import { finanzBestand } from "./finanz-test-hilfe";
import { importiereKontoauszug } from "./kontoabgleich";
import { listeKontoVorschlaege, verknuepfeKontoumsatz } from "./kontoabgleich-pruefliste";
import { legeKontoZuordnungAn } from "./kontoabgleich-zuordnungen";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { editor, hatTestDatenbank, mitLeererDatenbank } from "./test-hilfe";

const IBAN = "DE02200505501015871393";
const KOPF = "Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN";
async function importiere(...z: string[]) {
  const e = await importiereKontoauszug(editor, { dateiname: "k.csv", inhalt: new TextEncoder().encode([KOPF, ...z].join("\n") + "\n") });
  if (e.art !== "ok") throw new Error(e.art);
  return e;
}

/** A bis 31.03.2025 (bzw. `endeA`), B ab 01.04.2025 an derselben Einheit; je Monat Miete 500 € und Vorauszahlung 150 €. */
async function bestand(p: { nameB?: string; endeA?: string; beginnB?: string } = {}) {
  const b = await finanzBestand(editor);
  const mv = (name: string, beginn: string, ende?: string) =>
    legeMietverhaeltnisAn(editor, b.wohnungB.id, { beginn, ...(ende ? { ende } : {}), kaltmiete: "500", nebenkostenVorauszahlung: "150", mieter: [{ name }] });
  const a = await mv("Anna Auszug", "2024-01-01", p.endeA ?? "2025-03-31");
  const n = await mv(p.nameB ?? "Bodo Beispiel", p.beginnB ?? "2025-04-01");
  const buche = async (mvId: string, monate: string[]) => {
    for (const m of monate) {
      await legeBuchungAn(editor, { wohnungId: b.wohnungB.id, mietverhaeltnisId: mvId, art: "EINNAHME", kategorie: "MIETE", betrag: "500", datum: `${m}-01` });
      await legeBuchungAn(editor, { wohnungId: b.wohnungB.id, mietverhaeltnisId: mvId, art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betrag: "150", datum: `${m}-01` });
    }
  };
  await buche(a.id, ["2024-12", "2025-01", "2025-02", "2025-03"]);
  await buche(n.id, ["2025-04", "2025-05"]);
  return { ...b, a, n };
}
const zeile = (d: string, name = "Karl Zahler", betrag = "650,00") => `${d};${name};Miete;${betrag};${IBAN}`;
const VIER = ["02.12.2024", "02.01.2025", "03.02.2025", "03.03.2025"];
const anteilTage = async (id: string) => (await db.kontoumsatzAnteil.findMany({ where: { umsatzId: id }, include: { buchung: true } })).map((a) => `${a.buchung.datum.toISOString().slice(0, 10)} ${a.betragCent}`).sort();

describe.skipIf(!hatTestDatenbank)("Paket „abgleich“: Miete im letzten Monat (Datenbank)", () => {
  mitLeererDatenbank();

  it("unbekannter Zahler: auch der letzte Monat von A gilt als schon gebucht – vor und nach dem Merken der IBAN", async () => {
    const { a } = await bestand();
    const e = await importiere(...VIER.map((d) => zeile(d)));
    // nur über die Höhe der Miete erkannt → nie von selbst verknüpft
    expect(e.zahlen).toMatchObject({ gebucht: 0, verknuepft: 0, pruefung: 4 });
    const pruefe = async (anzahl: number) => {
      const liste = await listeKontoVorschlaege(editor);
      expect(liste).toHaveLength(anzahl);
      for (const u of liste) {
        expect(u.vorschlag, u.datum.toISOString()).toMatchObject({ art: "MIETE", sicher: false, befund: "monat", ziel: { mietverhaeltnisId: a.id } });
        expect(u.ziele.vorhandene.map((x) => x.datum.toISOString().slice(0, 7))).toEqual([u.datum.toISOString().slice(0, 7), u.datum.toISOString().slice(0, 7)]);
      }
      return liste;
    };
    const [erster] = await pruefe(4);
    await verknuepfeKontoumsatz(editor, erster.id, { merken: true });
    // neu bewertet mit bekannter IBAN: früher war der März jetzt „sicher“ ohne Befund
    await pruefe(3);
    expect(await db.buchung.count()).toBe(12);
  });

  it("bekannte IBAN: alle vier Monate werden beim Einlesen verknüpft, auch der letzte", async () => {
    const { a } = await bestand();
    await legeKontoZuordnungAn(editor, { art: "MIETVERHAELTNIS", mietverhaeltnisId: a.id, iban: IBAN });
    const e = await importiere(...VIER.map((d) => zeile(d)));
    expect(e.zahlen).toMatchObject({ gebucht: 0, verknuepft: 4, pruefung: 0 });
    const maerz = await db.kontoumsatz.findFirstOrThrow({ where: { datum: new Date("2025-03-03") } });
    expect(await anteilTage(maerz.id)).toEqual(["2025-03-01 15000", "2025-03-01 50000"]);
  });

  it("derselbe Mieter mit neuem Vertrag (zwei passende Namen): der Monat der Zahlung entscheidet", async () => {
    const { a, n } = await bestand({ nameB: "Anna Auszug" });
    const e = await importiere(zeile("03.03.2025", "Anna Auszug"), zeile("01.04.2025", "Anna Auszug"));
    expect(e.zahlen).toMatchObject({ verknuepft: 2, pruefung: 0 });
    const ziele = (await db.kontoumsatz.findMany({ orderBy: { datum: "asc" } })).map((u) => (u.vorschlag as { ziel: { mietverhaeltnisId: string } }).ziel.mietverhaeltnisId);
    expect(ziele).toEqual([a.id, n.id]);
  });

  it("Zahlung am 30.03.: A endet, der Folgemonat zählt für A nicht – sie gehört zum März; B zahlt am 30.03. für April", async () => {
    await bestand();
    const e = await importiere(zeile("30.03.2025", "Anna Auszug"), zeile("30.03.2025", "Bodo Beispiel").replace(IBAN, "DE02120300000000202051"));
    expect(e.zahlen).toMatchObject({ gebucht: 0, verknuepft: 2 });
    const [x, y] = await db.kontoumsatz.findMany({ orderBy: { erstelltAm: "asc" } });
    expect(await anteilTage(x.id)).toEqual(["2025-03-01 15000", "2025-03-01 50000"]);
    expect(await anteilTage(y.id)).toEqual(["2025-04-01 15000", "2025-04-01 50000"]);
  });

  it("Mietende mitten im Monat: anteilige Miete schon gebucht → erkannt, nie sicher", async () => {
    const b = await finanzBestand(editor);
    const a = await legeMietverhaeltnisAn(editor, b.wohnungB.id, { beginn: "2024-01-01", ende: "2025-03-15", kaltmiete: "500", nebenkostenVorauszahlung: "150", mieter: [{ name: "Anna Auszug" }] });
    await legeMietverhaeltnisAn(editor, b.wohnungB.id, { beginn: "2025-03-16", kaltmiete: "500", nebenkostenVorauszahlung: "150", mieter: [{ name: "Bodo Beispiel" }] });
    await legeBuchungAn(editor, { wohnungId: b.wohnungB.id, mietverhaeltnisId: a.id, art: "EINNAHME", kategorie: "MIETE", betrag: "241,94", datum: "2025-03-01" });
    await legeBuchungAn(editor, { wohnungId: b.wohnungB.id, mietverhaeltnisId: a.id, art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betrag: "72,58", datum: "2025-03-01" });
    await legeKontoZuordnungAn(editor, { art: "MIETVERHAELTNIS", mietverhaeltnisId: a.id, iban: IBAN });
    // genau die anteilige Miete → verknüpft; die volle Monatsmiete → Befund „monat“
    expect((await importiere(zeile("04.03.2025", "Anna Auszug", "314,52"))).zahlen).toMatchObject({ gebucht: 0, verknuepft: 1 });
    await db.kontoumsatz.deleteMany();
    expect((await importiere(zeile("05.03.2025", "Anna Auszug"))).zahlen).toMatchObject({ gebucht: 0, verknuepft: 0, pruefung: 1 });
    const [u] = await listeKontoVorschlaege(editor);
    expect(u.vorschlag).toMatchObject({ art: "MIETE", sicher: false });
    expect(u.vorschlag.befund).toBeTruthy();
  });

  it("erster Monat von B: Zahlung am 01.04. findet die Buchungen von B, nicht die von A", async () => {
    const { n } = await bestand();
    await legeKontoZuordnungAn(editor, { art: "MIETVERHAELTNIS", mietverhaeltnisId: n.id, iban: IBAN });
    const e = await importiere(zeile("01.04.2025", "Bodo Beispiel"));
    expect(e.zahlen).toMatchObject({ gebucht: 0, verknuepft: 1 });
    const u = await db.kontoumsatz.findFirstOrThrow();
    expect(await anteilTage(u.id)).toEqual(["2025-04-01 15000", "2025-04-01 50000"]);
  });
});
