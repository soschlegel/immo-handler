// Kontoauszug einlesen (Paket „konto“): Datei → Umsätze in einem Schritt. Reine Funktion.
//
// Ablauf: CSV lesen (`csv-leser.ts`) → Spalten zuordnen (Profil, sonst automatisch) → Datums- und Betragsformat je
// Spalte bestimmen (vorgegeben oder eindeutig erkannt) → Umsätze bauen. Fehlt eine Angabe, liefert die Funktion
// statt der Umsätze, was der Anwender wählen muss (Spalten bzw. Format) – sie rät nicht.

import { leseCsv, type CsvErgebnis } from "./csv-leser";
import { kopfSignatur, ordneSpaltenZu, pruefeZuordnung, type Zuordnung } from "./spalten";
import { baueUmsaetze, type Formate, type Umsatz } from "./umsatz";
import { erkenneBetragsformat, erkenneDatumsformat, type BetragsFormat, type DatumsFormat } from "./werte";

export interface Vorgaben {
  zuordnung?: Zuordnung;
  datum?: DatumsFormat;
  betrag?: BetragsFormat;
}

export type EinleseErgebnis =
  | {
      art: "ok";
      csv: Omit<CsvErgebnis, "zeilen">;
      signatur: string;
      zuordnung: Zuordnung;
      formate: Formate;
      umsaetze: Umsatz[];
      fehler: { nr: number; meldung: string }[];
    }
  | { art: "spalten"; kopf: string[]; signatur: string; vorschlag: Zuordnung; fehlt: string[]; beispiel: string[] }
  | { art: "format"; kopf: string[]; signatur: string; zuordnung: Zuordnung; datum: DatumsFormat[] | null; betrag: BetragsFormat[] | null };

export function leseKontoauszug(bytes: Uint8Array, v: Vorgaben = {}): EinleseErgebnis {
  const csv = leseCsv(bytes);
  const signatur = kopfSignatur(csv.kopf);
  const zuordnung = v.zuordnung ?? ordneSpaltenZu(csv.kopf);
  const pruefung = pruefeZuordnung(zuordnung, csv.kopf.length);
  if (!pruefung.ok) {
    return { art: "spalten", kopf: csv.kopf, signatur, vorschlag: zuordnung, fehlt: pruefung.fehlt, beispiel: csv.zeilen[0]?.zellen ?? [] };
  }
  const spalte = (i: number | undefined) => (i === undefined ? [] : csv.zeilen.map((z) => z.zellen[i] ?? ""));
  const datumWahl = v.datum ? null : erkenneDatumsformat(spalte(zuordnung.buchungsdatum));
  const betragsWerte = [...spalte(zuordnung.betrag), ...spalte(zuordnung.soll), ...spalte(zuordnung.haben)];
  const betragWahl = v.betrag ? null : erkenneBetragsformat(betragsWerte);
  const datum = v.datum ?? (datumWahl?.art === "eindeutig" ? datumWahl.format : null);
  const betrag = v.betrag ?? (betragWahl?.art === "eindeutig" ? betragWahl.format : null);
  if (!datum || !betrag) {
    // „keins“ (nicht jeder Wert lesbar): alle Formate zur Wahl; kaputte Werte meldet danach baueUmsaetze je Zeile
    return {
      art: "format",
      kopf: csv.kopf,
      signatur,
      zuordnung,
      datum: datum ? null : datumWahl?.art === "mehrdeutig" ? datumWahl.formate : ["TT.MM.JJJJ", "TT.MM.JJ", "JJJJ-MM-TT", "TT/MM/JJJJ", "MM/TT/JJJJ"],
      betrag: betrag ? null : betragWahl?.art === "mehrdeutig" ? betragWahl.formate : ["de", "en"],
    };
  }
  const formate = { datum, betrag };
  const { umsaetze, fehler } = baueUmsaetze(csv, zuordnung, formate);
  return { art: "ok", csv: { zeichensatz: csv.zeichensatz, trennzeichen: csv.trennzeichen, kopf: csv.kopf, kaputt: csv.kaputt }, signatur, zuordnung, formate, umsaetze, fehler: [...csv.kaputt, ...fehler].sort((a, b) => a.nr - b.nr) };
}
