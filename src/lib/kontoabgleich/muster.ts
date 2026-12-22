// Muster im Verwendungszweck (Paket „konto“). Reine Funktionen, Geld in Cent. Tolerant bei Leerzeichen,
// Groß-/Kleinschreibung und Umschreibungen (ue/ü), aber streng: Jede Angabe muss genau einmal vorkommen und als
// deutscher Betrag („1.234,56“) lesbar sein, sonst gilt sie als nicht gefunden.
//
// Beispiele (erfunden):
// - Darlehensrate: „Darl-Leist. 6040000101 01.11.2026- 30.11.20 Saldo: 79.149,95 Tilg.: 116,48 Zins/Entg: 270,17“
//   → Nummer 6040000101, Saldo 79.149,95 €, Tilgung 116,48 €, Zins 270,17 €.
// - Hausgeld: „33.10000001-10.26 Hausgeld 686,56 Ruecklage 203,44 2 TEILBETRAEGE“ → Vertragsnummer 33.10000001,
//   Monat 10/2026, Hausgeld 686,56 €, Rücklage 203,44 €.
// - Grundsteuer: „501000000001/Grundsteuer Rate 2026“ → Kassenzeichen 501000000001, Jahr 2026.

const BETRAG = "(-?\\d{1,3}(?:\\.\\d{3})+,\\d{2}|-?\\d+,\\d{2})";

