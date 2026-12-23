// Schreiben zur Nebenkostenabrechnung (Paket „nebenkosten“): eigener Mustertext der App mit Versionskennung, aus dem
// das PDF gesetzt wird. Reine Funktionen; Geld nur über `euroText`.
//
// Der Text ist ein Muster ohne Rechtsberatung (so in Oberfläche und Hilfe). Er stammt nicht aus fremden Formularen
// oder Mustertexten. Rechtsstand (nachgelesen am 22.12.2026 auf gesetze-im-internet.de): § 556 Abs. 3 BGB
// (Einwendungen bis zum Ablauf des zwölften Monats nach Zugang), § 556 Abs. 4 BGB (Einsicht in die Belege, auch
// elektronisch), § 560 Abs. 4 BGB (Anpassung der Vorauszahlungen durch Erklärung in Textform).
//
// Regeln:
// 1. Ergebnis > 0: Nachzahlung, zahlbar bis zum Fälligkeitstag (Vorgabe Datum des Schreibens + 30 Tage), mit
//    Bankverbindung, wenn hinterlegt; < 0: Guthaben, Erstattung bis zum Fälligkeitstag, mit der Bankverbindung des
//    Vermieters, wenn hinterlegt (Paket „schreiben“); = 0: nichts zu zahlen.
// 5. Nach Mietende geht das Schreiben an die Anschrift nach Auszug (`empfaengerAnschrift`, Paket „schreiben“).
// 2. Wurde bei einem Mieterwechsel ersatzweise nach Gradtagen oder Tagen geteilt, sagt das Schreiben es.
// 3. Der Absatz zur neuen Vorauszahlung erscheint nur, wenn der Anwender ihn mit Datum und Betrag wählt.
// 4. Mehrere Mieter und mehrere Vermieter werden alle genannt.

import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { anschriftZeilen, type Anschrift } from "@/lib/schreiben/empfaenger";

export const SCHREIBEN_VORLAGE = { version: "1.1", stand: "23.12.2026" } as const;

export interface SchreibenEingabe {
  vermieter: { name: string; anschrift: string; vertretenDurch: string | null; email: string | null; telefon: string | null }[];
  bank: { iban: string; kontoinhaber: string | null; bank: string | null } | null;
  mieter: string[];
  mietsache: { art: "WOHNUNG" | "HAUS" | "STELLPLATZ"; bezeichnung: string; strasse: string; plz: string; ort: string };
  zeitraum: { von: Date; bis: Date };
  mietzeit: { von: Date; bis: Date } | null;
  kostenCent: number;
  co2AbzugCent: number;
  vorauszahlungenCent: number;
  ergebnisCent: number;
  datum: Date;
  faelligAm: Date;
  ersatzAufteilung: boolean;
  neueVorauszahlung: { ab: Date; betragCent: number; bisherCent: number | null } | null;
  /** Anschrift im Anschriftfeld laut `empfaengerAnschrift` (src/lib/schreiben/empfaenger.ts); ohne Angabe die Mietsache */
  empfaenger?: Anschrift;
}

export interface Schreiben {
  absender: string[];
  empfaenger: string[];
  datum: string;
  betreff: string;
  anrede: string;
  absaetze: string[];
  gruss: string;
  unterschrift: string[];
  fusszeile: string;
}

const ART: Record<SchreibenEingabe["mietsache"]["art"], string> = { WOHNUNG: "Wohnung", HAUS: "das Haus", STELLPLATZ: "den Stellplatz" };

export function namenListe(namen: readonly string[]): string {
  const l = namen.map((n) => n.trim()).filter(Boolean);
  if (l.length <= 1) return l[0] ?? "";
  return `${l.slice(0, -1).join(", ")} und ${l.at(-1)}`;
}

function iban(text: string): string {
  return text.replace(/\s+/g, "").replace(/(.{4})/g, "$1 ").trim();
}

