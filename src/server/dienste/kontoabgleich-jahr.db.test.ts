// Paket „abgleich“, Ende zu Ende: Kontoauszug eines Jahres in einen Bestand, in dem alles schon von Hand gebucht ist –
// Monatsmieten einzeln, Darlehen, Hausgeld mit Rücklage und Grundsteuer als Jahresbuchungen, je eine Sonderumlage, ein
// WEG-Guthaben, eine Rechnung, eine Nachzahlung. Erwartet: nichts neu gebucht, eindeutige Mieten verknüpft, alles andere mit
// Befund; nach dem Verknüpfen haben alle Buchungen Rest 0. Alle Namen, Nummern und Beträge sind erfunden.

import { describe, expect, it } from "vitest";
import { anteilVorschlag } from "@/lib/kontoabgleich/anteile";
import { RegelFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { kontoStandFuer } from "@/server/kontoabgleich/anteile";
import { legeBuchungAn } from "./buchungen";
import { legeDarlehenAn } from "./darlehen";
import { finanzBestand } from "./finanz-test-hilfe";
import { legeGrundsteuerAn } from "./grundsteuer";
import { holeKontoimport, importiereKontoauszug } from "./kontoabgleich";
import { bestaetigeKontoVorschlag, listeKontoVorschlaege, verknuepfeKontoumsatz } from "./kontoabgleich-pruefliste";
import { legeKontoZuordnungAn } from "./kontoabgleich-zuordnungen";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { editor, hatTestDatenbank, mitLeererDatenbank } from "./test-hilfe";

const KOPF = "Buchungsdatum;Empfaenger;Verwendungszweck;Betrag;IBAN";
const IBAN = { mieter: "DE02120300000000202051", bank: "DE02300209000106531065", hv: "DE02100500000054540402", gemeinde: "DE02370502990000684712", handwerker: "DE02200505501015871393" };
const z2 = (n: number) => String(n).padStart(2, "0");
const euro = (c: number) => `${c < 0 ? "-" : ""}${Math.floor(Math.abs(c) / 100)},${z2(Math.abs(c) % 100)}`;

/** Darlehensrate 386,65 €: Tilgung steigt je Monat um 40 Cent; im Januar stecken 15,00 € Kontoauszugspreis in „Zins/Entg“. */
const raten = Array.from({ length: 12 }, (_, i) => {
  const tilgung = 11_600 + 40 * i;
  const entgelt = i === 0 ? 1_500 : 0;
  return { monat: i + 1, tilgung, entgelt, zins: 38_665 - tilgung };
});

async function bestand() {
  const b = await finanzBestand(editor);
  const mv = await legeMietverhaeltnisAn(editor, b.wohnungB.id, { beginn: "2024-01-01", kaltmiete: "430", nebenkostenVorauszahlung: "180", mieter: [{ name: "Mia Musterfrau" }] });
  await legeDarlehenAn(editor, { wohnungId: b.wohnungA.id, bank: "Musterbank", darlehensnummer: "6040000101", betrag: "100000" });
  for (const w of [b.wohnungA, b.wohnungB]) await legeGrundsteuerAn(editor, { wohnungId: w.id, jahr: "2025", betrag: "73" });
  await legeKontoZuordnungAn(editor, { art: "HAUSGELD", wohnungId: b.wohnungA.id, schluessel: "33.10000001" });
  const buche = (wohnungId: string, art: string, kategorie: string, cent: number, datum: string, beschreibung: string, mehr: object = {}) =>
    legeBuchungAn(editor, { wohnungId, art, kategorie, betrag: euro(cent), datum, beschreibung, ...mehr });
  const A = b.wohnungA.id;
  const B = b.wohnungB.id;
  for (let m = 1; m <= 12; m++) {
    await buche(B, "EINNAHME", "MIETE", 43_000, `2025-${z2(m)}-01`, "Miete", { mietverhaeltnisId: mv.id });
    await buche(B, "EINNAHME", "NEBENKOSTEN_VORAUSZAHLUNG", 18_000, `2025-${z2(m)}-01`, "Vorauszahlung", { mietverhaeltnisId: mv.id });
  }
  await buche(B, "EINNAHME", "NEBENKOSTEN_ABRECHNUNG", 4_726, "2025-09-01", "Nachzahlung Nebenkosten 2024", { mietverhaeltnisId: mv.id });
  const summe = (f: (r: (typeof raten)[number]) => number) => raten.reduce((s, r) => s + f(r), 0);
  await buche(A, "AUSGABE", "DARLEHENSZINSEN", summe((r) => r.zins - r.entgelt), "2025-12-31", "Zinsen laut Jahreskontoauszug");
  await buche(A, "AUSGABE", "TILGUNG", summe((r) => r.tilgung), "2025-12-31", "Tilgung");
  await buche(A, "AUSGABE", "SONSTIGE", 1_500, "2025-01-31", "Kontoauszugspreis Darlehen");
  await buche(A, "AUSGABE", "HAUSGELD", 120_000, "2025-12-31", "Hausgeld 2025");
  await buche(A, "AUSGABE", "HAUSGELD", 40_000, "2025-12-31", "Zuführung zur Rücklage 2025", { steuerrelevant: "nein" });
  for (const w of [A, B]) await buche(w, "AUSGABE", "GRUNDSTEUER", 7_300, "2025-11-15", "Grundsteuer 2025");
  await buche(A, "AUSGABE", "INSTANDHALTUNG", 150_000, "2025-05-20", "Sonderumlage Dach");
  await buche(A, "EINNAHME", "HAUSGELD", 12_050, "2025-07-10", "Guthaben Abrechnung 2024");
  await buche(B, "AUSGABE", "INSTANDHALTUNG", 38_000, "2025-03-12", "Rohrreinigung");
  return { ...b, mv };
}

function auszug(): string[] {
  const zeilen: string[] = [];
  const tage = ["02.01.", "03.02.", "03.03.", "01.04.", "02.05.", "02.06.", "30.06.", "01.08.", "01.09.", "01.10.", "03.11.", "01.12."];
  tage.forEach((t, i) => zeilen.push(`${t}2025;Mia Musterfrau;Miete und Nebenkosten;${i === 8 ? "657,26" : "610,00"};${IBAN.mieter}`));
  for (const r of raten) {
    const letzter = new Date(Date.UTC(2025, r.monat, 0)).getUTCDate();
    zeilen.push(`${z2(letzter)}.${z2(r.monat)}.2025;Musterbank;Darl-Leist. 6040000101 Tilg.: ${euro(r.tilgung)} Zins/Entg: ${euro(r.zins)};-386,65;${IBAN.bank}`);
  }
  for (const m of [1, 4, 7, 10]) zeilen.push(`15.${z2(m)}.2025;WEG Musterstr. 2;33.10000001-${z2(m)}.25 Hausgeld 300,00 Ruecklage 100,00;-400,00;${IBAN.hv}`);
  for (const m of ["02", "05", "08", "11"]) zeilen.push(`17.${m}.2025;Gemeinde Musterdorf;501000000099/Grundsteuer Rate 2025;-36,50;${IBAN.gemeinde}`);
  zeilen.push(`22.05.2025;WEG Musterstr. 2;33.10000001-05.25 Sonderumlage Dach;-1500,00;${IBAN.hv}`);
  zeilen.push(`08.07.2025;WEG Musterstr. 2;33.10000001-07.25 Jahresabrechnung 2024;120,50;${IBAN.hv}`);
  zeilen.push(`18.03.2025;Rohr und Mehr GmbH;Rechnung 4711;-380,00;${IBAN.handwerker}`);
  return zeilen;
}

describe.skipIf(!hatTestDatenbank)("Paket „abgleich“: ein ganzes Jahr, alles schon gebucht (Datenbank)", () => {
  mitLeererDatenbank();

  it("bucht nichts, verknüpft eindeutige Mieten, meldet alles andere; danach haben alle Buchungen Rest 0", async () => {
    const b = await bestand();
    const vorher = await db.buchung.count();
    const zeilen = auszug();
    const e = await importiereKontoauszug(editor, { dateiname: "2025.csv", inhalt: new TextEncoder().encode([KOPF, ...zeilen].join("\n") + "\n") });
    if (e.art !== "ok") throw new Error(e.art);
    expect(zeilen).toHaveLength(35);
    expect(e.zahlen).toMatchObject({ umsaetze: 35, gebucht: 0, verknuepft: 12, pruefung: 23, uebergangen: 0 });
    expect(e.verknuepft).toHaveLength(12);
    expect(await db.buchung.count()).toBe(vorher);

    // Mieten: Zahlung vom 30.06. gehört zum Juli; die mit Nachzahlung nimmt drei Buchungen
    const imp = await holeKontoimport(editor, e.importId);
    expect(imp.verknuepft).toBe(12);
    expect(imp.automatisch).toEqual([]);
    expect(imp.automatischVerknuepft).toHaveLength(12);
    const am = (tag: string) => imp.automatischVerknuepft.find((u) => u.datum.toISOString().startsWith(tag))!;
    expect(am("2025-06-30").anteile.map((a) => a.datum.toISOString().slice(0, 10))).toEqual(["2025-07-01", "2025-07-01"]);
    expect(am("2025-09-01").anteile.map((a) => a.anteilCent).sort((x, y) => x - y)).toEqual([4_726, 18_000, 43_000]);

    // alles andere mit Befund und vorhandenen Buchungen, nie sicher, nie ohne Warnung zu buchen
    const offen = await listeKontoVorschlaege(editor);
    expect(offen).toHaveLength(23);
    for (const u of offen) {
      expect(u.vorschlag, `${u.datum.toISOString().slice(0, 10)} ${u.verwendungszweck}`).toMatchObject({ sicher: false, befund: expect.any(String) });
      expect(u.ziele.vorhandene.length).toBeGreaterThan(0);
      await expect(bestaetigeKontoVorschlag(editor, u.id, {})).rejects.toBeInstanceOf(RegelFehler);
    }
    const nach = (art: string) => offen.filter((u) => u.vorschlag.art === art).map((u) => u.vorschlag.befund);
    expect(new Set(nach("DARLEHEN"))).toEqual(new Set(["jahresbetrag"]));
    expect(new Set(nach("HAUSGELD"))).toEqual(new Set(["jahresbetrag"]));
    expect(new Set(nach("AUFTEILUNG"))).toEqual(new Set(["jahresbetrag"]));
    expect(nach("AUFTEILUNG")).toHaveLength(4);
    expect(nach("SONDERUMLAGE")).toEqual(["monat"]);
    expect(nach("WEG_ERGEBNIS")).toEqual(["monat"]);
    expect(nach("UNBEKANNT")).toEqual(["gleicher_betrag"]);

    // jeder Umsatz lässt sich mit einem Klick (Anteile wie angezeigt) verknüpfen
    for (const { id } of offen) {
      const u = (await listeKontoVorschlaege(editor)).find((x) => x.id === id)!;
      const plan = anteilVorschlag(u.betragCent, u.vorschlag, u.ziele.vorhandene);
      expect(plan.ungedecktCent, `${u.datum.toISOString().slice(0, 10)} ${u.verwendungszweck}`).toBe(0);
      await verknuepfeKontoumsatz(editor, id, { buchungen: plan.anteile.map((a) => ({ buchungId: a.buchungId, betragCent: a.cent })) });
    }
    expect(await db.buchung.count()).toBe(vorher);
    const alle = await db.buchung.findMany({ select: { id: true, betragCent: true, beschreibung: true } });
    const stand = await kontoStandFuer(alle);
    for (const x of alle) expect(stand.get(x.id), x.beschreibung ?? "").toMatchObject({ restCent: 0, verknuepftCent: x.betragCent });
    // je Umsatz ergeben die Anteile genau seinen Betrag
    for (const u of await db.kontoumsatz.findMany({ include: { anteile: true } })) expect(u.anteile.reduce((s, a) => s + a.betragCent, 0)).toBe(Math.abs(u.betragCent));
    // Januar-Rate: Kontoauszugspreis ganz, vom Zins abgezogen
    const januar = await db.kontoumsatz.findFirstOrThrow({ where: { datum: new Date("2025-01-31") }, include: { anteile: { include: { buchung: true } } } });
    expect(Object.fromEntries(januar.anteile.map((a) => [a.buchung.kategorie, a.betragCent]))).toEqual({ SONSTIGE: 1_500, DARLEHENSZINSEN: raten[0].zins - 1_500, TILGUNG: raten[0].tilgung });
    // Zuführung zur Rücklage hat eine eigene Buchung: kein zweiter Abzug im Steuer-Report
    expect(await db.kontoumsatz.count({ where: { wohnungId: b.wohnungA.id, ruecklageCent: { not: null } } })).toBe(0);

    // derselbe Auszug noch einmal: alles bekannt
    const zwei = await importiereKontoauszug(editor, { dateiname: "2025.csv", inhalt: new TextEncoder().encode([KOPF, ...zeilen].join("\n") + "\n") });
    expect(zwei).toMatchObject({ zahlen: { bekannt: 35, gebucht: 0, verknuepft: 0, pruefung: 0 } });
  });
});
