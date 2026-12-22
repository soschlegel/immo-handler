// CSV des Steuer-Reports (nur über die Web-Sitzung, Route /api/finanzen/steuer-report). Reine Funktion.
// Abschnitte: Zusammenfassung je Bereich, Summen nach Kategorie, einzelne Buchungen mit Beleg; seit Paket „steuer“
// dazu „Bitte prüfen“ und die Gliederung in Anlehnung an die Anlage V (je Bereich und gesamt eine Zeile je Posten mit
// Seite, Rubrik, Betrag, Rechenweg und Beleg-Id, dazu Summen je Rubrik, Einnahmen, Werbungskosten, Überschuss).
// Die vorhandenen Abschnitte und Spalten bleiben unverändert; neue stehen am Ende. Paket „hinweise“: „Bitte prüfen“ bleibt
// je Einheit bzw. Fall eine Zeile (Reihenfolge wie die gebündelte Liste, `buendleHinweise`) mit den neuen Spalten
// „Art“ (Schlüssel, z. B. afaFehlt), „Zusammenfassung“ (Titel der gebündelten Zeile, sonst leer) und Einheit- bzw. Objekt-Id.
// Texte aus der Datenbank werden gegen CSV-Injection entschärft (src/lib/csv.ts); Beträge sind eigene Zahlen.

import { baueCsv, centZelle, type CsvZelle } from "./csv";
import { formatiereDatum } from "./datum";
import { formatiereAnteil } from "./eigentum";

import { ART_BEZEICHNUNG, KATEGORIE_BEZEICHNUNG } from "./finanzen";
import { STEUERERMAESSIGUNG_TEXT, type Bereich, type SteuerReport, type Summen } from "./steuer-report";
import type { Gliederung } from "./steuer/gliederung";
import { buendleHinweise } from "./steuer/hinweise";
import { SEITE_TEXT } from "./steuer/rubriken";

/** Texte mit geschütztem Leerzeichen (Beträge in „So gerechnet“) für CSV mit normalem Leerzeichen. */
const csvText = (t: string | null | undefined) => (t ? t.replace(/\u00a0/g, " ") : t);

/** Paket „steuer“: Gliederung eines Bereichs als Zeilen (Posten, Summe je Rubrik, Summen der Seiten, Überschuss). */
function gliederungZeilen(titel: string, g: Gliederung): CsvZelle[][] {
  const zeilen: CsvZelle[][] = [];
  for (const r of g.rubriken) {
    for (const p of r.posten) {
      zeilen.push([titel, SEITE_TEXT[r.seite], r.text, p.text, centZelle(p.cent), csvText(p.soGerechnet), p.buchungId, p.beleg?.id, p.vorlaeufig ? "vorläufig" : null]);
    }
    zeilen.push([titel, SEITE_TEXT[r.seite], r.text, "Summe", centZelle(r.cent), null, null, null, null]);
  }
  zeilen.push([titel, SEITE_TEXT.einnahmen, "Summe Einnahmen", "Summe", centZelle(g.einnahmenCent), null, null, null, null]);
  zeilen.push([titel, SEITE_TEXT.werbungskosten, "Summe Werbungskosten", "Summe", centZelle(g.werbungskostenCent), null, null, null, null]);
  zeilen.push([titel, "Ergebnis", "Überschuss", "Summe", centZelle(g.ueberschussCent), null, null, null, null]);
  return zeilen;
}

/** CSV bleibt wie bisher: Anteil mit normalem Leerzeichen („50 %“), nicht der Anzeige-Schreibweise. */
const anteilCsv = (bp: number) => formatiereAnteil(bp).replace("\u00a0", " ");