/** „79.149,95“ → 7914995 */
export function leseDeBetrag(text: string): number | null {
  const m = /^(-?)(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const cent = Number(m[2].replace(/\./g, "")) * 100 + Number(m[3]);
  return m[1] ? -cent : cent;
}

/** Genau ein Treffer eines Musters mit Betrag, sonst null. */
function einBetrag(zweck: string, label: string): number | null {
  const re = new RegExp(`${label}\\s*:?\\s*${BETRAG}`, "gi");
  const treffer = [...zweck.matchAll(re)];
  if (treffer.length !== 1) return null;
  return leseDeBetrag(treffer[0][1]);
}

/** Schlüssel (Darlehensnummer, Vertragsnummer, Kassenzeichen) in Normalform: nur Ziffern und Großbuchstaben. */
export function schluesselNormal(text: string): string {
  return text.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

export interface DarlehensAngaben {
  nummer: string | null;
  saldoCent: number | null;
  tilgungCent: number | null;
  zinsCent: number | null;
}

/** Ist der Verwendungszweck eine Darlehensrate? */
export function istDarlehensrate(zweck: string): boolean {
  return /\bdarl(?:ehen)?\b[-.\s]*(?:leist|rate|nr|konto)?|darlehensrate|\btilg(?:ung)?\b/i.test(zweck);
}

export function leseDarlehen(zweck: string): DarlehensAngaben {
  const nr = /\bdarl(?:ehen)?(?:s)?[-.\s]*(?:leist(?:ung)?|rate|nr|nummer|konto)?\.?\s*:?\s*(\d{6,20})\b/i.exec(zweck);
  return {
    nummer: nr ? nr[1] : null,
    saldoCent: einBetrag(zweck, "(?:neuer\\s+)?saldo"),
    tilgungCent: einBetrag(zweck, "tilg(?:ung)?\\.?"),
    zinsCent: einBetrag(zweck, "zins(?:en)?(?:\\s*\\/\\s*entg(?:elt)?\\.?)?"),
  };
}

export interface HausgeldAngaben {
  vertragsnummer: string | null;
  /** „JJJJ-MM“ */
  monat: string | null;
  hausgeldCent: number | null;
  ruecklageCent: number | null;
}

/** Vertragsnummer der Hausverwaltung: Zahl mit Punkten am Anfang, vor dem Bindestrich („33.10000001-…“). */
export function leseVertragsnummer(zweck: string): string | null {
  const m = /^\s*(\d{1,4}(?:[./]\d{2,12}){1,3})\s*-/.exec(zweck);
  return m ? m[1] : null;
}

export function leseHausgeld(zweck: string): HausgeldAngaben {
  const vertragsnummer = leseVertragsnummer(zweck);
  const monatM = /^\s*\d{1,4}(?:[./]\d{2,12}){1,3}\s*-\s*(\d{2})[./](\d{2}|\d{4})\b/.exec(zweck);
  let monat: string | null = null;
  if (monatM) {
    const m = Number(monatM[1]);
    const j = monatM[2].length === 2 ? 2000 + Number(monatM[2]) : Number(monatM[2]);
    if (m >= 1 && m <= 12) monat = `${j}-${String(m).padStart(2, "0")}`;
  }
  return {
    vertragsnummer,
    monat,
    hausgeldCent: einBetrag(zweck, "hausgeld"),
    ruecklageCent: einBetrag(zweck, "r(?:ue|ü)cklage"),
  };
}

export function istHausgeld(zweck: string): boolean {
  return /\bhausgeld\b|\bwohngeld\b/i.test(zweck);
}

export function istSonderumlage(zweck: string): boolean {
  return /sonderumlage/i.test(zweck);
}

/** Abrechnungsergebnis der Hausverwaltung (Jahresabrechnung); Jahr, falls genannt. */
export function leseWegErgebnis(zweck: string): { treffer: boolean; jahr: number | null } {
  const treffer = /(?:weg|jahres|hausgeld)[-\s]*abrechnung|abrechnungsergebnis|abrechnungsspitze/i.test(zweck);
  const j = /\b(20\d{2})\b/.exec(zweck);
  return { treffer, jahr: j ? Number(j[1]) : null };
}

/** Zahlung zur Nebenkostenabrechnung: Stichwort und Jahr („Nebenkostenabrechnung 2024“, „NK-Abrechnung 2024“). */
export function leseNkAbrechnung(zweck: string): { treffer: boolean; jahr: number | null } {
  const m = /(?:neben|betriebs)kosten[-\s]*abrechnung|\bnk[-\s]*abrechnung|\bbk[-\s]*abrechnung|nachzahlung\s+(?:neben|betriebs)kosten/i.exec(zweck);
  if (!m) return { treffer: false, jahr: null };
  const nach = zweck.slice(m.index);
  const j = /(?:^|\D)(20\d{2})(?!\d)/.exec(nach) ?? /(?:^|\D)(20\d{2})(?!\d)/.exec(zweck);
  return { treffer: true, jahr: j ? Number(j[1]) : null };
}

export function nenntMiete(zweck: string): boolean {
  return /\bmiete\b|\bmiete\s*\+|\bwarmmiete|\bkaltmiete|\bmietzahlung/i.test(zweck);
}

export interface GrundsteuerAngaben {
  treffer: boolean;
  kassenzeichen: string | null;
  jahr: number | null;
}

export function leseGrundsteuer(zweck: string): GrundsteuerAngaben {
  const treffer = /grundsteuer|grundbesitzabgabe/i.test(zweck);
  if (!treffer) return { treffer, kassenzeichen: null, jahr: null };
  const kz =
    /kassenz(?:eichen)?\.?\s*:?\s*([0-9][0-9./-]{4,30}[0-9])/i.exec(zweck) ??
    /^\s*([0-9][0-9./-]{4,30}[0-9])\s*\/?\s*(?:grundsteuer|grundbesitz)/i.exec(zweck) ??
    /(?:^|\s)(\d{6,20})(?:\s|\/|$)/.exec(zweck);
  const j = /\b(20\d{2})\b/.exec(zweck.replace(kz?.[1] ?? "\uE000", " "));
  return { treffer, kassenzeichen: kz ? kz[1] : null, jahr: j ? Number(j[1]) : null };
}

export function istKaution(zweck: string): boolean {
  return /kaution|mietsicherheit|mietkaution/i.test(zweck);
}

/** Zinsen und Steuern der Bank (gehören nicht zur Vermietung). */
export function istBankzins(zweck: string, gegenseiteOhneIban: boolean): boolean {
  if (!gegenseiteOhneIban) return false;
  return /\bhabenzins|\bzinsgutschrift|\bkapitalertragsteuer|\bsolidarit(?:ae|ä)tszuschlag|\bkirchensteuer|\babgeltungsteuer|\bkontofuehrung|\bkontoführung|\bentgelt/i.test(zweck);
}
