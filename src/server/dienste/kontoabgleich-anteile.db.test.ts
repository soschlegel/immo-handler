// Paket „abgleich“ (Datenbank): eindeutige Mieten und ihre Gegenbeispiele, Jahresbuchungen mit mehreren Umsätzen und Rest,
// Buchungen von Hand wählen, gleicher Betrag in anderer Kategorie, Neuberechnen, Zuordnungen ohne Umsatz, Zurücknehmen, Rechte.

import { describe, expect, it } from "vitest";
import { anteilVorschlag } from "@/lib/kontoabgleich/anteile";
import { RegelFehler, ZugriffsFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { kontoabgleichNeu } from "@/server/jobs/arten/kontoabgleich";
import { kontoStandFuer } from "@/server/kontoabgleich/anteile";
import { JOB_KONTOABGLEICH_NEU } from "@/server/kontoabgleich/neu-bewerten";
import { ruecklageAusKontoauszug } from "@/server/kontoabgleich/ruecklage";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { aendereBuchung, legeBuchungAn } from "./buchungen";
import { aendereDarlehen, legeDarlehenAn } from "./darlehen";
import { finanzBestand } from "./finanz-test-hilfe";
import { legeGrundsteuerAn } from "./grundsteuer";
import { importiereKontoauszug } from "./kontoabgleich";
import { teileKontoumsatzAuf, pruefeKontoAufteilung } from "./kontoabgleich-aufteilen";
import { berechneKontoVorschlaegeNeu } from "./kontoabgleich-neu-berechnen";
import { bestaetigeKontoVorschlag, listeKontoVorschlaege, verknuepfeKontoumsatz } from "./kontoabgleich-pruefliste";
import { waehlbareBuchungen } from "./kontoabgleich-verknuepfen";
import { nimmKontoumsatzZurueck } from "./kontoabgleich-zuruecknehmen";
import { legeKontoZuordnungAn, listeKontoZuordnungen } from "./kontoabgleich-zuordnungen";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { bauePruefbestand } from "./sicht-test-hilfe";
import { editor, hatTestDatenbank, mitLeererDatenbank } from "./test-hilfe";
import type { Akteur } from "@/server/access/regeln";

const KOPF = "Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN";
const IBAN_MIETER = "DE02120300000000202051";
const IBAN_BANK = "DE02300209000106531065";
const GEMEINDE = "DE02370502990000684712";
const IBAN_FIRMA = "DE02200505501015871393";
async function importiere(a: Akteur, ...z: string[]) {
  const e = await importiereKontoauszug(a, { dateiname: "k.csv", inhalt: new TextEncoder().encode([KOPF, ...z].join("\n") + "\n") });
  if (e.art !== "ok") throw new Error(e.art);
  return e;
}
const offene = () => listeKontoVorschlaege(editor);
async function verknuepfeWieAngezeigt(id: string) {
  const u = (await offene()).find((x) => x.id === id)!;
  const plan = anteilVorschlag(u.betragCent, u.vorschlag, u.ziele.vorhandene);
  return verknuepfeKontoumsatz(editor, id, { buchungen: plan.anteile.map((a) => ({ buchungId: a.buchungId, betragCent: a.cent })) });
}
const rest = async (id: string) => {
  const b = await db.buchung.findUniqueOrThrow({ where: { id }, select: { id: true, betragCent: true } });
  return (await kontoStandFuer([b])).get(id)?.restCent ?? b.betragCent;
};
type Buchung = { wohnungId?: string; wohnobjektId?: string; art?: string; kategorie: string; betrag: string; datum: string; beschreibung?: string; mietverhaeltnisId?: string };
const buche = (b: Buchung) => legeBuchungAn(editor, { art: "AUSGABE", ...b });

describe.skipIf(!hatTestDatenbank)("Paket „abgleich“: eindeutige Mieten (Datenbank)", () => {
  mitLeererDatenbank();

  async function miete() {
    const b = await finanzBestand(editor);
    const mv = await legeMietverhaeltnisAn(editor, b.wohnungB.id, { beginn: "2024-01-01", kaltmiete: "430", nebenkostenVorauszahlung: "180", mieter: [{ name: "Mia Musterfrau" }] });
    await legeKontoZuordnungAn(editor, { art: "MIETVERHAELTNIS", mietverhaeltnisId: mv.id, iban: IBAN_MIETER });
    const ein = (kategorie: string, betrag: string, datum: string) => buche({ wohnungId: b.wohnungB.id, mietverhaeltnisId: mv.id, art: "EINNAHME", kategorie, betrag, datum });
    return { ...b, mv, ein };
  }
  const zahlung = (d: string, betrag = "610,00") => `${d};Mia Musterfrau;Miete;${betrag};${IBAN_MIETER}`;

  it("610,00 € am 02.12. ← 430,00 € + 180,00 € am 01.12.: verknüpft, sichtbar, zurücknehmbar", async () => {
    const m = await miete();
    const x = await m.ein("MIETE", "430", "2025-12-01");
    const y = await m.ein("NEBENKOSTEN_VORAUSZAHLUNG", "180", "2025-12-01");
    const e = await importiere(editor, zahlung("02.12.2025"));
    expect(e.zahlen).toMatchObject({ gebucht: 0, verknuepft: 1, pruefung: 0 });
    expect(e.verknuepft[0].buchungIds.sort()).toEqual([x.id, y.id].sort());
    const u = await db.kontoumsatz.findFirstOrThrow({ include: { anteile: true } });
    expect(u).toMatchObject({ status: "VERKNUEPFT", automatisch: true, gegenseite: null, verwendungszweck: null, ibanHash: null });
    expect([await rest(x.id), await rest(y.id)]).toEqual([0, 0]);
    expect(await db.auditLog.count({ where: { objektArt: "Kontoumsatz", aktion: "verknuepfen" } })).toBe(1);
    const r = await nimmKontoumsatzZurueck(editor, u.id);
    expect(r).toMatchObject({ geloescht: 0, geloest: 2 });
    expect([await rest(x.id), await rest(y.id)]).toEqual([43_000, 18_000]);
    const [o] = await offene();
    // wieder offen mit Befund; wer zurückgenommen hat, bekommt ihn nicht erneut als „eindeutig“ angeboten
    expect(o.vorschlag).toMatchObject({ befund: "monat", sicher: false });
    expect(o.vorschlag.eindeutig).toBeUndefined();
    expect(o.vorschlag.gruende[0].code).toBe("zurueckgenommen");
  });

  it("zwei mögliche Treffer, zwei gleiche Zahlungen, abweichender Betrag, schon verknüpfte Buchungen → nur Vorschlag", async () => {
    const m = await miete();
    await m.ein("MIETE", "430", "2025-10-01");
    await m.ein("NEBENKOSTEN_VORAUSZAHLUNG", "180", "2025-10-01");
    await m.ein("MIETE", "610", "2025-10-03"); // zweite Möglichkeit
    let e = await importiere(editor, zahlung("02.10.2025"));
    expect(e.zahlen).toMatchObject({ gebucht: 0, verknuepft: 0, pruefung: 1 });
    expect((await offene())[0].vorschlag).toMatchObject({ befund: "monat", sicher: false });
    expect((await offene())[0].vorschlag.eindeutig).toBeUndefined();

    // zwei gleiche Zahlungen im selben Monat, nur eine Miete gebucht → beide zur Prüfung
    await m.ein("MIETE", "430", "2025-11-01");
    await m.ein("NEBENKOSTEN_VORAUSZAHLUNG", "180", "2025-11-01");
    e = await importiere(editor, zahlung("03.11.2025"), zahlung("10.11.2025"));
    expect(e.zahlen).toMatchObject({ gebucht: 0, verknuepft: 0, pruefung: 2 });
    const nov = (await offene()).filter((u) => u.datum.getUTCMonth() === 10);
    await verknuepfeWieAngezeigt(nov[0].id);
    // die zweite findet keinen Rest mehr: gilt nicht als gebucht (frühere Monate sind laut Mietkonto offen)
    const zweite = (await offene()).find((u) => u.id === nov[1].id)!;
    expect(zweite.vorschlag.befund).toBeUndefined();
    expect(zweite.ziele.vorhandene).toEqual([]);
    await expect(verknuepfeKontoumsatz(editor, zweite.id, {})).rejects.toBeInstanceOf(RegelFehler);

    // 600,00 € statt 610,00 €
    await m.ein("MIETE", "430", "2025-12-01");
    await m.ein("NEBENKOSTEN_VORAUSZAHLUNG", "180", "2025-12-01");
    e = await importiere(editor, zahlung("02.12.2025", "600,00"));
    expect(e.zahlen).toMatchObject({ gebucht: 0, verknuepft: 0, pruefung: 1 });
  });

  it("Miete mit Nachzahlung in einem Betrag: drei vorhandene Buchungen, auch an verschiedenen Tagen", async () => {
    const m = await miete();
    await m.ein("MIETE", "430", "2025-09-01");
    await m.ein("NEBENKOSTEN_VORAUSZAHLUNG", "180", "2025-09-01");
    await m.ein("NEBENKOSTEN_ABRECHNUNG", "47,26", "2025-09-05");
    const e = await importiere(editor, zahlung("02.09.2025", "657,26"));
    expect(e.zahlen).toMatchObject({ gebucht: 0, verknuepft: 1 });
    expect((await db.kontoumsatzAnteil.findMany()).map((a) => a.betragCent).sort((a, b) => a - b)).toEqual([4_726, 18_000, 43_000]);
  });

  it("neu berechnen verknüpft nichts; „eindeutige verknüpfen“ erst auf ausdrücklichen Wunsch", async () => {
    const m = await miete();
    // zuerst ohne Buchung und mit abweichendem Betrag → offen; dann von Hand gebucht
    await importiere(editor, zahlung("02.12.2025", "605,00"));
    await m.ein("MIETE", "425", "2025-12-01");
    await m.ein("NEBENKOSTEN_VORAUSZAHLUNG", "180", "2025-12-01");
    expect((await offene())[0].vorschlag.eindeutig).toBeUndefined();
    expect(await berechneKontoVorschlaegeNeu(editor)).toEqual({ geprueft: 1, geaendert: 1, eindeutig: 1, verknuepft: [] });
    expect((await offene())[0].vorschlag).toMatchObject({ eindeutig: true, befund: "monat" });
    expect(await db.kontoumsatzAnteil.count()).toBe(0);
    expect(await berechneKontoVorschlaegeNeu(editor)).toMatchObject({ geprueft: 1, geaendert: 0 });
    const r = await berechneKontoVorschlaegeNeu(editor, { eindeutigeVerknuepfen: true });
    expect(r.verknuepft).toHaveLength(1);
    expect(await offene()).toEqual([]);
    expect(await db.buchung.count()).toBe(2);
  });
});

describe.skipIf(!hatTestDatenbank)("Paket „abgleich“: Sammelbuchungen und Rest (Datenbank)", () => {
  mitLeererDatenbank();

  const rate = (d: string, betrag = "36,50", zweck = "501000000099/Grundsteuer Rate 2025") => `${d};Gemeinde Musterdorf;${zweck};-${betrag};${GEMEINDE}`;

  it("vier Grundsteuer-Raten ↔ Jahresbuchungen zweier Wohnungen: Befund bleibt bis Rest 0; die fünfte gilt nicht als gebucht", async () => {
    const b = await finanzBestand(editor);
    const jahr = [];
    for (const w of [b.wohnungA, b.wohnungB]) {
      await legeGrundsteuerAn(editor, { wohnungId: w.id, jahr: "2025", betrag: "73" });
      jahr.push(await buche({ wohnungId: w.id, kategorie: "GRUNDSTEUER", betrag: "73", datum: "2025-11-15", beschreibung: "Grundsteuer 2025" }));
    }
    const e = await importiere(editor, rate("17.02.2025"), rate("15.05.2025"), rate("15.08.2025"), rate("17.11.2025"));
    expect(e.zahlen).toMatchObject({ gebucht: 0, pruefung: 4 });
    // zuerst die November-Rate; danach melden die anderen den Befund weiter
    const liste = await offene();
    for (const [i, u] of [liste[3], liste[0], liste[1], liste[2]].entries()) {
      const jetzt = (await offene()).find((x) => x.id === u.id)!;
      expect(jetzt.vorschlag, `Rate ${i + 1}`).toMatchObject({ art: "AUFTEILUNG", befund: "jahresbetrag" });
      expect(jetzt.ziele.vorhandene.map((x) => x.restCent)).toEqual([7_300 - i * 1_825, 7_300 - i * 1_825]);
      await expect(bestaetigeKontoVorschlag(editor, u.id, { zuordnung: { art: "GRUNDSTEUER", wohnungId: b.wohnungA.id } })).rejects.toBeInstanceOf(RegelFehler);
      await verknuepfeWieAngezeigt(u.id);
    }
    expect([await rest(jahr[0].id), await rest(jahr[1].id)]).toEqual([0, 0]);
    expect((await db.kontoumsatzAnteil.aggregate({ _sum: { betragCent: true } }))._sum.betragCent).toBe(14_600);
    expect(await db.buchung.count()).toBe(2);

    await importiere(editor, rate("15.12.2025"));
    const [fuenfte] = await offene();
    expect(fuenfte.vorschlag.befund).toBeUndefined();
    expect(fuenfte.vorschlag.sicher).toBe(false);
    expect(fuenfte.vorschlag.gruende[0]).toMatchObject({ code: "jahresbetrag_ausgeschoepft", jahr: 2025 });
    await expect(verknuepfeKontoumsatz(editor, fuenfte.id, { buchungen: [{ buchungId: jahr[0].id }] })).rejects.toThrow(/schon ganz/);
    // normal behandelt: buchen geht ohne „trotzdem“
    await bestaetigeKontoVorschlag(editor, fuenfte.id, { zuordnung: { art: "GRUNDSTEUER", wohnungId: b.wohnungA.id } });
    expect(await db.buchung.count()).toBe(3);
  });

  it("ungleiche Jahresbeträge 72,95 € und 72,97 €: die letzte Rate gleicht Rundungen aus", async () => {
    const b = await finanzBestand(editor);
    for (const [w, x] of [[b.wohnungA, "72,95"], [b.wohnungB, "72,97"]] as const) {
      await legeGrundsteuerAn(editor, { wohnungId: w.id, jahr: "2025", betrag: x });
      await buche({ wohnungId: w.id, kategorie: "GRUNDSTEUER", betrag: x, datum: "2025-02-15" });
    }
    await importiere(editor, rate("17.02.2025", "36,47"), rate("15.05.2025", "36,47"), rate("15.08.2025", "36,47"), rate("17.11.2025", "36,51"));
    for (const u of await offene()) await verknuepfeWieAngezeigt(u.id);
    for (const x of await db.buchung.findMany()) expect(await rest(x.id)).toBe(0);
  });

  const darlehensrate = (monat: number, nr = "6040000101", angaben = true) => {
    const t = 11_600 + 40 * monat;
    const eu = (c: number) => `${Math.floor(c / 100)},${String(c % 100).padStart(2, "0")}`;
    const tag = new Date(Date.UTC(2025, monat, 0)).getUTCDate();
    return `${tag}.${String(monat).padStart(2, "0")}.2025;Musterbank;Darl-Leist. ${nr}${angaben ? ` Tilg.: ${eu(t)} Zins/Entg: ${eu(38_665 - t)}` : ""};-386,65;${IBAN_BANK}`;
  };
  const MONATE = Array.from({ length: 12 }, (_, i) => i + 1);

  it("Darlehensnummer berichtigt → Vorschläge finden das Darlehen; 12 Raten ↔ Zins, Tilgung, Kontoauszugspreis gehen auf", async () => {
    const b = await finanzBestand(editor);
    // am Darlehen steht zunächst ein Geschäftszeichen
    const dl = await legeDarlehenAn(editor, { wohnungId: b.wohnungA.id, bank: "Musterbank", darlehensnummer: "GZ-77-2021", betrag: "100000" });
    const tilgung = MONATE.reduce((s, m) => s + 11_600 + 40 * m, 0);
    const eu = (c: number) => (c / 100).toFixed(2).replace(".", ",");
    const T = await buche({ wohnungId: b.wohnungA.id, kategorie: "TILGUNG", betrag: eu(tilgung), datum: "2025-12-31" });
    const Z = await buche({ wohnungId: b.wohnungA.id, kategorie: "DARLEHENSZINSEN", betrag: eu(12 * 38_665 - tilgung - 1_500), datum: "2025-12-31" });
    const K = await buche({ wohnungId: b.wohnungA.id, kategorie: "SONSTIGE", betrag: "15", datum: "2025-01-30", beschreibung: "Kontoauszugspreis" });
    await importiere(editor, ...MONATE.map((m) => darlehensrate(m)));
    let liste = await offene();
    expect(liste).toHaveLength(12);
    for (const u of liste) {
      expect(u.vorschlag.ziel.darlehenId).toBeUndefined();
      expect(u.vorschlag.gruende.map((g) => g.code)).toContain("darlehen_unbekannt");
      // auch ohne Darlehen gewarnt (Suche über alle Orte)
      expect(u.vorschlag).toMatchObject({ befund: "jahresbetrag", ortUnsicher: true });
    }
    // Berichtigen rechnet die offenen Umsätze von selbst neu
    const { version } = await db.darlehen.findUniqueOrThrow({ where: { id: dl.id } });
    await aendereDarlehen(editor, dl.id, version, { bank: "Musterbank", darlehensnummer: "604 000 0101", betrag: "100000" });
    liste = await offene();
    for (const u of liste) {
      expect(u.vorschlag).toMatchObject({ art: "DARLEHEN", ziel: { darlehenId: dl.id }, befund: "jahresbetrag", sicher: false });
      expect(u.vorschlag.ortUnsicher).toBeUndefined();
    }
    for (const u of liste) await verknuepfeWieAngezeigt(u.id);
    expect([await rest(T.id), await rest(Z.id), await rest(K.id)]).toEqual([0, 0, 0]);
    expect(await db.buchung.count()).toBe(3);
  });

  it("Raten ohne Angabe von Zins und Tilgung: nach dem Verhältnis der Reste, am Ende genau 0", async () => {
    const b = await finanzBestand(editor);
    await legeDarlehenAn(editor, { wohnungId: b.wohnungA.id, bank: "Musterbank", darlehensnummer: "6040000101", betrag: "100000" });
    const T = await buche({ wohnungId: b.wohnungA.id, kategorie: "TILGUNG", betrag: "1.500,10", datum: "2025-12-31" });
    const Z = await buche({ wohnungId: b.wohnungA.id, kategorie: "DARLEHENSZINSEN", betrag: "3.139,70", datum: "2025-12-31" });
    await importiere(editor, ...MONATE.map((m) => darlehensrate(m, undefined, false)));
    for (const u of await offene()) {
      expect(u.vorschlag.befund).toBe("jahresbetrag");
      await verknuepfeWieAngezeigt(u.id);
    }
    expect([await rest(T.id), await rest(Z.id)]).toEqual([0, 0]);
  });

  it("gleichzeitig verknüpfen: derselbe Rest wird nie doppelt verbraucht", async () => {
    const b = await finanzBestand(editor);
    const x = await buche({ wohnungId: b.wohnungA.id, kategorie: "INSTANDHALTUNG", betrag: "100", datum: "2025-03-10" });
    await importiere(editor, `10.03.2025;Firma Eins;Rechnung 1;-100,00;${IBAN_FIRMA}`, `11.03.2025;Firma Zwei;Rechnung 2;-100,00;${IBAN_FIRMA}`);
    const [u1, u2] = await offene();
    const r = await Promise.allSettled([u1, u2].map((u) => verknuepfeKontoumsatz(editor, u.id, { buchungen: [{ buchungId: x.id }] })));
    expect(r.filter((y) => y.status === "fulfilled")).toHaveLength(1);
    expect(await rest(x.id)).toBe(0);
    expect(await db.kontoumsatzAnteil.count()).toBe(1);
  });

  it("Rücklage im Hausgeld enthalten: Jahresbuchung mit vier Raten zählt als eine Zahlung, erst mit der letzten vollständig", async () => {
    const b = await finanzBestand(editor);
    await legeKontoZuordnungAn(editor, { art: "HAUSGELD", wohnungId: b.wohnungA.id, schluessel: "33.10000001" });
    await buche({ wohnungId: b.wohnungA.id, kategorie: "HAUSGELD", betrag: "1600", datum: "2025-12-31" });
    await importiere(editor, ...["01", "04", "07", "10"].map((m) => `15.${m}.2025;WEG Musterstr. 2;33.10000001-${m}.25 Hausgeld 300,00 Ruecklage 100,00;-400,00;${GEMEINDE}`));
    const liste = await offene();
    for (const u of liste.slice(0, 3)) await verknuepfeWieAngezeigt(u.id);
    expect((await ruecklageAusKontoauszug([b.wohnungA.id], 2025)).get(b.wohnungA.id)).toEqual({ cent: 30_000, zahlungen: 0 });
    await verknuepfeWieAngezeigt(liste[3].id);
    expect((await ruecklageAusKontoauszug([b.wohnungA.id], 2025)).get(b.wohnungA.id)).toEqual({ cent: 40_000, zahlungen: 1 });
  });
});

describe.skipIf(!hatTestDatenbank)("Paket „abgleich“: gleicher Betrag, freie Wahl, Zuordnungen (Datenbank)", () => {
  mitLeererDatenbank();
  const rechnung = (d: string, betrag = "380,00", zweck = "Rechnung 4711") => `${d};Rohr und Mehr GmbH;${zweck};-${betrag};${IBAN_FIRMA}`;

  it("Rechnung einige Tage versetzt gebucht → gewarnt; anderes Jahr, anderer Ort (mit bekanntem Ziel), andere Richtung → nicht", async () => {
    const b = await finanzBestand(editor);
    await buche({ wohnungId: b.wohnungB.id, kategorie: "INSTANDHALTUNG", betrag: "380", datum: "2024-03-12" });
    await buche({ wohnungId: b.wohnungB.id, art: "EINNAHME", kategorie: "SONSTIGE", betrag: "380", datum: "2025-03-12" });
    await importiere(editor, rechnung("18.03.2025"));
    const [u] = await offene();
    expect(u.vorschlag.befund).toBeUndefined();
    const x = await buche({ wohnungId: b.wohnungB.id, kategorie: "SONSTIGE", betrag: "380", datum: "2025-02-27" });
    await berechneKontoVorschlaegeNeu(editor);
    expect((await offene())[0].vorschlag).toMatchObject({ befund: "gleicher_betrag", ortUnsicher: true, vorhandene: [x.id] });
    // als Buchung an WE 2 (anderer Kategorie): gewarnt; an WE 1: anderer Ort → keine Warnung, bucht
    await expect(bestaetigeKontoVorschlag(editor, u.id, { zuordnung: { art: "BUCHUNG", wohnungId: b.wohnungB.id, kategorie: "INSTANDHALTUNG" } })).rejects.toThrow(/Möglicherweise schon gebucht/);
    await bestaetigeKontoVorschlag(editor, u.id, { zuordnung: { art: "BUCHUNG", wohnungId: b.wohnungA.id, kategorie: "INSTANDHALTUNG" } });
    expect(await rest(x.id)).toBe(38_000);
  });

  it("zwei gleiche Rechnungen im selben Monat: zwei Buchungen → jede einmal; nur eine Buchung → der zweite Umsatz ist neu", async () => {
    const b = await finanzBestand(editor);
    const x = await buche({ wohnungId: b.wohnungB.id, kategorie: "INSTANDHALTUNG", betrag: "50", datum: "2025-03-05" });
    const y = await buche({ wohnungId: b.wohnungB.id, kategorie: "INSTANDHALTUNG", betrag: "50", datum: "2025-03-20" });
    await importiere(editor, rechnung("06.03.2025", "50,00", "Rechnung 1"), rechnung("21.03.2025", "50,00", "Rechnung 2"), rechnung("25.03.2025", "50,00", "Rechnung 3"));
    const liste = await offene();
    expect(liste.map((u) => u.vorschlag.vorhandene)).toEqual([[x.id], [y.id], [y.id]]);
    await verknuepfeKontoumsatz(editor, liste[0].id, {});
    await verknuepfeKontoumsatz(editor, liste[1].id, {});
    const [dritter] = await offene();
    expect(dritter.vorschlag.befund).toBeUndefined();
    expect(dritter.vorschlag.vorhandene ?? []).toEqual([]);
  });

  it("Buchungen von Hand wählen: passt nur mit Richtung, Rest und Summe; Rest ohne Buchung nur ausdrücklich", async () => {
    const b = await finanzBestand(editor);
    const x = await buche({ wohnungId: b.wohnungA.id, kategorie: "VERSICHERUNG", betrag: "70", datum: "2025-06-01" });
    const y = await buche({ wohnobjektId: b.objekt.id, kategorie: "VERWALTUNG", betrag: "200", datum: "2024-06-01", beschreibung: "Verwaltung gesamt" });
    const ein = await buche({ wohnungId: b.wohnungA.id, art: "EINNAHME", kategorie: "SONSTIGE", betrag: "100", datum: "2025-09-01" });
    await importiere(editor, rechnung("15.01.2025", "100,00"));
    const [u] = await offene();
    const mit = (buchungen: { buchungId: string; betragCent?: number }[], mehr: object = {}) => verknuepfeKontoumsatz(editor, u.id, { buchungen, ...mehr });
    await expect(mit([{ buchungId: ein.id }])).rejects.toThrow(/nur mit einer Ausgabe/);
    await expect(mit([{ buchungId: x.id }])).rejects.toThrow(/Es fehlen 30,00/);
    await expect(mit([{ buchungId: x.id, betragCent: 8_000 }, { buchungId: y.id, betragCent: 2_000 }])).rejects.toThrow(/höher als der Rest/);
    await expect(mit([{ buchungId: x.id, betragCent: 7_000 }, { buchungId: y.id, betragCent: 4_000 }])).rejects.toThrow(/nur 100,00/);
    await expect(mit([{ buchungId: x.id }, { buchungId: x.id }])).rejects.toThrow(/nur einmal/);
    await expect(mit([{ buchungId: "gibtesnicht" }])).rejects.toBeInstanceOf(RegelFehler);
    // Suche: Richtung, Rest, Ort, Jahr, Betrag und Text
    const ids = async (f: object) => (await waehlbareBuchungen(editor, u.id, f)).eintraege.map((t) => t.id);
    expect((await ids({})).sort()).toEqual([x.id, y.id].sort());
    expect(await ids({ jahr: 2024 })).toEqual([y.id]);
    expect(await ids({ ort: `wohnung:${b.wohnungA.id}` })).toEqual([x.id]);
    expect(await ids({ suche: "gesamt" })).toEqual([y.id]);
    expect(await ids({ suche: "70,00" })).toEqual([x.id]);
    const r = await mit([{ buchungId: x.id, betragCent: 7_000 }, { buchungId: y.id }]);
    expect(r.anteile).toEqual([{ buchungId: x.id, betragCent: 7_000 }, { buchungId: y.id, betragCent: 3_000 }]);
    expect(r.hinweise.join(" ")).toMatch(/anderes Jahr/);
    await importiere(editor, rechnung("16.01.2025", "300,00"));
    const [z] = await offene();
    expect((await waehlbareBuchungen(editor, z.id)).eintraege.map((t) => [t.id, t.restCent])).toEqual([[y.id, 17_000]]);
    await expect(verknuepfeKontoumsatz(editor, z.id, { buchungen: [{ buchungId: y.id }] })).rejects.toThrow(/fehlen 130,00/);
    expect(await verknuepfeKontoumsatz(editor, z.id, { buchungen: [{ buchungId: y.id }], restOhneBuchung: true })).toMatchObject({ ungedecktCent: 13_000 });
    expect(await rest(y.id)).toBe(0);
    // Buchung nachträglich verkleinert → Rest bleibt 0, nie negativ
    const v = await db.buchung.findUniqueOrThrow({ where: { id: y.id } });
    await aendereBuchung(editor, y.id, v.version, { art: "AUSGABE", kategorie: "VERWALTUNG", betrag: "150", datum: "2024-06-01" });
    expect(await rest(y.id)).toBe(0);
  });

  it("aufteilen, obwohl der ganze Betrag schon an einem der Orte gebucht ist: nur mit „trotzdem“", async () => {
    const b = await finanzBestand(editor);
    await buche({ wohnobjektId: b.objekt.id, kategorie: "VERSICHERUNG", betrag: "90", datum: "2025-04-02" });
    await importiere(editor, rechnung("04.04.2025", "90,00", "Beitrag"));
    const [u] = await offene();
    const eingabe = { kategorie: "VERSICHERUNG", zeilen: [{ wohnungId: b.wohnungA.id, betrag: "45", entscheidung: "trotzdem" }, { wohnungId: b.wohnungB.id, betrag: "45", entscheidung: "trotzdem" }] };
    const p = await pruefeKontoAufteilung(editor, u.id, eingabe);
    expect(p.zeilen.some((z) => z.befund) || p.gesamt).toBeTruthy();
    if (p.gesamt) await expect(teileKontoumsatzAuf(editor, u.id, eingabe)).rejects.toThrow(/ganzen Betrag/);
    await teileKontoumsatzAuf(editor, u.id, { ...eingabe, trotzdem: true });
    expect(await db.buchung.count()).toBe(3);
  });

  it("Vertragsnummer und Kassenzeichen ohne Umsatz hinterlegen: Vorschläge ändern sich, nichts wird gebucht; umhängen statt verdoppeln", async () => {
    const b = await finanzBestand(editor);
    await importiere(editor, `15.01.2025;WEG Musterstr. 2;44.10251403-01.25 Hausgeld 300,00 Ruecklage 100,00;-400,00;${GEMEINDE}`, `17.02.2025;Gemeinde Musterdorf;501000000099/Grundsteuer Rate 2025;-36,50;${GEMEINDE}`);
    const art = async (a: string) => (await offene()).find((u) => u.vorschlag.art === a);
    expect((await art("HAUSGELD"))!.vorschlag.ziel.wohnungId).toBeUndefined();
    await legeKontoZuordnungAn(editor, { art: "HAUSGELD", wohnungId: b.wohnungA.id, schluessel: "44.10251403" });
    expect((await art("HAUSGELD"))!.vorschlag).toMatchObject({ ziel: { wohnungId: b.wohnungA.id }, sicher: false });
    await legeKontoZuordnungAn(editor, { art: "HAUSGELD", wohnungId: b.wohnungB.id, schluessel: "44.10251403" });
    expect((await art("HAUSGELD"))!.vorschlag.ziel.wohnungId).toBe(b.wohnungB.id);
    expect(await db.kontoZuordnung.count()).toBe(1);

    // ein Kassenzeichen für zwei Wohnungen; ohne IBAN nie sicher, auch wenn die Rate genau passt
    for (const w of [b.wohnungA, b.wohnungB]) await legeGrundsteuerAn(editor, { wohnungId: w.id, jahr: "2025", betrag: "73" });
    const teile = [{ wohnungId: b.wohnungA.id }, { wohnungId: b.wohnungB.id }];
    await expect(legeKontoZuordnungAn(editor, { art: "AUFGETEILT", schluessel: "501000000099", teile: [teile[0]] })).rejects.toBeInstanceOf(ZugriffsFehler);
    await legeKontoZuordnungAn(editor, { art: "AUFGETEILT", schluessel: "501000000099", teile });
    const g = (await art("AUFTEILUNG"))!;
    expect(g.vorschlag).toMatchObject({ sicher: false, aufteilung: { regel: "GRUNDSTEUER", zeilen: [{ betragCent: 1_825 }, { betragCent: 1_825 }] } });
    expect(g.vorschlag.aufteilung!.zuordnungId).toBeTruthy();
    await legeKontoZuordnungAn(editor, { art: "AUFGETEILT", schluessel: "501000000099", regel: "GLEICH", teile });
    expect((await listeKontoZuordnungen(editor)).filter((z) => z.art === "AUFGETEILT")).toHaveLength(1);
    expect(await db.buchung.count()).toBe(0);
  });
});

describe.skipIf(!hatTestDatenbank)("Paket „abgleich“: Rechte und andere Personen (Datenbank)", () => {
  const n = mitNutzern();

  it("eingeschränkte Person: sieht und verknüpft nur Buchungen an Orten, die sie ändern darf", async () => {
    const b = await bauePruefbestand(n.admin.sitzung);
    const eigene = await legeBuchungAn(n.admin.sitzung, { wohnungId: b.eigen.w1.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "77,77", datum: "2025-03-10" });
    const fremde = await legeBuchungAn(n.admin.sitzung, { wohnungId: b.fremd.w2.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "88,88", datum: "2025-03-10" });
    await importiere(b.erna, `12.03.2025;Firma;Rechnung A;-77,77;${IBAN_FIRMA}`, `12.03.2025;Firma;Rechnung B;-88,88;${IBAN_FIRMA}`);
    const liste = await listeKontoVorschlaege(b.erna);
    const [a, f] = [liste.find((u) => u.betragCent === -7_777)!, liste.find((u) => u.betragCent === -8_888)!];
    expect(a.vorschlag).toMatchObject({ befund: "gleicher_betrag", vorhandene: [eigene.id] });
    expect(f.vorschlag.befund).toBeUndefined();
    expect(JSON.stringify(f)).not.toContain(fremde.id);
    const wahl = await waehlbareBuchungen(b.erna, f.id);
    expect(wahl.eintraege.map((x) => x.id)).not.toContain(fremde.id);
    await expect(verknuepfeKontoumsatz(b.erna, f.id, { buchungen: [{ buchungId: fremde.id }] })).rejects.toThrow("Diese Buchung gibt es nicht.");
    expect(await db.kontoumsatzAnteil.count()).toBe(0);
    await verknuepfeKontoumsatz(b.erna, a.id, {});
    expect(await db.kontoumsatzAnteil.count()).toBe(1);
  });

  it("andere Personen: eine berichtigte Darlehensnummer merkt den Worker vor, der ihre offenen Umsätze neu bewertet", async () => {
    const b = await finanzBestand(n.admin.sitzung);
    const dl = await legeDarlehenAn(n.admin.sitzung, { wohnungId: b.wohnungA.id, bank: "Musterbank", darlehensnummer: "GZ-77-2021", betrag: "100000" });
    await db.job.deleteMany();
    await importiere(n.editor.sitzung, `31.01.2025;Musterbank;Darl-Leist. 6040000101 Tilg.: 116,40 Zins/Entg: 270,25;-386,65;${IBAN_BANK}`);
    await aendereDarlehen(n.admin.sitzung, dl.id, 1, { bank: "Musterbank", darlehensnummer: "6040000101", betrag: "100000", notiz: "x" });
    const jobs = await db.job.findMany({ where: { typ: JOB_KONTOABGLEICH_NEU } });
    expect(jobs.map((j) => (j.nutzlast as { objekt: string }).objekt)).toEqual([n.editor.id]);
    expect((await listeKontoVorschlaege(n.editor.sitzung))[0].vorschlag.ziel.darlehenId).toBeUndefined();
    await kontoabgleichNeu.ausfuehren({ ...jobs[0], nutzlast: jobs[0].nutzlast });
    expect((await listeKontoVorschlaege(n.editor.sitzung))[0].vorschlag).toMatchObject({ ziel: { darlehenId: dl.id }, sicher: false });
    // eine unveränderte Nummer löst nichts aus
    await db.job.deleteMany();
    await aendereDarlehen(n.admin.sitzung, dl.id, 2, { bank: "Neue Bank", darlehensnummer: "6040000101", betrag: "100000" });
    expect(await db.job.count({ where: { typ: JOB_KONTOABGLEICH_NEU } })).toBe(0);
    expect(await db.buchung.count()).toBe(0);
  });
});
