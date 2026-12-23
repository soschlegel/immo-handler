// Feste Abrechnungen (Paket „sperre2“, Entscheidung des Eigentümers vom 23.12.2026: „versendete Abrechnung ist fest“).
// Eine Stelle für alle Wege: Web-Aktionen, REST, MCP, geführter Weg, Übernahmen (Kosten, Grundsteuer, KI-Vorschlag),
// Hauskosten und Oberfläche. Reine Funktionen; die Datenbank-Seite steht in `src/server/dienste/abrechnung-fest.ts`.
//
// Regeln:
// 1. Fest ist eine NEBENKOSTEN-Abrechnung im Status „versendet“ oder „erledigt“ (dieselbe Bedingung, unter der sie ihre
//    Buchungen bindet, `buchung-sperre.ts`): Der Mieter hat sie, und ihr Ergebnis steht im Mietkonto.
//    HAUSGELD-Abrechnungen sind nie fest, gleich in welchem Status: Sie kommen von der Hausverwaltung und gehen an
//    niemanden, ihr Ergebnis steht in keinem Mietkonto, und „erhalten“ ist gerade der Zustand, in dem man die Beträge
//    überträgt und berichtigt. Nur löschen lässt sich eine Hausgeld-Abrechnung nicht, solange sie Grundlage einer festen
//    Nebenkostenabrechnung ist (sonst verlöre diese ihre Grundlage).
// 2. Fest sind alle Angaben, aus denen das Schreiben an den Mieter besteht (`ABRECHNUNG_FELDER`, `fest: true`), und das
//    Löschen. Frei bleiben Status, Notiz, Versanddatum und Fälligkeit, Dokumente, E-Mails, die Freigabe für Mieter und die
//    neue Vorauszahlung als Mietstufe (sie ändert das Mietverhältnis, nicht die Abrechnung).
// 3. Hauskosten (Kopf ohne Notiz, alle Posten, Löschen) sind fest, solange ein Posten einer festen Abrechnung aus ihnen
//    stammt.
// 4. Weg zum Ändern: „Status ändern“ auf „Entwurf“ (oder „erhalten“). Versandtag und Fälligkeit entfallen, das Ergebnis
//    steht nicht mehr im Mietkonto, der Mieter sieht die Abrechnung nicht mehr – bis sie wieder versendet ist.

import { BINDENDE_STATUS } from "./buchung-sperre";

/** Regel 1. */
export function istFesteAbrechnung(a: { art: string; status: string }): boolean {
  return a.art === "NEBENKOSTEN" && (BINDENDE_STATUS as readonly string[]).includes(a.status);
}

/** Regel 2: alle Angaben einer Abrechnung, mit Bezeichnung für die Meldung. */
export const ABRECHNUNG_FELDER = {
  art: { name: "Art", fest: true },
  jahr: { name: "Jahr", fest: true },
  zeitraumVon: { name: "Beginn des Zeitraums", fest: true },
  zeitraumBis: { name: "Ende des Zeitraums", fest: true },
  mietverhaeltnisId: { name: "Mietverhältnis", fest: true },
  grundlageId: { name: "Grundlage", fest: true },
  gesamtCent: { name: "Gesamtkosten", fest: true },
  umlagefaehigCent: { name: "umlagefähige Kosten", fest: true },
  nichtUmlagefaehigCent: { name: "nicht umlagefähige Kosten", fest: true },
  vorauszahlungenCent: { name: "Vorauszahlungen", fest: true },
  vorauszahlungGrundlage: { name: "Grundlage der Vorauszahlungen", fest: true },
  personen: { name: "Personenzahl", fest: true },
  ergebnisCent: { name: "Ergebnis", fest: true },
  messdienst: { name: "Messdienst", fest: true },
  co2KostenCent: { name: "CO2-Kosten", fest: true },
  co2AnteilVermieterProzent: { name: "CO2-Anteil des Vermieters (Prozent)", fest: true },
  co2AnteilVermieterCent: { name: "CO2-Anteil des Vermieters", fest: true },
  ruecklageZufuehrungCent: { name: "Zuführung zur Rücklage", fest: true },
  ruecklageEntnahmeCent: { name: "Entnahme aus der Rücklage", fest: true },
  ruecklageStandCent: { name: "Stand der Rücklage", fest: true },
  posten: { name: "Posten", fest: true },
  status: { name: "Status", fest: false },
  notiz: { name: "Notiz", fest: false },
  versendetAm: { name: "Versanddatum", fest: false },
  ergebnisFaelligAm: { name: "Fälligkeit", fest: false },
  dokumente: { name: "Dokumente", fest: false },
} as const;
export type AbrechnungFeld = keyof typeof ABRECHNUNG_FELDER;

