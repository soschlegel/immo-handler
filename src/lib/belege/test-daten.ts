// Rohdaten für Tests der Jahresmappe (reine Funktionen, keine Datenbank).

import type { MappenDaten, MappenOrt, RohAbrechnung, RohBuchung, RohDokument } from "./typen";

export const tag = (s: string) => new Date(`${s}T00:00:00Z`);
export const ORT_WE1: MappenOrt = { titel: "Lindenhof · WE 1", wohnobjektId: "o1", wohnungId: "w1" };
export const ORT_OBJEKT: MappenOrt = { titel: "Lindenhof (am Objekt)", wohnobjektId: "o1", wohnungId: null };

export function buchung(id: string, z: Partial<RohBuchung> = {}): RohBuchung {
  return {
    id,
    datum: tag("2025-03-01"),
    art: "AUSGABE",
    kategorie: "INSTANDHALTUNG",
    betragCent: 10_000,
    beschreibung: `Buchung ${id}`,
    steuerrelevant: true,
    steuerermaessigung: null,
    lohnanteilCent: null,
    ort: ORT_WE1,
    amObjekt: false,
    mieter: null,
    beleg: null,
    ...z,
  };
}

export function dokument(id: string, z: Partial<RohDokument> = {}): RohDokument {
  return {
    id,
    titel: `Dokument ${id}`,
    kategorie: "RECHNUNG",
    datum: tag("2025-03-01"),
    erstelltAm: new Date("2025-03-02T10:00:00Z"),
    dateiname: `${id}.pdf`,
    mimeTyp: "application/pdf",
    groesse: 100,
    sha256: id.padEnd(64, "0"),
    ort: ORT_WE1,
    abrechnungId: null,
    abrechnungJahr: null,
    buchungen: [],
    ...z,
  };
}

export function abrechnung(id: string, z: Partial<RohAbrechnung> = {}): RohAbrechnung {
  return {
    id,
    art: "HAUSGELD",
    jahr: 2025,
    zeitraumVon: tag("2025-01-01"),
    zeitraumBis: tag("2025-12-31"),
    status: "ERHALTEN",
    gesamtCent: 400_000,
    ergebnisCent: -12_000,
    ort: ORT_WE1,
    posten35a: { anzahl: 0, betragCent: 0, lohnanteilCent: 0 },
    zahlungen: [],
    ...z,
  };
}

/** Beleg einer Buchung (für RohBuchung.beleg). */
export function beleg(d: RohDokument): NonNullable<RohBuchung["beleg"]> {
  return { id: d.id, titel: d.titel, datum: d.datum, abrechnungJahr: d.abrechnungJahr };
}

export function daten(z: Partial<MappenDaten> = {}): MappenDaten {
  return { jahr: 2025, bereichTitel: "Lindenhof · WE 1", buchungen: [], abrechnungen: [], dokumente: [], hinweise: [], ...z };
}
