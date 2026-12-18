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
 * umlagefähiger Anteil minus Vorauszahlungen des Mieters. Null, wenn einer der Beträge fehlt.
 */
export function ergebnisVorschlag(
  art: AbrechnungsArt,
  werte: { gesamtCent: number | null; umlagefaehigCent: number | null; vorauszahlungenCent: number | null },
): number | null {
  const basis = art === "HAUSGELD" ? werte.gesamtCent : werte.umlagefaehigCent;
  if (basis === null || werte.vorauszahlungenCent === null) return null;
  return basis - werte.vorauszahlungenCent;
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
 * aus `vorauszahlungenCent` (z. B. aus dem Mietverhältnis), Ergebnis daraus. Eingegebene Werte bleiben.
 */
export function ergaenzeVorschlaege(
  art: AbrechnungsArt,
  eingabe: AbrechnungsBetraege,
  posten: PostenBetrag[],
  vorauszahlungenCent: number | null,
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
      ergebnisVorschlag(art, { gesamtCent, umlagefaehigCent, vorauszahlungenCent: vorauszahlungen }),
  };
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

/** Euro-Betrag mit Vorzeichen als Eingabe („-12,50“) → Cent; null, wenn ungültig. */
export function leseEuroMitVorzeichen(eingabe: string, lese: (s: string) => number | null): number | null {
  const text = eingabe.trim().replace(/^[−–]/, "-");
  if (text.startsWith("-")) {
    const cent = lese(text.slice(1));
    return cent === null ? null : -cent;
  }
  return lese(text);
}
