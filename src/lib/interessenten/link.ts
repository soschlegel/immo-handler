// Einstellungen eines Einladungslinks (Paket „interessenten“): was die Verwaltung über die Einheit freigibt und welche Fragen sie
// stellt. Sie stehen als JSON am Link und werden beim Lesen geprüft; Unbekanntes und Fehlendes wird zu „nicht freigegeben“.

import { heute, TAG_MS } from "@/lib/datum";

export interface LinkEinstellungen {
  /** Angaben zur Einheit, die die Seite zeigen darf */
  anschrift: boolean;
  zimmer: boolean;
  flaeche: boolean;
  /** Beträge stehen hier als Wert: Die Seite liest sie nie aus einem laufenden Mietverhältnis */
  kaltmieteCent: number | null;
  nebenkostenCent: number | null;
  /** Anteil der Heizkosten an `nebenkostenCent`, nur wenn das Angebot die Aufteilung kennt (Paket „neuvermietung“) */
  heizkostenCent: number | null;
  /** ANMIETUNG: Haustierfrage stellen (nein, wenn die Tierhaltung ohnehin erlaubt wird) */
  haustiereFragen: boolean;
  /** ANMIETUNG: Betrag je Person oder eine gemeinsame Ja/Nein-Frage zu einer Schwelle */
  einkommenArt: "BETRAG" | "SCHWELLE";
  schwelleCent: number | null;
  /** ENTSCHEIDUNG: Miete zahlt eine öffentliche Stelle vollständig und direkt – dann nur deren Nachweis */
  oeffentlicheStelle: boolean;
}

export const LEERE_EINSTELLUNGEN: LinkEinstellungen = {
  anschrift: false,
  zimmer: false,
  flaeche: false,
  kaltmieteCent: null,
  nebenkostenCent: null,
  heizkostenCent: null,
  haustiereFragen: false,
  einkommenArt: "SCHWELLE",
  schwelleCent: null,
  oeffentlicheStelle: false,
};

const ja = (w: unknown) => w === true;
const cent = (w: unknown) => (typeof w === "number" && Number.isSafeInteger(w) && w >= 0 ? w : null);

export function leseEinstellungen(json: unknown): LinkEinstellungen {
  const o = json && typeof json === "object" && !Array.isArray(json) ? (json as Record<string, unknown>) : {};
  return {
    anschrift: ja(o.anschrift),
    zimmer: ja(o.zimmer),
    flaeche: ja(o.flaeche),
    kaltmieteCent: cent(o.kaltmieteCent),
    nebenkostenCent: cent(o.nebenkostenCent),
    heizkostenCent: cent(o.heizkostenCent),
    haustiereFragen: ja(o.haustiereFragen),
    einkommenArt: o.einkommenArt === "BETRAG" ? "BETRAG" : "SCHWELLE",
    schwelleCent: cent(o.schwelleCent),
    oeffentlicheStelle: ja(o.oeffentlicheStelle),
  };
}

/** Vorschlag für die Schwelle: das Dreifache der Warmmiete, auf volle 10 € gerundet (nur ein Vorschlag, frei änderbar). */
export function schwelleVorschlag(kaltmieteCent: number | null, nebenkostenCent: number | null): number | null {
  if (!kaltmieteCent) return null;
  return Math.round(((kaltmieteCent + (nebenkostenCent ?? 0)) * 3) / 1000) * 1000;
}

/** „läuft heute ab“, „läuft morgen ab“, „läuft in 5 Tagen ab“; danach „abgelaufen“. Gezählt in Kalendertagen (Berlin). */
export function ablaufText(laeuftAbAm: Date, jetzt: Date = new Date()): string {
  if (laeuftAbAm.getTime() <= jetzt.getTime()) return "abgelaufen";
  const tage = Math.round((heute(laeuftAbAm).getTime() - heute(jetzt).getTime()) / TAG_MS);
  return tage === 0 ? "läuft heute ab" : tage === 1 ? "läuft morgen ab" : `läuft in ${tage} Tagen ab`;
}
