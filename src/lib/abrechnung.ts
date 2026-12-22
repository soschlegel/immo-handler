// Abrechnungen: Summen und Ergebnis als Vorschlag aus Posten und Vorauszahlungen (Entwurf Abschnitt 5).
// Reine Funktionen; die vorgeschlagenen Werte bleiben überschreibbar.

export type AbrechnungsArt = "HAUSGELD" | "NEBENKOSTEN";

export interface PostenBetrag {
  betragCent: number;
  umlagefaehig: boolean;
}

export interface Summen {
  gesamtCent: number;
  umlagefaehigCent: number;
  nichtUmlagefaehigCent: number;
}

/** Summen der Posten: gesamt, davon umlagefähig und nicht umlagefähig. */
export function summenAusPosten(posten: PostenBetrag[]): Summen {
  let umlagefaehigCent = 0;
  let nichtUmlagefaehigCent = 0;
  for (const p of posten) {
    if (p.umlagefaehig) umlagefaehigCent += p.betragCent;
    else nichtUmlagefaehigCent += p.betragCent;
  }
  return { gesamtCent: umlagefaehigCent + nichtUmlagefaehigCent, umlagefaehigCent, nichtUmlagefaehigCent };
}

/**
 * Ergebnis (positiv = Nachzahlung): bei HAUSGELD Gesamtbetrag minus Vorauszahlungen, bei NEBENKOSTEN
 * umlagefähiger Anteil minus Anteil des Vermieters an den CO2-Kosten minus Vorauszahlungen des Mieters.
 * Bei HAUSGELD ist der CO2-Anteil nur Angabe. Null, wenn einer der nötigen Beträge fehlt.
 */
export function ergebnisVorschlag(
  art: AbrechnungsArt,
  werte: {
    gesamtCent: number | null;
    umlagefaehigCent: number | null;
    vorauszahlungenCent: number | null;
    co2AnteilVermieterCent?: number | null;
  },
): number | null {
  const basis = art === "HAUSGELD" ? werte.gesamtCent : werte.umlagefaehigCent;
  if (basis === null || werte.vorauszahlungenCent === null) return null;
  const co2 = art === "NEBENKOSTEN" ? (werte.co2AnteilVermieterCent ?? 0) : 0;
  return basis - co2 - werte.vorauszahlungenCent;
}

export interface AbrechnungsBetraege {
  gesamtCent: number | null;
  umlagefaehigCent: number | null;
  nichtUmlagefaehigCent: number | null;
  vorauszahlungenCent: number | null;
  ergebnisCent: number | null;
}

/**
 * Ergänzt leere Beträge um Vorschläge: Summen aus den Posten (nur wenn es Posten gibt), Vorauszahlungen
 * aus `vorauszahlungenCent` (z. B. aus dem Mietverhältnis), Ergebnis daraus (bei NEBENKOSTEN abzüglich
 * `co2AnteilVermieterCent`). Eingegebene Werte bleiben.
 */
export function ergaenzeVorschlaege(
  art: AbrechnungsArt,
  eingabe: AbrechnungsBetraege,
  posten: PostenBetrag[],
  vorauszahlungenCent: number | null,
  co2AnteilVermieterCent: number | null = null,
): AbrechnungsBetraege {
  const summen = posten.length > 0 ? summenAusPosten(posten) : null;
  const gesamtCent = eingabe.gesamtCent ?? summen?.gesamtCent ?? null;
  const umlagefaehigCent = eingabe.umlagefaehigCent ?? summen?.umlagefaehigCent ?? null;
  const nichtUmlagefaehigCent = eingabe.nichtUmlagefaehigCent ?? summen?.nichtUmlagefaehigCent ?? null;
  const vorauszahlungen = eingabe.vorauszahlungenCent ?? vorauszahlungenCent;
  return {
    gesamtCent,
    umlagefaehigCent,
    nichtUmlagefaehigCent,
    vorauszahlungenCent: vorauszahlungen,
    ergebnisCent:
      eingabe.ergebnisCent ??
      ergebnisVorschlag(art, { gesamtCent, umlagefaehigCent, vorauszahlungenCent: vorauszahlungen, co2AnteilVermieterCent }),
  };
}

// ---------------------------------------------------------------------------
// CO2-Kosten (Kohlendioxidkostenaufteilungsgesetz): nur Erfassen und Abziehen, keine Einstufung.
// ---------------------------------------------------------------------------

/** Prozent mit höchstens zwei Nachkommastellen → Hundertstel-Prozent als ganze Zahl („40,5“ → 4050). */
export function prozentZuHundertstel(prozent: string | number | null | undefined): number | null {
  if (prozent === null || prozent === undefined || prozent === "") return null;
  const n = typeof prozent === "number" ? prozent : Number(String(prozent).trim().replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n * 100);
}

/**
 * Vorschlag für den Anteil des Vermieters: CO2-Kosten × Prozent, kaufmännisch auf ganze Cent gerundet
 * (halbe Cent weg von null). Null, wenn Kosten oder Prozent fehlen.
 */