/** Regel 2: Lässt sich das Feld bei dieser Abrechnung nicht ändern? */
export function istFeldFest(feld: AbrechnungFeld, a: { art: string; status: string }): boolean {
  return ABRECHNUNG_FELDER[feld].fest && istFesteAbrechnung(a);
}

export type FeldWert = string | number | Date | null | undefined;
const roh = (w: FeldWert) => (w instanceof Date ? w.getTime() : (w ?? null));

/** Welche festen Felder ändert die Eingabe (Bezeichnungen, leer = keins)? `undefined` in `neu` = nicht angegeben, bleibt. */
export function geaenderteFesteFelder(
  a: { art: string; status: string },
  alt: Partial<Record<AbrechnungFeld, FeldWert>>,
  neu: Partial<Record<AbrechnungFeld, FeldWert>>,
): string[] {
  return (Object.keys(ABRECHNUNG_FELDER) as AbrechnungFeld[])
    .filter((f) => neu[f] !== undefined && istFeldFest(f, a) && roh(alt[f]) !== roh(neu[f]))
    .map((f) => ABRECHNUNG_FELDER[f].name);
}

const zustand = (status: string) => (status === "ERLEDIGT" ? "erledigt" : "versendet");

/** Grund und Weg, Regel 4 (`was`: „Ändern“ bzw. „Löschen“). */
export function festMeldung(status: string, was: "Ändern" | "Löschen" = "Ändern"): string {
  return `Die Abrechnung ist ${zustand(status)}. Zum ${was} zuerst „Status ändern“ auf Entwurf – das Ergebnis verschwindet dann aus dem Mietkonto, bis sie wieder versendet ist.`;
}

/** Meldung mit den betroffenen Feldern. */
export function festeFelderMeldung(felder: readonly string[], meldung: string): string {
  return `Nicht mehr änderbar: ${felder.join(", ")}. ${meldung}`;
}

export interface FesteAbrechnung {
  jahr: number;
  status: string;
  /** Mieter (nur im Bereich), sonst null */
  fuer: string | null;
}

/** „die versendete Nebenkostenabrechnung 2025 für Erika Muster“ bzw. „3 versendete … (für …)“ */
function aufzaehlung(abrechnungen: readonly FesteAbrechnung[]): string {
  if (abrechnungen.length === 1) {
    const [a] = abrechnungen;
    return `die ${zustand(a.status)}e Nebenkostenabrechnung ${a.jahr}${a.fuer ? ` für ${a.fuer}` : ""}`;
  }
  const namen = abrechnungen.map((a) => a.fuer).filter(Boolean);
  return `${abrechnungen.length} versendete bzw. erledigte Nebenkostenabrechnungen${namen.length > 0 ? ` (für ${namen.join("; ")})` : ""}`;
}

/** Regel 3: Grund und Weg bei festen Hauskosten. */
export function hauskostenMeldung(jahr: number, abrechnungen: readonly FesteAbrechnung[]): string {
  const viele = abrechnungen.length > 1;
  return (
    `Die Hauskosten ${jahr} stehen fest: Auf ihnen ${viele ? "beruhen" : "beruht"} ${aufzaehlung(abrechnungen)}. ` +
    `Zum Ändern dort zuerst „Status ändern“ auf Entwurf – ${viele ? "die Ergebnisse verschwinden" : "das Ergebnis verschwindet"} dann aus dem Mietkonto, bis ${viele ? "sie wieder versendet sind" : "sie wieder versendet ist"}.`
  );
}

/** Regel 1, letzter Satz: Hausgeld-Abrechnung als Grundlage einer festen Abrechnung löschen. */
export function grundlageMeldung(abrechnungen: readonly FesteAbrechnung[]): string {
  return `Diese Hausgeld-Abrechnung ist die Grundlage für ${aufzaehlung(abrechnungen)}. Zum Löschen dort zuerst „Status ändern“ auf Entwurf.`;
}
