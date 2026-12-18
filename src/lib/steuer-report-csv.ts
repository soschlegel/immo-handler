// CSV des Steuer-Reports (nur über die Web-Sitzung, Route /api/finanzen/steuer-report). Reine Funktion.
// Abschnitte: Zusammenfassung je Bereich, Summen nach Kategorie, einzelne Buchungen mit Beleg.
// Texte aus der Datenbank werden gegen CSV-Injection entschärft (src/lib/csv.ts); Beträge sind eigene Zahlen.

import { baueCsv, centZelle, type CsvZelle } from "./csv";
import { formatiereDatum } from "./datum";
import { ART_BEZEICHNUNG, KATEGORIE_BEZEICHNUNG } from "./finanzen";
import type { Bereich, SteuerReport, Summen } from "./steuer-report";

function zusammenfassung(titel: string, s: Summen): CsvZelle[] {
  return [titel, centZelle(s.einnahmenCent), centZelle(s.ausgabenCent), centZelle(s.grundsteuerCent), centZelle(s.ueberschussCent)];
}

function kategorien(titel: string, s: Summen): CsvZelle[][] {
  return [
    ...s.einnahmen.map((k) => [titel, ART_BEZEICHNUNG.EINNAHME, KATEGORIE_BEZEICHNUNG[k.kategorie], centZelle(k.cent)]),
    ...s.ausgaben.map((k) => [titel, ART_BEZEICHNUNG.AUSGABE, KATEGORIE_BEZEICHNUNG[k.kategorie], centZelle(k.cent)]),
    ...(s.grundsteuerCent > 0
      ? [[titel, ART_BEZEICHNUNG.AUSGABE, "Grundsteuer (erfasst, nicht gebucht)", centZelle(s.grundsteuerCent)]]
      : []),
  ];
}

export function steuerReportCsv(r: SteuerReport): string {
  const bereiche: Bereich[] = [...r.wohnungen, ...r.objekte];
  const zeilen: CsvZelle[][] = [
    [`Steuer-Report ${r.jahr}`],
    ["Nur steuerrelevante Buchungen. Buchungen am Wohnobjekt sind nicht auf Wohnungen verteilt."],
    [],
    ["Zusammenfassung"],
    ["Bereich", "Einnahmen", "Ausgaben", "davon Grundsteuer (erfasst)", "Überschuss"],
    ...bereiche.map((b) => zusammenfassung(b.titel, b)),
    zusammenfassung("Gesamt", r.gesamt),
    [],
    ["Nach Kategorie"],
    ["Bereich", "Art", "Kategorie", "Betrag"],
    ...bereiche.flatMap((b) => kategorien(b.titel, b)),
    [],
    ["Buchungen"],
    ["Datum", "Bereich", "Art", "Kategorie", "Betrag", "Beschreibung", "Beleg", "Beleg-Id"],
    ...r.buchungen.map((b) => [
      formatiereDatum(b.datum),
      b.bereichTitel,
      ART_BEZEICHNUNG[b.art],
      KATEGORIE_BEZEICHNUNG[b.kategorie],
      centZelle(b.betragCent),
      b.beschreibung,
      b.beleg?.titel,
      b.beleg?.id,
    ]),
  ];
  const hinweise = bereiche.filter((b) => b.grundsteuer && !b.grundsteuer.gezaehlt);
  if (hinweise.length > 0) {
    zeilen.push([], ["Hinweise"]);
    for (const b of hinweise) {
      zeilen.push([`${b.titel}: Grundsteuer ist als Buchung erfasst, der erfasste Jahresbetrag zählt nicht zusätzlich.`]);
    }
  }
  return baueCsv(zeilen);
}

/** Dateiname des Downloads. */
export function steuerReportDateiname(jahr: number): string {
  return `steuer-report-${jahr}.csv`;
}