function zusammenfassung(titel: string, s: Summen & { anteilBasispunkte?: number }): CsvZelle[] {
  const zeile: CsvZelle[] = [titel, centZelle(s.einnahmenCent), centZelle(s.ausgabenCent), centZelle(s.grundsteuerCent), centZelle(s.ueberschussCent)];
  return s.anteilBasispunkte === undefined ? zeile : [...zeile, anteilCsv(s.anteilBasispunkte)];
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
  // Report je Eigentümer (Paket „eigentuemer“): Kopf nennt ihn, Spalte „Anteil“ jeweils als letzte.
  const e = r.eigentuemer;
  const anteil = (bp: number | undefined): CsvZelle[] => (e && bp !== undefined ? [anteilCsv(bp)] : []);
  const zeilen: CsvZelle[][] = [
    [e ? `Steuer-Report ${r.jahr} – Eigentümer: ${e.name}` : `Steuer-Report ${r.jahr}`],
    ...(e ? [["Beträge mit dem Anteil des Eigentümers am jeweiligen Ort gerechnet (ganze Cent, Restcent nach festem Verfahren)."]] : []),
    ["Nur steuerrelevante Buchungen. Buchungen am Wohnobjekt sind nicht auf Einheiten verteilt; hat das Objekt nur eine Einheit, zählen sie wie deren Buchungen."],
    ["Selbst genutzte Zeiträume zählen nicht: Ausgaben und Grundsteuer einer Einheit anteilig nach Tagen ohne Selbstnutzung, Einnahmen voll."],
    [],
    ["Zusammenfassung"],
    ["Bereich", "Einnahmen", "Ausgaben", "davon Grundsteuer (erfasst)", "Überschuss", ...(e ? ["Anteil"] : [])],
    ...bereiche.map((b) => zusammenfassung(b.titel, b)),
    zusammenfassung("Gesamt", r.gesamt),
    [],
    ["Nach Kategorie"],
    ["Bereich", "Art", "Kategorie", "Betrag"],
    ...bereiche.flatMap((b) => kategorien(b.titel, b)),
    [],
    ["Buchungen"],
    ["Datum", "Bereich", "Art", "Kategorie", "Betrag", "Beschreibung", "Beleg", "Beleg-Id", ...(e ? ["Anteil"] : [])],
    ...r.buchungen.map((b) => [
      formatiereDatum(b.datum),
      b.bereichTitel,
      ART_BEZEICHNUNG[b.art],
      KATEGORIE_BEZEICHNUNG[b.kategorie],
      centZelle(b.betragCent),
      b.beschreibung,
      b.beleg?.titel,
      b.beleg?.id,
      ...anteil(b.anteilBasispunkte),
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
    // Spalten 1–6 wie bisher; „Herkunft“ kam mit Paket „steuer“ als letzte Spalte dazu.
    zeilen.push([], ["Selbst genutzt: § 35a EStG (Posten der Hausgeldabrechnungen und Buchungen, volle Beträge)"]);
    zeilen.push(["Einheit", "Selbst genutzte Tage", "Posten", "Kennzeichen", "Betrag", "Lohnanteil", "Herkunft"]);
    for (const s of r.selbstgenutzt) {
      const tage = `${s.anteil.selbstTage}/${s.anteil.jahrestage}`;
      for (const p of s.posten) {
        zeilen.push([
          s.titel,
          tage,
          p.bezeichnung,
          STEUERERMAESSIGUNG_TEXT[p.steuerermaessigung],
          centZelle(p.betragCent),
          p.lohnanteilCent === null ? null : centZelle(p.lohnanteilCent),
          "Hausgeldabrechnung",
        ]);
      }
      for (const b of s.buchungen) {
        zeilen.push([
          s.titel,
          tage,
          `${formatiereDatum(b.datum)} ${b.beschreibung ?? KATEGORIE_BEZEICHNUNG[b.kategorie]}`,
          STEUERERMAESSIGUNG_TEXT[b.steuerermaessigung],
          centZelle(b.betragCent),
          b.lohnanteilCent === null ? null : centZelle(b.lohnanteilCent),
          b.amObjekt ? "Buchung am Objekt" : "Buchung",
        ]);
      }
      for (const z of s.summen) {
        zeilen.push([
          s.titel,
          tage,
          `Summe ${STEUERERMAESSIGUNG_TEXT[z.steuerermaessigung]}`,
          STEUERERMAESSIGUNG_TEXT[z.steuerermaessigung],
          centZelle(z.betragCent),
          centZelle(z.lohnanteilCent),
          "Summe",
        ]);
      }
    }
  }
  // Paket „steuer“: Bitte prüfen und Gliederung (neue Abschnitte am Ende)
  if (r.pruefen.length > 0) {
    zeilen.push([], ["Bitte prüfen"], ["Bereich", "Hinweis", "Fundstelle", "Art", "Zusammenfassung", "Einheit-Id", "Objekt-Id"]);
    for (const z of buendleHinweise(r.pruefen).zeilen) {
      const [punkte, zusammen] = z.typ === "einzeln" ? [[z.punkt], null] : [z.punkte, z.titel];
      for (const p of punkte) zeilen.push([p.titel, csvText(p.text), p.fundstelle, p.art, zusammen, p.wohnungId, p.wohnobjektId]);
    }
  }
  zeilen.push(
    [],
    ["Gliederung in Anlehnung an die Anlage V (ohne Zeilennummern; Überschlag, keine Steuerberatung)"],
    ["Bereich", "Seite", "Rubrik", "Posten", "Betrag", "So gerechnet", "Buchungs-Id", "Beleg-Id", "Vermerk"],
    ...bereiche.flatMap((b) => gliederungZeilen(b.titel, b.gliederung)),
    ...gliederungZeilen("Gesamt", r.gesamt.gliederung),
  );
  return baueCsv(zeilen);
}

/** Dateiname des Downloads. */
export function steuerReportDateiname(jahr: number, eigentuemer?: string): string {
  const zusatz = eigentuemer ? `-${eigentuemer.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 40)}` : "";
  return `steuer-report-${jahr}${zusatz}.csv`;
}
