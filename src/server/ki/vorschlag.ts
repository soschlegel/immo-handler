// Umsetzung eines KI-Ergebnisses in einen Vorschlag für die Abrechnung. Reine Funktionen.

import { leseDatum } from "@/lib/datum";
import { kiErgebnisSchema, type KiErgebnis } from "./ergebnis";

const MAX_CENT = 2_000_000_000;

export interface PostenVorschlag {
  bezeichnung: string;
  betragCent: number;
  umlagefaehig: boolean;
  schluessel: string | null;
}

export interface AbrechnungsVorschlag {
  art: "HAUSGELD" | "NEBENKOSTEN" | null;
  jahr: number | null;
  zeitraumVon: Date | null;
  zeitraumBis: Date | null;
  gesamtCent: number | null;
  umlagefaehigCent: number | null;
  nichtUmlagefaehigCent: number | null;
  vorauszahlungenCent: number | null;
  ergebnisCent: number | null;
  posten: PostenVorschlag[];
  hinweise: string | null;
}

/** Euro (Zahl) → ganze Cent; null bei fehlenden oder unplausiblen Werten. */
export function euroZuCent(euro: number | null | undefined): number | null {
  if (euro === null || euro === undefined || !Number.isFinite(euro)) return null;
  const cent = Math.round(euro * 100);
  return Math.abs(cent) > MAX_CENT ? null : cent;
}

function datum(text: string | null): Date | null {
  return text ? leseDatum(text) : null;
}

/** Prüft eine gespeicherte KI-Antwort; null, wenn sie nicht dem Schema entspricht. */
export function leseKiErgebnis(roh: unknown): KiErgebnis | null {
  const ergebnis = kiErgebnisSchema.safeParse(roh);
  return ergebnis.success ? ergebnis.data : null;
}

export function kiErgebnisZuVorschlag(e: KiErgebnis): AbrechnungsVorschlag {
  const jahr = e.jahr !== null && e.jahr >= 1900 && e.jahr <= 2200 ? e.jahr : null;
  const posten: PostenVorschlag[] = [];
  for (const p of e.posten) {
    const betragCent = euroZuCent(p.betrag);
    const bezeichnung = p.bezeichnung.trim().slice(0, 200);
    if (betragCent === null || !bezeichnung) continue;
    posten.push({
      bezeichnung,
      betragCent,
      umlagefaehig: p.umlagefaehig ?? false,
      schluessel: p.schluessel?.trim().slice(0, 100) || null,
    });
  }
  return {
    art: e.art === "SONSTIGES" ? null : e.art,
    jahr,
    zeitraumVon: datum(e.zeitraumVon),
    zeitraumBis: datum(e.zeitraumBis),
    gesamtCent: euroZuCent(e.gesamtbetrag),
    umlagefaehigCent: euroZuCent(e.umlagefaehig),
    nichtUmlagefaehigCent: euroZuCent(e.nichtUmlagefaehig),
    vorauszahlungenCent: euroZuCent(e.vorauszahlungen),
    ergebnisCent: euroZuCent(e.ergebnis),
    posten,
    hinweise: e.hinweise?.trim() || null,
  };
}
