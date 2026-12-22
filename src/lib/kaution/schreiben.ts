// Schreiben „Abrechnung der Mietkaution“ (Paket „kaution“): eigener Mustertext der App mit Versionskennung. Reine
// Funktionen; Geld nur über `euroText`. Muster ohne Rechtsberatung; nicht aus fremden Formularen oder Mustertexten
// übernommen. Rechtsstand und Rechenregeln: ./regeln.ts. Eine feste Frist für die Rückzahlung nennt der Text nicht.
//
// Regeln des Texts:
// 1. Einleitung mit Ende des Mietverhältnisses („hat geendet“ bzw. „endet“) und, wenn bekannt, dem Tag der Rückgabe.
// 2. Vereinbarter Betrag, eingegangene Zahlungen, Zinsen (stehen dem Mieter zu, erhöhen die Kaution), Anlage bei einer
//    Bank, wenn angegeben.
// 3. Einbehalte je mit Grund und Text; ein vorläufiger Einbehalt für die noch ausstehende Nebenkostenabrechnung wird
//    als solcher erklärt (Abrechnung folgt, Rest wird ausgezahlt). Ohne Einbehalt: „Wir behalten nichts ein.“
// 4. Ergebnis: Auszahlungsbetrag (Guthaben nach Einbehalten und bereits geleisteten Rückzahlungen) mit Bankverbindung
//    des Mieters (Freitext im Dialog, nicht gespeichert) und Datum der Überweisung, wenn angegeben; ohne Bankverbindung
//    die Bitte, sie mitzuteilen. Ist nichts auszuzahlen: „vollständig verrechnet“.
// 5. Aufstellung aller Bewegungen mit Datum und Summen.

import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { adresseText, briefRahmen, ibanText, mietsacheText, type Brief, type BriefVermieter, type Mietsache } from "@/lib/schreiben/brief";
import { ANLAGE_TEXT, BEWEGUNG_TEXT, GRUND_TEXT, kautionsStand, type Bewegung, type KautionAnlage } from "./regeln";

export const KAUTION_VORLAGE = { version: "1.0", stand: "22.12.2026" } as const;

export interface KautionsBewegungText extends Bewegung {
  text: string | null;
}

export interface KautionsSchreibenEingabe {
  vermieter: BriefVermieter[];
  mieter: string[];
  mietsache: Mietsache;
  datum: Date;
  ende: Date | null;
  rueckgabe: Date | null;
  vereinbartCent: number | null;
  anlage: KautionAnlage | null;
  bank: string | null;
  bewegungen: KautionsBewegungText[];
  /** Bankverbindung des Mieters für die Rückzahlung (Freitext, z. B. IBAN) */
  mieterKonto: string | null;
  /** Tag der Überweisung (geplant oder erfolgt) */
  rueckzahlungAm: Date | null;
}

const einbehaltText = (b: KautionsBewegungText) => [b.grund ? GRUND_TEXT[b.grund] : "Einbehalt", b.text?.trim()].filter(Boolean).join(": ");

function bewegungZeile(b: KautionsBewegungText): string[] {
  const art = b.art === "EINBEHALT" ? `Einbehalt – ${einbehaltText(b)}` : [BEWEGUNG_TEXT[b.art], b.text?.trim()].filter(Boolean).join(": ");
  const vorzeichen = b.art === "EINBEHALT" || b.art === "RUECKZAHLUNG" ? -b.betragCent : b.betragCent;
  return [formatiereDatum(b.datum), art, euroText(vorzeichen)];
}

/** Konto des Mieters lesbar: eine IBAN in Vierergruppen, sonst der Text wie eingegeben. */
function mieterKontoText(t: string): string {
  const ohne = t.replace(/\s+/g, "");
  return /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/i.test(ohne) ? `IBAN ${ibanText(ohne.toUpperCase())}` : t.trim();
}