/** Baut das Schreiben (Regeln 1–4). */
export function baueSchreiben(e: SchreibenEingabe): Schreiben {
  const zeitraum = `${formatiereDatum(e.zeitraum.von)} bis ${formatiereDatum(e.zeitraum.bis)}`;
  const mietsache =
    e.mietsache.art === "WOHNUNG" ? `die Wohnung „${e.mietsache.bezeichnung}“` : `${ART[e.mietsache.art]} „${e.mietsache.bezeichnung}“`;
  const adresse = `${e.mietsache.strasse}, ${e.mietsache.plz} ${e.mietsache.ort}`;
  const teilweise =
    e.mietzeit && (e.mietzeit.von.getTime() !== e.zeitraum.von.getTime() || e.mietzeit.bis.getTime() !== e.zeitraum.bis.getTime())
      ? ` Ihre Mietzeit in diesem Zeitraum reicht vom ${formatiereDatum(e.mietzeit.von)} bis ${formatiereDatum(e.mietzeit.bis)}; abgerechnet ist nur dieser Teil.`
      : "";
  const absaetze: string[] = [
    `mit diesem Schreiben erhalten Sie die Abrechnung der Betriebskosten für ${mietsache} in ${adresse} für den Abrechnungszeitraum vom ${zeitraum}.${teilweise}`,
  ];
  const kosten = e.co2AbzugCent > 0
    ? `Auf Sie entfallen Betriebskosten von ${euroText(e.kostenCent)}; davon ist der Anteil des Vermieters an den CO2-Kosten von ${euroText(e.co2AbzugCent)} abgezogen.`
    : `Auf Sie entfallen Betriebskosten von ${euroText(e.kostenCent)}.`;
  const faellig = formatiereDatum(e.faelligAm);
  if (e.ergebnisCent > 0) {
    const konto = e.bank
      ? ` auf das Konto ${e.bank.kontoinhaber ? `von ${e.bank.kontoinhaber}, ` : ""}IBAN ${iban(e.bank.iban)}${e.bank.bank ? ` (${e.bank.bank})` : ""}`
      : " auf das Ihnen bekannte Konto";
    absaetze.push(
      `${kosten} Ihre Vorauszahlungen für diesen Zeitraum betragen ${euroText(e.vorauszahlungenCent)}. Es ergibt sich eine Nachzahlung von ${euroText(e.ergebnisCent)}. Bitte überweisen Sie diesen Betrag bis zum ${faellig}${konto} und geben Sie als Verwendungszweck „Betriebskosten ${zeitraum}“ an.`,
    );
  } else if (e.ergebnisCent < 0) {
    absaetze.push(
      `${kosten} Ihre Vorauszahlungen für diesen Zeitraum betragen ${euroText(e.vorauszahlungenCent)}. Es ergibt sich ein Guthaben von ${euroText(-e.ergebnisCent)} zu Ihren Gunsten. Wir erstatten es Ihnen bis zum ${faellig}. Hat sich Ihre Bankverbindung geändert, geben Sie uns bitte Bescheid.${e.bank ? ` Unsere Bankverbindung: ${e.bank.kontoinhaber ? `${e.bank.kontoinhaber}, ` : ""}IBAN ${iban(e.bank.iban)}${e.bank.bank ? ` (${e.bank.bank})` : ""}.` : ""}`,
    );
  } else {
    absaetze.push(`${kosten} Ihre Vorauszahlungen für diesen Zeitraum betragen ebenfalls ${euroText(e.vorauszahlungenCent)}. Es ist nichts nachzuzahlen und nichts zu erstatten.`);
  }
  absaetze.push("Welche Kosten angefallen sind und nach welchem Maßstab sie verteilt wurden, zeigt die beigefügte Aufstellung.");
  if (e.ersatzAufteilung) {
    absaetze.push(
      "Für einen Teil der verbrauchsabhängigen Kosten lag zu Beginn bzw. Ende Ihrer Mietzeit keine verwertbare Zwischenablesung vor. Diese Kosten sind deshalb, wie in der Aufstellung vermerkt, ersatzweise nach Gradtagen bzw. nach Tagen aufgeteilt.",
    );
  }
  absaetze.push(
    "Die Rechnungen und übrigen Belege zu dieser Abrechnung können Sie einsehen (§ 556 Abs. 4 BGB). Melden Sie sich dafür gern bei uns; auf Wunsch erhalten Sie die Belege auch elektronisch.",
  );
  absaetze.push(
    "Haben Sie Einwendungen gegen die Abrechnung, teilen Sie sie uns bitte spätestens bis zum Ablauf des zwölften Monats nach Zugang dieses Schreibens mit (§ 556 Abs. 3 BGB).",
  );
  if (e.neueVorauszahlung) {
    const bisher = e.neueVorauszahlung.bisherCent !== null ? ` statt bisher ${euroText(e.neueVorauszahlung.bisherCent)}` : "";
    absaetze.push(
      `Auf Grundlage dieser Abrechnung passen wir die monatliche Vorauszahlung auf die Betriebskosten an (§ 560 Abs. 4 BGB): Ab dem ${formatiereDatum(e.neueVorauszahlung.ab)} beträgt sie ${euroText(e.neueVorauszahlung.betragCent)}${bisher}. Die Kaltmiete ändert sich dadurch nicht.`,
    );
  }
  absaetze.push("Bei Fragen zu dieser Abrechnung sind wir gern für Sie da.");

  const v = e.vermieter;
  const absender = v.length ? [namenListe(v.map((x) => x.name)), ...new Set(v.map((x) => x.anschrift.replace(/\n+/g, ", ")))] : [];
  const kontakt = v.find((x) => x.email || x.telefon);
  if (kontakt) absender.push([kontakt.telefon, kontakt.email].filter(Boolean).join(" · "));
  return {
    absender,
    empfaenger: anschriftZeilen(namenListe(e.mieter), e.empfaenger ?? e.mietsache),
    datum: formatiereDatum(e.datum),
    betreff: `Betriebskostenabrechnung ${zeitraum} – ${e.mietsache.bezeichnung}, ${e.mietsache.strasse}`,
    anrede: e.mieter.length ? `Guten Tag ${namenListe(e.mieter)},` : "Guten Tag,",
    absaetze,
    gruss: "Mit freundlichen Grüßen",
    unterschrift: v.map((x) => (x.vertretenDurch ? `${x.name}, vertreten durch ${x.vertretenDurch}` : x.name)),
    fusszeile: `Mustertext ${SCHREIBEN_VORLAGE.version}, Stand ${SCHREIBEN_VORLAGE.stand}`,
  };
}
