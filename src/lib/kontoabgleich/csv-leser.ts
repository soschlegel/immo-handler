// CSV-Leser für Kontoauszüge (Paket „konto“). Reine Funktionen, streng und klein.
//
// Regeln:
// - Zeichensatz: BOM für UTF-8 wird entfernt; UTF-16 (BOM FF FE / FE FF) wird abgelehnt. Gültiges UTF-8 gilt als
//   UTF-8, sonst Windows-1252 (so liefern deutsche Banken ältere Exporte).
// - Grenzen: höchstens `MAX_BYTES` Bytes und `MAX_ZEILEN` Datenzeilen, sonst Fehler (nichts wird halb eingelesen).
// - Trennzeichen: Semikolon, Komma, Tabulator oder senkrechter Strich – das Zeichen, das in den meisten der ersten 30
//   Zeilen (außerhalb von Anführungszeichen, mindestens 60 %) vorkommt; bei Gleichstand das mit mehr Spalten, dann
//   das Semikolon (deutsche Banken). Kein passendes Zeichen → Fehler.
// - Anführungszeichen nach RFC 4180 werden vertragen (verdoppelte Anführungszeichen, Trennzeichen und Zeilenumbrüche
//   in Anführungszeichen); eine nicht geschlossene Anführung ist ein Fehler. Zeilenenden CRLF, LF oder CR.
// - Kopfzeile: die erste der ersten 20 Zeilen mit den meisten bekannten Spaltennamen (Vorspann mancher Banken wird
//   übersprungen); ohne bekannte Namen die erste Zeile. Leere Zeilen werden übergangen.
// - Zeilen mit anderer Spaltenzahl als der Kopf sind „kaputt“: sie werden mit Zeilennummer gemeldet und nicht
//   verarbeitet (fehlende Zellen am Ende einer Zeile werden nicht aufgefüllt).

import { kopfTreffer } from "./spalten";

export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_ZEILEN = 20_000;
const KANDIDATEN = [";", ",", "\t", "|"] as const;
export type Trennzeichen = (typeof KANDIDATEN)[number];
export type Zeichensatz = "utf-8" | "windows-1252";

export class CsvFehler extends Error {}

export interface CsvZeile {
  /** Zeilennummer in der Datei (ab 1, Anfang der Zeile) */
  nr: number;
  zellen: string[];
}

export interface CsvErgebnis {
  zeichensatz: Zeichensatz;
  trennzeichen: Trennzeichen;
  kopf: string[];
  zeilen: CsvZeile[];
  kaputt: { nr: number; meldung: string }[];
}

/** Bytes → Text (siehe Dateikopf). */
export function dekodiere(bytes: Uint8Array): { text: string; zeichensatz: Zeichensatz } {
  if (bytes.length >= 2 && ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff))) {
    throw new CsvFehler("Die Datei ist in UTF-16 gespeichert. Bitte als UTF-8 oder „CSV (Trennzeichen-getrennt)“ exportieren.");
  }
  let start = 0;
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) start = 3;
  const rest = bytes.subarray(start);
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(rest), zeichensatz: "utf-8" };
  } catch {
    if (start === 3) throw new CsvFehler("Die Datei ist als UTF-8 gekennzeichnet, enthält aber ungültige Zeichen.");
    return { text: new TextDecoder("windows-1252").decode(rest), zeichensatz: "windows-1252" };
  }
}

/** Zerlegt Text nach RFC 4180 (tolerant bei Zeilenenden). Wirft bei offener Anführung. */
export function zerlege(text: string, trenn: string): CsvZeile[] {
  const zeilen: CsvZeile[] = [];
  let zelle = "";
  let zellen: string[] = [];
  let inAnf = false;
  let nr = 1;
  let zeilenStart = 1;
  let i = 0;
  const schliesse = () => {
    zellen.push(zelle);
    zelle = "";
    if (!(zellen.length === 1 && zellen[0] === "")) zeilen.push({ nr: zeilenStart, zellen });
    zellen = [];
  };
  while (i < text.length) {
    const c = text[i];
    if (inAnf) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          zelle += '"';
          i += 2;
          continue;
        }
        inAnf = false;
        i++;
        continue;
      }
      if (c === "\n" || (c === "\r" && text[i + 1] !== "\n")) nr++;
      zelle += c;
      i++;
      continue;
    }
    if (c === '"' && zelle.trim() === "") {
      inAnf = true;
      zelle = "";
      i++;
      continue;
    }
    if (c === trenn) {
      zellen.push(zelle);
      zelle = "";
      i++;
      continue;
    }
    if (c === "\r" || c === "\n") {
      schliesse();
      i += c === "\r" && text[i + 1] === "\n" ? 2 : 1;
      nr++;
      zeilenStart = nr;
      continue;
    }
    zelle += c;
    i++;
  }
  if (inAnf) throw new CsvFehler(`Anführungszeichen ab Zeile ${zeilenStart} wird nicht geschlossen.`);
  if (zelle !== "" || zellen.length > 0) schliesse();
  return zeilen;
}