export function baueKautionsSchreiben(e: KautionsSchreibenEingabe): Brief {
  const rahmen = briefRahmen(e);
  const bewegungen = [...e.bewegungen].sort((a, b) => a.datum.getTime() - b.datum.getTime());
  const stand = kautionsStand(e.vereinbartCent, bewegungen);
  const ort = `${mietsacheText(e.mietsache)} in ${adresseText(e.mietsache)}`;
  const endeText = e.ende
    ? e.ende.getTime() <= e.datum.getTime()
      ? `Ihr Mietverhältnis über ${ort} hat am ${formatiereDatum(e.ende)} geendet`
      : `Ihr Mietverhältnis über ${ort} endet am ${formatiereDatum(e.ende)}`
    : `Ihr Mietverhältnis über ${ort} endet`;
  const rueckgabe = e.rueckgabe ? `; die Mietsache haben wir am ${formatiereDatum(e.rueckgabe)} zurückerhalten` : "";
  const vor: string[] = [`${endeText}${rueckgabe}. Mit diesem Schreiben rechnen wir die Mietkaution ab.`];

  const teile = [
    e.vereinbartCent ? `Vereinbart war eine Kaution von ${euroText(e.vereinbartCent)}.` : null,
    `Bei uns eingegangen sind ${euroText(stand.eingezahltCent)}.`,
    stand.zinsenCent > 0 ? `Dazu kommen Zinsen von ${euroText(stand.zinsenCent)}; sie stehen Ihnen zu und erhöhen die Kaution.` : null,
    e.anlage === "KAUTIONSKONTO" && e.bank ? `Die Kaution war bei ${e.bank} angelegt.` : e.anlage && e.anlage !== "KAUTIONSKONTO" ? `Art der Kaution: ${ANLAGE_TEXT[e.anlage]}.` : null,
  ];
  vor.push(teile.filter(Boolean).join(" "));

  const einbehalte = bewegungen.filter((b) => b.art === "EINBEHALT");
  if (einbehalte.length === 0) {
    vor.push("Wir behalten von der Kaution nichts ein.");
  } else {
    // Im Satz ohne „(vorläufig)“: das erklärt der folgende Absatz.
    const liste = einbehalte.map((b) => `${einbehaltText(b).replace(" (vorläufig)", "")} (${euroText(b.betragCent)})`);
    vor.push(`Von der Kaution behalten wir ${euroText(stand.einbehaltenCent)} ein: ${liste.join("; ")}.`);
    if (stand.vorlaeufigCent > 0) {
      vor.push(
        `Der Einbehalt von ${euroText(stand.vorlaeufigCent)} für die noch ausstehende Nebenkostenabrechnung ist vorläufig. Sobald die Abrechnung vorliegt, rechnen wir ihn damit ab und zahlen Ihnen einen verbleibenden Rest aus.`,
      );
    }
  }

  const nach: string[] = [];
  const auszahlung = stand.guthabenCent;
  if (auszahlung > 0) {
    const konto = e.mieterKonto?.trim() ? ` auf Ihr Konto ${mieterKontoText(e.mieterKonto)}` : "";
    const wann = e.rueckzahlungAm
      ? e.rueckzahlungAm.getTime() <= e.datum.getTime()
        ? `Wir haben ihn am ${formatiereDatum(e.rueckzahlungAm)}${konto} überwiesen.`
        : `Wir überweisen ihn am ${formatiereDatum(e.rueckzahlungAm)}${konto}.`
      : konto
        ? `Wir überweisen ihn${konto}.`
        : "Bitte teilen Sie uns die Bankverbindung mit, auf die wir ihn überweisen sollen.";
    nach.push(`Es ergibt sich ein Betrag von ${euroText(auszahlung)} zu Ihren Gunsten. ${wann}`);
  } else {
    nach.push("Die Kaution ist damit vollständig verrechnet; es ist nichts mehr auszuzahlen.");
  }
  nach.push("Die einzelnen Beträge zeigt die Aufstellung oben. Haben Sie Fragen zu dieser Abrechnung, melden Sie sich gern bei uns.");

  const summen: [string, string][] = [
    ["Eingegangen", euroText(stand.eingezahltCent)],
    ...(stand.zinsenCent ? ([["Zinsen", euroText(stand.zinsenCent)]] as [string, string][]) : []),
    ...(stand.einbehaltenCent ? ([["Einbehalten", euroText(-stand.einbehaltenCent)]] as [string, string][]) : []),
    ...(stand.zurueckgezahltCent ? ([["Bereits zurückgezahlt", euroText(-stand.zurueckgezahltCent)]] as [string, string][]) : []),
    [auszahlung > 0 ? "Auszuzahlen" : "Verbleibend", euroText(auszahlung)],
  ];
  return {
    ...rahmen,
    betreff: `Abrechnung der Mietkaution – ${e.mietsache.bezeichnung}, ${e.mietsache.strasse}`,
    vorTabelle: vor,
    tabelle: {
      spalten: [
        { titel: "Datum", anteil: 1.2 },
        { titel: "Bewegung", anteil: 3.6 },
        { titel: "Betrag", anteil: 1.3, rechts: true },
      ],
      zeilen: bewegungen.map(bewegungZeile),
      summen,
    },
    nachTabelle: nach,
    fusszeile: `Mustertext Kautionsabrechnung ${KAUTION_VORLAGE.version}, Stand ${KAUTION_VORLAGE.stand}`,
  };
}
