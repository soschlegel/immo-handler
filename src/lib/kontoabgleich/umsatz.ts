// Umsätze aus einer gelesenen CSV-Datei bauen (Paket „konto“). Reine Funktionen.
//
// Regeln:
// - Texte werden bereinigt: Steuerzeichen entfernt, Leerraum zu einem Leerzeichen, außen gekürzt; Längen begrenzt.
// - Betrag: Spalte „Betrag“ mit Vorzeichen; mit Kennzeichen „Soll/Haben“ gilt S (oder „Soll“, „D“) als Ausgang;
//   bei getrennten Spalten Soll und Haben = Haben − |Soll|. Ein Betrag von 0 ist kein Umsatz (Zeile wird gemeldet).
// - IBAN der Gegenseite bzw. des eigenen Kontos zählt nur, wenn die Prüfziffer stimmt (sonst leer).
// - Zeilen ohne lesbares Datum oder ohne Betrag werden mit Zeilennummer gemeldet und nicht verarbeitet.

import { leseIban } from "@/lib/iban";
import type { CsvErgebnis } from "./csv-leser";
import type { Feld, Zuordnung } from "./spalten";
import { leseBetragIn, leseDatumIn, type BetragsFormat, type DatumsFormat } from "./werte";

export interface Umsatz {
  /** Zeilennummer in der Datei */
  nr: number;
  datum: Date;
  wertstellung: Date | null;
  /** positiv = Eingang, negativ = Ausgang */
  betragCent: number;
  gegenseite: string;
  zweck: string;
  buchungstext: string;
  iban: string | null;
  konto: string | null;
  /** Kategorie der Banking-App (nur schwacher Hinweis) */
  kategorie: string | null;
}

export interface Formate {
  datum: DatumsFormat;
  betrag: BetragsFormat;
}

/** Text bereinigen (siehe Dateikopf). */
export function bereinigeText(text: string, max = 500): string {
  return text.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function ibanOderNull(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  const e = leseIban(t);
  return e.ok ? e.iban : null;
}

export interface UmsatzErgebnis {
  umsaetze: Umsatz[];
  fehler: { nr: number; meldung: string }[];
}

export function baueUmsaetze(csv: Pick<CsvErgebnis, "zeilen">, z: Zuordnung, f: Formate): UmsatzErgebnis {
  const umsaetze: Umsatz[] = [];
  const fehler: UmsatzErgebnis["fehler"] = [];
  for (const zeile of csv.zeilen) {
    const zelle = (feld: Feld) => (z[feld] === undefined ? "" : (zeile.zellen[z[feld]!] ?? ""));
    const datum = leseDatumIn(zelle("buchungsdatum"), f.datum);
    if (!datum) {
      fehler.push({ nr: zeile.nr, meldung: "Buchungsdatum fehlt oder ist nicht lesbar." });
      continue;
    }
    let betrag: number | null;
    if (z.betrag !== undefined) {
      betrag = leseBetragIn(zelle("betrag"), f.betrag);
      const kz = zelle("sollHaben").trim().toUpperCase();
      if (betrag !== null && (kz === "S" || kz === "SOLL" || kz === "D")) betrag = -Math.abs(betrag);
      if (betrag !== null && (kz === "H" || kz === "HABEN" || kz === "C")) betrag = Math.abs(betrag);
    } else {
      const soll = zelle("soll").trim() ? leseBetragIn(zelle("soll"), f.betrag) : 0;
      const haben = zelle("haben").trim() ? leseBetragIn(zelle("haben"), f.betrag) : 0;
      betrag = soll === null || haben === null ? null : Math.abs(haben) - Math.abs(soll);
    }
    if (betrag === null) {
      fehler.push({ nr: zeile.nr, meldung: "Betrag fehlt oder ist nicht lesbar." });
      continue;
    }
    if (betrag === 0) {
      fehler.push({ nr: zeile.nr, meldung: "Betrag 0 – kein Umsatz." });
      continue;
    }
    const wert = zelle("wertstellung").trim();
    umsaetze.push({
      nr: zeile.nr,
      datum,
      wertstellung: wert ? leseDatumIn(wert, f.datum) : null,
      betragCent: betrag,
      gegenseite: bereinigeText(zelle("gegenseite"), 200),
      zweck: bereinigeText(zelle("zweck"), 500),
      buchungstext: bereinigeText(zelle("buchungstext"), 100),
      iban: ibanOderNull(zelle("iban")),
      konto: ibanOderNull(zelle("konto")),
      kategorie: bereinigeText(zelle("kategorie"), 100) || null,
    });
  }
  return { umsaetze, fehler };
}

/** Normalform des Verwendungszwecks für den Fingerabdruck: Kleinbuchstaben, nur Buchstaben und Ziffern. */
export function zweckNormal(zweck: string): string {
  return zweck
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]/g, "");
}

/** Normalform eines Namens (Gegenseite) für Regeln und Vergleiche. */
export const nameNormal = zweckNormal;

const z2 = (n: number) => String(n).padStart(2, "0");
const isoTag = (d: Date) => `${d.getUTCFullYear()}-${z2(d.getUTCMonth() + 1)}-${z2(d.getUTCDate())}`;

/**
 * Grundlage des Fingerabdrucks je Umsatz: Konto, Datum, Betrag, Gegen-IBAN, normalisierter Verwendungszweck und die
 * laufende Nummer gleicher Zeilen am selben Tag (so bleiben zwei gleiche Zahlungen am selben Tag zwei Umsätze, und
 * eine überlappende Datei ergibt dieselben Fingerabdrücke). Der Dienst bildet daraus einen HMAC.
 */
export function fingerabdruckGrundlagen(umsaetze: readonly Umsatz[]): string[] {
  const zaehler = new Map<string, number>();
  // Reihenfolge unabhängig von der Sortierung der Datei: gleiche Zeilen werden in Dateireihenfolge gezählt
  return umsaetze.map((u) => {
    const basis = [u.konto ?? "", isoTag(u.datum), String(u.betragCent), u.iban ?? "", zweckNormal(u.zweck)].join("|");
    const n = (zaehler.get(basis) ?? 0) + 1;
    zaehler.set(basis, n);
    return `${basis}|${n}`;
  });
}
