// Anschreiben zur Nebenkostenabrechnung (Pakete „nebenkosten“ und „schreiben2“): eigener Mustertext der App mit
// Versionskennung, aus dem das PDF gesetzt wird. Reine Funktionen; Geld nur über `euroText`.
//
// Der Text ist ein Muster ohne Rechtsberatung (so in Oberfläche und Hilfe). Er stammt nicht aus fremden Formularen
// oder Mustertexten. Rechtsstand (nachgelesen am 24.12.2026 auf gesetze-im-internet.de): § 556 Abs. 3 BGB
// (Einwendungen bis zum Ablauf des zwölften Monats nach Zugang), § 556 Abs. 4 BGB (Einsicht in die Belege, auch
// elektronisch), § 560 Abs. 4 BGB (Anpassung der Vorauszahlungen durch Erklärung in Textform).
//
// Regeln:
// 1. Umfasst die Mietzeit nicht den ganzen Abrechnungszeitraum, nennen Betreff, Kopfzeile, Titel und Verwendungszweck die
//    Mietzeit, und ein Satz erklärt, dass der Mieter nur seinen Teil trägt.
//    Beispiel: 01.03.–31.12.2025 → „Betriebskosten 01.03. bis 31.12.2025, WE 12“; ganzes Jahr → „Betriebskosten 2025, WE 12“.
// 2. Kurze Rechnung: Betriebskosten, abzüglich CO2-Anteil des Vermieters (nur wenn > 0), abzüglich Vorauszahlungen, Ergebnis.
// 3. Ergebnis > 0: Nachzahlung bis zum Zahlungsziel mit Bankverbindung und Verwendungszweck; < 0: Guthaben, Erstattung bis
//    zum Zahlungsziel, mit der Bankverbindung des Vermieters, wenn hinterlegt; = 0: nichts zu zahlen.
// 4. Wurde bei einem Mieterwechsel ersatzweise nach Gradtagen oder Tagen geteilt, sagt das Schreiben es.
// 5. Der Absatz zur neuen Vorauszahlung erscheint nur, wenn der Anwender ihn mit Datum und Betrag wählt.
// 6. Alle Mieter und alle Vermieter werden genannt; „ich“ bzw. „wir“, Anrede, Absender, Kontakt: `src/lib/schreiben/`.
// 7. Nach Mietende geht das Schreiben an die Anschrift nach Auszug (`empfaengerAnschrift`).

import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { EINHEIT_ART_TEXT } from "@/lib/nutzung";
import { bankText, briefForm, briefRahmen, kontaktSatz, kontoText, saetze, type Brief, type BriefBank, type BriefMieter, type BriefVermieter, type Mietsache } from "@/lib/schreiben/brief";
import type { Anschrift } from "@/lib/schreiben/empfaenger";
import { tage, type Zeitraum } from "./zeit";

// 2.0 (Paket „schreiben2“): Anschreiben und Aufstellung neu aufgebaut (Ich-/Wir-Form, Mietzeit, kurze Rechnung).
export const SCHREIBEN_VORLAGE = { version: "2.0", stand: "24.12.2026" } as const;

export interface SchreibenEingabe {
  vermieter: BriefVermieter[];
  bank: BriefBank | null;
  mieter: BriefMieter[];
  mietsache: Mietsache;
  zeitraum: Zeitraum;
  mietzeit: Zeitraum | null;
  /** Kosten des Mieters vor Abzug des CO2-Anteils */
  kostenCent: number;
  co2AbzugCent: number;
  vorauszahlungenCent: number;
  /** Zusatz zu den Vorauszahlungen, z. B. „10 × 120,00 €“ */
  vorauszahlungenText?: string | null;
  ergebnisCent: number;
  datum: Date;
  faelligAm: Date;
  ersatzAufteilung: boolean;
  neueVorauszahlung: { ab: Date; betragCent: number; bisherCent: number | null } | null;
  /** Anschrift im Anschriftfeld laut `empfaengerAnschrift` (src/lib/schreiben/empfaenger.ts); ohne Angabe die Mietsache */
  empfaenger?: Anschrift;
  /** Anlagen außer der Aufstellung, z. B. „Einzelabrechnung des Messdienstes 2025“ */
  anlagen?: string[];
}