export function co2AnteilVorschlag(co2KostenCent: number | null, prozent: string | number | null): number | null {
  const hundertstel = prozentZuHundertstel(prozent);
  if (co2KostenCent === null || hundertstel === null) return null;
  const produkt = co2KostenCent * hundertstel; // in 1/10 000 Cent, ganzzahlig
  const betrag = Math.floor((Math.abs(produkt) + 5000) / 10000);
  return produkt < 0 ? -betrag : betrag;
}

export interface Co2Angaben {
  co2KostenCent: number | null;
  co2AnteilVermieterProzent: string | number | null;
  co2AnteilVermieterCent: number | null;
}

/** Wirksamer Anteil des Vermieters: eingegebener Betrag hat Vorrang, sonst der Vorschlag aus Prozent. */
export function co2AnteilWirksam(c: Co2Angaben): number | null {
  return c.co2AnteilVermieterCent ?? co2AnteilVorschlag(c.co2KostenCent, c.co2AnteilVermieterProzent);
}

export const MELDUNG_CO2_UEBER_KOSTEN = "Der Anteil des Vermieters darf nicht größer sein als die CO2-Kosten.";
export const MELDUNG_CO2_UEBER_UMLAGEFAEHIG = "Der Anteil des Vermieters darf nicht größer sein als die umlagefähigen Kosten.";

/**
 * Grenzen des CO2-Anteils (Feldfehler unter `co2Anteil`): nicht größer als die CO2-Kosten, bei NEBENKOSTEN
 * nicht größer als die umlagefähigen Kosten. Fehlt eine Vergleichsgröße, entfällt die Prüfung.
 */
export function pruefeCo2Anteil(
  art: AbrechnungsArt,
  anteilCent: number | null,
  co2KostenCent: number | null,
  umlagefaehigCent: number | null,
): string | null {
  if (anteilCent === null) return null;
  if (co2KostenCent !== null && anteilCent > co2KostenCent) return MELDUNG_CO2_UEBER_KOSTEN;
  if (art === "NEBENKOSTEN" && umlagefaehigCent !== null && anteilCent > umlagefaehigCent) return MELDUNG_CO2_UEBER_UMLAGEFAEHIG;
  return null;
}

const monatsErster = (jahr: number, monat: number) => Date.UTC(jahr, monat, 1);

/**
 * Nebenkosten-Vorauszahlungen eines Mietverhältnisses im Abrechnungszeitraum: monatlicher Betrag mal
 * Zahl der Monate, deren Erster im Zeitraum liegt und an dem das Mietverhältnis läuft
 * (ohne vereinbarte Vorauszahlung 0).
 */
export function vorauszahlungenVorschlag(
  mv: { beginn: Date; ende: Date | null; nebenkostenVorauszahlungCent: number | null },
  zeitraum: { von: Date; bis: Date },
): number {
  if (!mv.nebenkostenVorauszahlungCent) return 0;
  let monate = 0;
  let jahr = zeitraum.von.getUTCFullYear();
  let monat = zeitraum.von.getUTCMonth();
  if (zeitraum.von.getUTCDate() !== 1) monat += 1;
  for (let i = 0; i < 1200; i++) {
    const erster = monatsErster(jahr, monat);
    if (erster > zeitraum.bis.getTime()) break;
    const laeuft = mv.beginn.getTime() <= erster && (mv.ende === null || mv.ende.getTime() >= erster);
    if (laeuft) monate++;
    monat++;
    if (monat > 11) {
      monat = 0;
      jahr++;
    }
  }
  return monate * mv.nebenkostenVorauszahlungCent;
}

/** Zeitraum eines Kalenderjahrs. */
export function kalenderjahr(jahr: number): { von: Date; bis: Date } {
  return { von: new Date(Date.UTC(jahr, 0, 1)), bis: new Date(Date.UTC(jahr, 11, 31)) };
}

/**
 * Vorgeschlagenes Jahr einer Nebenkostenabrechnung am Mietverhältnis: das letzte abgeschlossene Kalenderjahr, in dem
 * das Mietverhältnis mindestens einen Tag lief; gibt es keins (Beginn im laufenden Jahr oder später), das laufende.
 */
export function abrechnungsjahrVorschlag(mv: { beginn: Date; ende: Date | null }, heute: Date): number {
  const laufend = heute.getUTCFullYear();
  const letztes = Math.min(laufend - 1, mv.ende ? mv.ende.getUTCFullYear() : laufend - 1);
  return letztes >= mv.beginn.getUTCFullYear() ? letztes : laufend;
}

/** Euro-Betrag mit Vorzeichen als Eingabe („-12,50“) → Cent; null, wenn ungültig. */
export function leseEuroMitVorzeichen(eingabe: string, lese: (s: string) => number | null): number | null {
  const text = eingabe.trim().replace(/^[−–]/, "-");
  if (text.startsWith("-")) {
    const cent = lese(text.slice(1));
    return cent === null ? null : -cent;
  }
  return lese(text);
}