/** Zählt das Zeichen außerhalb von Anführungszeichen in einer Zeile. */
function zaehleAusserhalb(zeile: string, zeichen: string): number {
  let n = 0;
  let inAnf = false;
  for (const c of zeile) {
    if (c === '"') inAnf = !inAnf;
    else if (!inAnf && c === zeichen) n++;
  }
  return n;
}

/** Trennzeichen erkennen (siehe Dateikopf). */
export function erkenneTrennzeichen(text: string): Trennzeichen {
  const proben = text.split(/\r\n|\n|\r/).filter((z) => z.trim() !== "").slice(0, 30);
  if (proben.length === 0) throw new CsvFehler("Die Datei ist leer.");
  let bestes: { t: Trennzeichen; anteil: number; anzahl: number } | null = null;
  for (const t of KANDIDATEN) {
    const zahlen = proben.map((z) => zaehleAusserhalb(z, t));
    // Anteil der Zeilen mit dem Zeichen; bei Gleichstand die größere häufigste Anzahl (Vorspann darf abweichen)
    const anteil = zahlen.filter((z) => z > 0).length / proben.length;
    const haeufig = new Map<number, number>();
    for (const z of zahlen) if (z > 0) haeufig.set(z, (haeufig.get(z) ?? 0) + 1);
    let anzahl = 0;
    let treffer = 0;
    for (const [a, h] of haeufig) if (h > treffer || (h === treffer && a > anzahl)) [anzahl, treffer] = [a, h];
    if (anzahl === 0 || anteil < 0.6) continue;
    if (!bestes || anteil > bestes.anteil + 0.001 || (Math.abs(anteil - bestes.anteil) <= 0.001 && anzahl > bestes.anzahl)) bestes = { t, anteil, anzahl };
  }
  if (!bestes) throw new CsvFehler("Kein Trennzeichen erkannt. Erwartet wird eine CSV-Datei mit Semikolon, Komma oder Tabulator.");
  return bestes.t;
}

/** Liest eine CSV-Datei vollständig (siehe Dateikopf). */
export function leseCsv(bytes: Uint8Array): CsvErgebnis {
  if (bytes.length === 0) throw new CsvFehler("Die Datei ist leer.");
  if (bytes.length > MAX_BYTES) throw new CsvFehler(`Die Datei ist zu groß (höchstens ${MAX_BYTES / 1024 / 1024} MB).`);
  const { text, zeichensatz } = dekodiere(bytes);
  if (text.includes("\u0000")) throw new CsvFehler("Die Datei ist keine Textdatei.");
  const trennzeichen = erkenneTrennzeichen(text);
  const alle = zerlege(text, trennzeichen);
  if (alle.length === 0) throw new CsvFehler("Die Datei ist leer.");
  let kopfIndex = 0;
  let besteTreffer = 0;
  for (let i = 0; i < Math.min(20, alle.length); i++) {
    const t = kopfTreffer(alle[i].zellen);
    if (t > besteTreffer) [kopfIndex, besteTreffer] = [i, t];
  }
  const kopf = alle[kopfIndex].zellen.map((z) => z.trim());
  const daten = alle.slice(kopfIndex + 1);
  if (daten.length > MAX_ZEILEN) throw new CsvFehler(`Die Datei hat zu viele Zeilen (höchstens ${MAX_ZEILEN}).`);
  const zeilen: CsvZeile[] = [];
  const kaputt: CsvErgebnis["kaputt"] = [];
  for (const z of daten) {
    if (z.zellen.every((c) => c.trim() === "")) continue;
    // Viele Banken hängen ein Trennzeichen ans Zeilenende: eine leere letzte Zelle zu viel wird vertragen.
    const zellen = z.zellen.length === kopf.length + 1 && z.zellen[z.zellen.length - 1].trim() === "" ? z.zellen.slice(0, -1) : z.zellen;
    if (zellen.length !== kopf.length) {
      kaputt.push({ nr: z.nr, meldung: `Zeile hat ${zellen.length} statt ${kopf.length} Spalten.` });
      continue;
    }
    zeilen.push({ nr: z.nr, zellen });
  }
  return { zeichensatz, trennzeichen, kopf, zeilen, kaputt };
}
