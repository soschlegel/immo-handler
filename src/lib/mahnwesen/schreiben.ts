// Zahlungserinnerung und Mahnung (Paket „kaution“): eigener Mustertext der App mit Versionskennung. Reine Funktionen;
// Geld nur über `euroText`. Muster ohne Rechtsberatung (so in Oberfläche und Hilfe); nicht aus fremden Formularen oder
// Mustertexten übernommen. Rechtsstand und Regeln zu Beträgen und Fristen: ./regeln.ts.
//
// Regeln des Texts:
// 1. Zahlungserinnerung freundlich, Mahnung bestimmt; beide mit Aufstellung der offenen Beträge je Monat, Summe, Datum
//    der Zahlungsfrist und Bankverbindung (wenn hinterlegt), und dem Satz „Sollte sich Ihre Zahlung mit diesem Schreiben
//    gekreuzt haben, betrachten Sie es bitte als gegenstandslos.“
// 2. Keine Mahngebühren, keine Verzugszinsen, keine Drohung und keine Ankündigung einer Kündigung; die Mahnung behält
//    weitere Rechte vor, ohne sie zu benennen.
// 3. Ein optionaler Zusatztext des Anwenders steht als eigener Absatz vor dem Schluss.
// 4. Mehrere Mieter und mehrere Vermieter werden alle genannt.
// 5. Verwendungszweck: bis drei Monate einzeln („Miete Oktober 2026, November 2026“), sonst „Miete Mai 2026 bis
//    Dezember 2026“.

import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { monatText } from "@/lib/mietkonto/stufen";
import { adresseText, briefRahmen, kontoText, mietsacheText, type Brief, type BriefBank, type BriefVermieter, type Mietsache } from "@/lib/schreiben/brief";
import type { MahnArt, OffenerPosten } from "./regeln";

export const MAHN_VORLAGE = { version: "1.1", stand: "23.12.2026" } as const;

export interface MahnEingabe {
  art: MahnArt;
  vermieter: BriefVermieter[];
  bank: BriefBank | null;
  mieter: string[];
  mietsache: Mietsache;
  datum: Date;
  /** Tag, zu dem das Mietkonto gerechnet ist (Paket „schreiben“; ohne Angabe das Datum) */
  standAm?: Date;
  fristBis: Date;
  posten: (OffenerPosten & { abrechnungsJahr?: number | null })[];
  /** Datum der vorangegangenen Zahlungserinnerung (nur Mahnung) */
  erinnerungVom: Date | null;
  /** „Konto geführt ab“ für den Übertrag */
  kontoAb: Date | null;
  zusatz: string | null;
}

/** Bezeichnung einer Forderung des Mietkontos im Schreiben. */
export function postenText(p: { schluessel: string; abrechnungsJahr?: number | null }, kontoAb: Date | null): string {
  const m = /^(\d{4})-(\d{2})$/.exec(p.schluessel);
  if (m) return `Miete ${monatText(Number(m[1]), Number(m[2]) - 1)}`;
  if (p.schluessel === "anfang") return kontoAb ? `Rückstand aus der Zeit vor dem ${formatiereDatum(kontoAb)}` : "Rückstand aus früherer Zeit";
  return p.abrechnungsJahr ? `Nachzahlung aus der Betriebskostenabrechnung ${p.abrechnungsJahr}` : "Nachzahlung aus einer Betriebskostenabrechnung";
}

export function baueMahnschreiben(e: MahnEingabe): Brief {
  const rahmen = briefRahmen(e);
  const summe = e.posten.reduce((s, p) => s + p.offenCent, 0);
  const frist = formatiereDatum(e.fristBis);
  const stand = formatiereDatum(e.standAm ?? e.datum);
  const ort = `${mietsacheText(e.mietsache)} in ${adresseText(e.mietsache)}`;
  const monate = e.posten.filter((p) => /^\d{4}-\d{2}$/.test(p.schluessel)).map((p) => postenText(p, null).replace("Miete ", ""));
  // Verwendungszweck kurz: bis drei Monate einzeln, sonst „von … bis …“
  const zweck = monate.length === 0 ? "„Mietrückstand“" : monate.length <= 3 ? `„Miete ${monate.join(", ")}“` : `„Miete ${monate[0]} bis ${monate.at(-1)}“`;
  const gekreuzt = "Sollte sich Ihre Zahlung mit diesem Schreiben gekreuzt haben, betrachten Sie es bitte als gegenstandslos.";
  const tabelle = {
    spalten: [
      { titel: "Forderung", anteil: 3 },
      { titel: "fällig am", anteil: 1.3 },
      { titel: "offen", anteil: 1.3, rechts: true },
    ],
    zeilen: e.posten.map((p) => [postenText(p, e.kontoAb), formatiereDatum(p.faelligAm), euroText(p.offenCent)]),
    summen: [["Offen insgesamt", euroText(summe)]] as [string, string][],
  };
  const zusatz = e.zusatz?.trim() ? [e.zusatz.trim()] : [];
  if (e.art === "ERINNERUNG") {
    return {
      ...rahmen,
      betreff: `Zahlungserinnerung – Miete für ${e.mietsache.bezeichnung}, ${e.mietsache.strasse}`,
      vorTabelle: [`beim Blick auf Ihr Mietkonto für ${ort} haben wir gesehen, dass die folgenden Beträge noch nicht bei uns eingegangen sind (Stand ${stand}):`],
      tabelle,
      nachTabelle: [
        `Vielleicht ist die Überweisung im Alltag untergegangen – das kann passieren. Wir bitten Sie, den offenen Betrag von ${euroText(summe)} bis zum ${frist} ${kontoText(e.bank)} zu überweisen und als Verwendungszweck ${zweck} anzugeben.`,
        gekreuzt,
        ...zusatz,
        "Haben Sie Fragen zu den Beträgen oder gibt es einen Grund für die Verzögerung, melden Sie sich gern bei uns.",
      ],
      fusszeile: `Mustertext Zahlungserinnerung ${MAHN_VORLAGE.version}, Stand ${MAHN_VORLAGE.stand}`,
    };
  }
  const einstieg = e.erinnerungVom
    ? `trotz unserer Zahlungserinnerung vom ${formatiereDatum(e.erinnerungVom)} sind für ${ort} die folgenden Beträge noch offen (Stand ${stand}):`
    : `für ${ort} sind die folgenden Beträge trotz Fälligkeit noch offen (Stand ${stand}):`;
  return {
    ...rahmen,
    betreff: `Mahnung – offene Miete für ${e.mietsache.bezeichnung}, ${e.mietsache.strasse}`,
    vorTabelle: [einstieg],
    tabelle,
    nachTabelle: [
      `Die Miete ist jeweils bis zum dritten Werktag des Monats zu zahlen. Bitte zahlen Sie den offenen Betrag von ${euroText(summe)} spätestens bis zum ${frist} ${kontoText(e.bank)} und geben Sie als Verwendungszweck ${zweck} an.`,
      gekreuzt,
      `Halten Sie einen der aufgeführten Beträge nicht für geschuldet, teilen Sie uns das bitte bis zum ${frist} mit.`,
      ...zusatz,
      "Weitere Rechte aus dem Mietverhältnis bleiben vorbehalten.",
    ],
    fusszeile: `Mustertext Mahnung ${MAHN_VORLAGE.version}, Stand ${MAHN_VORLAGE.stand}`,
  };
}
