// CSV des Steuer-Reports (nur über die Web-Sitzung, Route /api/finanzen/steuer-report). Reine Funktion.
// Abschnitte: Zusammenfassung je Bereich, Summen nach Kategorie, einzelne Buchungen mit Beleg.
// Texte aus der Datenbank werden gegen CSV-Injection entschärft (src/lib/csv.ts); Beträge sind eigene Zahlen.

import { baueCsv, centZelle, type CsvZelle } from "./csv";
import { formatiereDatum } from "./datum";
import { ART_BEZEICHNUNG, KATEGORIE_BEZEICHNUNG } from "./finanzen";
import { STEUERERMAESSIGUNG_TEXT, type Bereich, type SteuerReport, type Summen } from "./steuer-report";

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
    ["Selbst genutzte Zeiträume zählen nicht: Ausgaben und Grundsteuer einer Einheit anteilig nach Tagen ohne Selbstnutzung, Einnahmen voll."],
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
  const anteilig = bereiche.filter((b) => b.selbstnutzung);
  if (anteilig.length > 0) {
    if (hinweise.length === 0) zeilen.push([], ["Hinweise"]);
    for (const b of anteilig) {
      const s = b.selbstnutzung!;
      zeilen.push([
        `${b.titel}: selbst genutzt an ${s.selbstTage} von ${s.jahrestage} Tagen; Ausgaben und Grundsteuer anteilig ${s.tage}/${s.jahrestage} Tage (Beträge der Buchungen bereits anteilig).`,
      ]);
    }
  }
  if (r.selbstgenutzt.length > 0) {
    zeilen.push([], ["Selbst genutzt: § 35a EStG (Posten der Hausgeldabrechnungen, volle Beträge)"]);
    zeilen.push(["Einheit", "Selbst genutzte Tage", "Posten", "Kennzeichen", "Betrag", "Lohnanteil"]);
    for (const s of r.selbstgenutzt) {
      for (const p of s.posten) {
        zeilen.push([
          s.titel,
          `${s.anteil.selbstTage}/${s.anteil.jahrestage}`,
          p.bezeichnung,
          STEUERERMAESSIGUNG_TEXT[p.steuerermaessigung],
          centZelle(p.betragCent),
          p.lohnanteilCent === null ? null : centZelle(p.lohnanteilCent),
        ]);
      }
    }
  }
  return baueCsv(zeilen);
}

/** Dateiname des Downloads. */
export function steuerReportDateiname(jahr: number): string {
  return `steuer-report-${jahr}.csv`;
}