const gleich = (a: Zeitraum, b: Zeitraum) => a.von.getTime() === b.von.getTime() && a.bis.getTime() === b.bis.getTime();

/** Umfasst die Mietzeit nur einen Teil des Abrechnungszeitraums (Regel 1)? */
export function istTeilMietzeit(zeitraum: Zeitraum, mietzeit: Zeitraum | null): mietzeit is Zeitraum {
  return mietzeit !== null && !gleich(zeitraum, mietzeit);
}

/** Zeitraum, den das Schreiben nennt: die Mietzeit bei Teil-Mietzeit, sonst der Abrechnungszeitraum. */
export function genannterZeitraum(zeitraum: Zeitraum, mietzeit: Zeitraum | null): Zeitraum {
  return istTeilMietzeit(zeitraum, mietzeit) ? mietzeit : zeitraum;
}

/** „01.03.2025 bis 31.12.2025“ */
export function vonBis(z: Zeitraum): string {
  return `${formatiereDatum(z.von)} bis ${formatiereDatum(z.bis)}`;
}

/** Kalenderjahr eines Zeitraums, der genau eins umfasst, sonst null. */
export function ganzesJahr(z: Zeitraum): number | null {
  const jahr = z.von.getUTCFullYear();
  return z.von.getTime() === Date.UTC(jahr, 0, 1) && z.bis.getTime() === Date.UTC(jahr, 11, 31) ? jahr : null;
}

/** Kurz: „2025“, „01.03. bis 31.12.2025“ bzw. „01.07.2024 bis 30.06.2025“. */
export function zeitraumKurz(z: Zeitraum): string {
  const jahr = ganzesJahr(z);
  if (jahr !== null) return String(jahr);
  const von = formatiereDatum(z.von);
  return `${z.von.getUTCFullYear() === z.bis.getUTCFullYear() ? von.slice(0, 6) : von} bis ${formatiereDatum(z.bis)}`;
}

/** Verwendungszweck der Nachzahlung (Regel 1). */
export function verwendungszweck(e: { zeitraum: Zeitraum; mietzeit: Zeitraum | null; bezeichnung: string }): string {
  return `Betriebskosten ${zeitraumKurz(genannterZeitraum(e.zeitraum, e.mietzeit))}, ${e.bezeichnung}`;
}

/** „Wohnung: Lindenallee 12, App. 3 (WE 12), 22041 Hamburg“; ein Haus mit der Bezeichnung „Haus“ ohne Klammer. */
export function mietsacheZeile(m: Mietsache): string {
  const art = EINHEIT_ART_TEXT[m.art];
  const name = m.bezeichnung.trim();
  return `${art}: ${m.strasse}${name && name !== art ? ` (${name})` : ""}, ${m.plz} ${m.ort}`;
}

