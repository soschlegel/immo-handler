// „Nur Bestand“ an einer Stelle (Paket „kaufrechner“): Prisma-Bedingungen, die Kaufkandidaten und verworfene
// Objekte samt Einheiten und allem, was daran hängt, aus Listen und Auswertungen heraushalten. Neben den
// Bausteinen aus `sicht.ts` verwenden (mit `undBereich` bzw. `AND` verknüpfen); nie eigene Status-Bedingungen.
//
// Regel (`src/lib/objekt-status.ts`): Auswertungen (Übersicht, Finanzen-Summen, Steuer-Report, Jahresmappe,
// Gmail-Adresssuche) zählen nur BESTAND; Listen zeigen in der Vorgabe nur BESTAND (Filter „Kandidaten | Verworfen |
// alle“); Auswahllisten beim Zuordnen nur mit „auch Kandidaten“. Einzelabruf, Suche und Seiten am Objekt bleiben.

import type { Prisma } from "@/generated/prisma/client";
import { ALLGEMEINER_KONTAKT } from "./sicht";
import { statusDesFilters, type ObjektStatus, type StatusFilter } from "@/lib/objekt-status";

const BESTAND = "BESTAND" as const satisfies ObjektStatus;

/** Wohnobjekte nach Filter (Vorgabe nur Bestand); `undefined` bei „alle“. */
export function objektStatusBedingung(filter: StatusFilter = "bestand"): Prisma.WohnobjektWhereInput | undefined {
  const status = statusDesFilters(filter);
  if (!status) return undefined;
  return status.length === 1 ? { status: status[0] } : { status: { in: [...status] } };
}

/** Wohnobjekte im Bestand. */
export const BESTAND_OBJEKT: Prisma.WohnobjektWhereInput = { status: BESTAND };

/** Einheiten im Bestand. */
export const BESTAND_WOHNUNG: Prisma.WohnungWhereInput = { wohnobjekt: BESTAND_OBJEKT };

/** Einheiten nach Filter des Objekts. */
export function wohnungStatusBedingung(filter: StatusFilter = "bestand"): Prisma.WohnungWhereInput | undefined {
  const b = objektStatusBedingung(filter);
  return b ? { wohnobjekt: b } : undefined;
}

/** Einträge mit Pflichtfeld `wohnungId` (Mietverhältnis, Abrechnung, Grundsteuer, Selbstnutzung). */
export const BESTAND_AN_WOHNUNG = { wohnung: BESTAND_WOHNUNG } as const;

/** Mietverhältnisse nach Filter des Objekts. */
export function anWohnungStatusBedingung(filter: StatusFilter = "bestand") {
  const b = wohnungStatusBedingung(filter);
  return b ? { wohnung: b } : undefined;
}

/** Einträge an einem Mietverhältnis (Mieter). */
export const BESTAND_AN_MIETVERHAELTNIS = { mietverhaeltnis: BESTAND_AN_WOHNUNG } as const;

/** Einträge mit genau einem Ort `wohnobjektId | wohnungId` (Buchung, Darlehen, Aufgabe, Vertrag). */
export const BESTAND_OBJEKT_ODER_WOHNUNG = { OR: [{ wohnobjekt: BESTAND_OBJEKT }, { wohnung: BESTAND_WOHNUNG }] };

/** Kontakte: an mindestens einem Objekt im Bestand, am Mietverhältnis oder allgemein (ohne Ort). */
export const BESTAND_KONTAKT: Prisma.KontaktWhereInput = {
  OR: [{ objekte: { some: { wohnobjekt: BESTAND_OBJEKT } } }, BESTAND_AN_MIETVERHAELTNIS, ALLGEMEINER_KONTAKT],
};

/** Ort wie Dokumente: Wohnobjekt, Einheit, Mietverhältnis oder Abrechnung (ohne Ort: zählt als Bestand). */
export const BESTAND_DOKUMENT: Prisma.DokumentWhereInput = {
  OR: [
    { wohnobjekt: BESTAND_OBJEKT },
    { wohnung: BESTAND_WOHNUNG },
    BESTAND_AN_MIETVERHAELTNIS,
    { abrechnung: BESTAND_AN_WOHNUNG },
    { wohnobjektId: null, wohnungId: null, mietverhaeltnisId: null, abrechnungId: null },
  ],
};

/** Hausverwaltungen: zählen, wenn sie an keinem Objekt oder an einem Bestandsobjekt hängen. */
export const BESTAND_HAUSVERWALTUNG: Prisma.HausverwaltungWhereInput = {
  OR: [{ wohnobjekte: { none: {} } }, { wohnobjekte: { some: BESTAND_OBJEKT } }],
};

/** Verknüpft zwei optionale Bedingungen. */
export function und<W extends object>(a: W | undefined, b: W | undefined): W | undefined {
  if (!a) return b;
  if (!b) return a;
  return { AND: [a, b] } as unknown as W;
}

/**
 * Auswahllisten beim Zuordnen ohne festen Ort: Vorgabe nur Bestand, mit „auch Kandidaten“ zusätzlich die Kaufkandidaten
 * (verworfene nie). Mit festem Ort (Seite eines Objekts/einer Einheit) gilt kein Status-Filter.
 */
export function auswahlObjektBedingung(auchKandidaten: boolean): Prisma.WohnobjektWhereInput {
  return auchKandidaten ? { status: { not: "VERWORFEN" } } : BESTAND_OBJEKT;
}

export function auswahlWohnungBedingung(auchKandidaten: boolean): Prisma.WohnungWhereInput {
  return { wohnobjekt: auswahlObjektBedingung(auchKandidaten) };
}
