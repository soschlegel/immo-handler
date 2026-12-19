// Beispieldaten für Tests des Mietvertrags (nur in *.test.ts verwenden).

import { leseDatum } from "@/lib/datum";
import { angabenSchema, werteAus, type Angaben } from "./angaben";
import { vorbelegung, type VorbelegungsModell } from "./vorbelegung";

export const MODELL: VorbelegungsModell = {
  vermieter: {
    name: "Max Mustermann",
    anschrift: "Am Markt 1, 10115 Berlin",
    vertretenDurch: null,
    email: "max@example.com",
    telefon: "030 123456",
    iban: "DE89370400440532013000",
    kontoinhaber: "Max Mustermann",
    bank: "Commerzbank",
  },
  wohnobjekt: { strasse: "Seeweg 1", plz: "12345", ort: "Berlin" },
  wohnung: { bezeichnung: "WE 3", lage: "2. OG links", wohnflaecheQm: "65.5", zimmer: "2.5", wegNummer: null, miteigentumsanteil: null },
  mietverhaeltnis: { beginn: leseDatum("2027-02-01")!, kaltmieteCent: 80_000, nebenkostenVorauszahlungCent: 15_000, kautionCent: 240_000 },
  mieter: [{ name: "Anna Müller" }, { name: "Jörg Weiß" }],
};

/** Vollständige Angaben (unbefristet, Vorauszahlung, Barkaution, gesetzliche Schönheitsreparaturen). */
export function vollstaendig(aenderung: (a: Angaben) => void = () => {}): Angaben {
  const a = vorbelegung(MODELL);
  a.mietsache.schluessel = [
    { art: "Haustür", anzahl: "2" },
    { art: "Wohnungstür", anzahl: "2" },
  ];
  a.zustand.art = "UNRENOVIERT";
  a.abschluss.datum = "2026-12-20";
  aenderung(a);
  return angabenSchema.parse(a);
}

export const HEUTE = leseDatum("2026-12-19")!;

export const werte = (a: Angaben) => werteAus(a).werte;