/** Baut das Anschreiben (Regeln 1–7). */
export function baueSchreiben(e: SchreibenEingabe): Brief {
  const { form, f } = briefForm(e.vermieter);
  const zeitraum = genannterZeitraum(e.zeitraum, e.mietzeit);
  const teil = istTeilMietzeit(e.zeitraum, e.mietzeit);
  const titel = `Betriebskostenabrechnung ${vonBis(zeitraum)}`;
  const faellig = formatiereDatum(e.faelligAm);
  const minus = (cent: number) => `− ${euroText(cent)}`;

  const einstieg = saetze(
    teil
      ? `hiermit ${f("rechne ich", "rechnen wir")} die Betriebskosten für Ihre Mietzeit vom ${vonBis(zeitraum)} ab.`
      : `hiermit ${f("rechne ich", "rechnen wir")} die Betriebskosten für die Zeit vom ${vonBis(zeitraum)} ab.`,
    teil && `Die Kosten liegen für den ganzen Abrechnungszeitraum vom ${vonBis(e.zeitraum)} vor; Sie tragen davon nur den Teil, der auf Ihre Mietzeit (${tage(zeitraum)} Tage) entfällt.`,
    "Welche Kosten angefallen sind und wie sie verteilt wurden, zeigt die beigefügte Aufstellung.",
  );

  const ergebnis: [string, string] =
    e.ergebnisCent > 0 ? ["Nachzahlung", euroText(e.ergebnisCent)] : e.ergebnisCent < 0 ? ["Guthaben", euroText(-e.ergebnisCent)] : ["Ergebnis", euroText(0)];
  const rechnung = [
    ["Ihre Betriebskosten", euroText(e.kostenCent)],
    ...(e.co2AbzugCent > 0 ? [["abzüglich Anteil des Vermieters an den CO2-Kosten", minus(e.co2AbzugCent)]] : []),
    [`abzüglich Ihrer Vorauszahlungen${e.vorauszahlungenText ? ` (${e.vorauszahlungenText})` : ""}`, minus(e.vorauszahlungenCent)],
  ];

  const nach: string[] = [];
  if (e.ergebnisCent > 0) {
    nach.push(
      `Bitte überweisen Sie die Nachzahlung von ${euroText(e.ergebnisCent)} bis zum ${faellig} ${kontoText(e.bank)}. Geben Sie als Verwendungszweck bitte „${verwendungszweck({ zeitraum: e.zeitraum, mietzeit: e.mietzeit, bezeichnung: e.mietsache.bezeichnung })}“ an.`,
    );
  } else if (e.ergebnisCent < 0) {
    nach.push(
      saetze(
        `Das Guthaben von ${euroText(-e.ergebnisCent)} ${f("erstatte ich", "erstatten wir")} Ihnen bis zum ${faellig}.`,
        `Hat sich Ihre Bankverbindung geändert, geben Sie ${f("mir", "uns")} bitte Bescheid.`,
        e.bank && `${f("Meine", "Unsere")} Bankverbindung: ${bankText(e.bank)}.`,
      ),
    );
  } else {
    nach.push("Ihre Vorauszahlungen decken die Kosten genau. Es ist nichts nachzuzahlen und nichts zu erstatten.");
  }
  if (e.neueVorauszahlung) {
    const bisher = e.neueVorauszahlung.bisherCent !== null ? ` statt bisher ${euroText(e.neueVorauszahlung.bisherCent)}` : "";
    nach.push(
      `Auf Grundlage dieser Abrechnung ${f("passe ich", "passen wir")} Ihre monatliche Vorauszahlung auf die Betriebskosten an (§ 560 Abs. 4 BGB): Ab dem ${formatiereDatum(e.neueVorauszahlung.ab)} beträgt sie ${euroText(e.neueVorauszahlung.betragCent)}${bisher}. Die Kaltmiete bleibt unverändert.`,
    );
  }
  if (e.ersatzAufteilung) {
    nach.push(
      "Für einen Teil der verbrauchsabhängigen Kosten lag zu Beginn bzw. Ende Ihrer Mietzeit keine verwertbare Zwischenablesung vor. Diese Kosten sind deshalb, wie in der Aufstellung vermerkt, ersatzweise nach Gradtagen bzw. nach Tagen aufgeteilt.",
    );
  }
  nach.push(
    `Die Rechnungen und übrigen Belege zu dieser Abrechnung können Sie einsehen (§ 556 Abs. 4 BGB); auf Wunsch ${f("stelle ich", "stellen wir")} sie Ihnen auch elektronisch bereit. Einwendungen gegen die Abrechnung teilen Sie ${f("mir", "uns")} bitte spätestens bis zum Ablauf des zwölften Monats nach Zugang dieses Schreibens mit (§ 556 Abs. 3 BGB).`,
  );
  nach.push(saetze(`Haben Sie Fragen zu dieser Abrechnung, melden Sie sich gern bei ${f("mir", "uns")}.`, kontaktSatz(e.vermieter, form)));

  return {
    ...briefRahmen({ ...e, titel }),
    betreff: `Betriebskostenabrechnung für die Zeit vom ${vonBis(zeitraum)}`,
    unterzeile: mietsacheZeile(e.mietsache),
    vorTabelle: [einstieg],
    tabelle: { schlicht: true, spalten: [{ titel: "", anteil: 4.4 }, { titel: "", anteil: 1.3, rechts: true }], zeilen: rechnung, summen: [ergebnis] },
    nachTabelle: nach,
    anlagen: ["Aufstellung der Betriebskosten", ...(e.anlagen ?? [])],
    vorlage: `Mustertext Betriebskostenabrechnung ${SCHREIBEN_VORLAGE.version}, Stand ${SCHREIBEN_VORLAGE.stand}`,
  };
}
