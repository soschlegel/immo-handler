// Kündigung eines Mietverhältnisses (Paket „kuendigung“): Auswahlwerte, Texte und Regeln zum Mietende. Reine Funktionen für
// Dienst, Formular und Anzeige. Die Fristberechnung steht in ./frist.ts.
//
// Regeln:
// 1. Die App erfasst eine Kündigung; sie erzeugt nie ein Kündigungsschreiben und sagt nie, ob eine Kündigung wirksam ist.
// 2. Es gilt das festgelegte Mietende, ohne Festlegung das berechnete. Weicht das festgelegte vom berechneten ab, braucht es
//    eine Begründung (mindestens 5 Zeichen). Ohne berechnetes Ende (fristlos, Sonderkündigung) ist keine nötig.
// 3. Ablauf: erfasst → bestätigt (setzt das Mietende) → zurückgenommen. Zurücknehmen geht auch aus „erfasst“. Ändern lässt
//    sich alles nur im Zustand „erfasst“, danach nur noch Notiz und Dokument.
// 4. Zurücknehmen nach dem Bestätigen stellt das vorige Mietende wieder her (meist: keines), aber nur, wenn am Mietverhältnis
//    noch das Ende steht, das die Kündigung gesetzt hat. Ist es inzwischen anders, bleibt es (Hinweis).
// 5. Form: Für Wohnraum verlangt § 568 Abs. 1 BGB die Schriftform. Eine andere Form führt nur zu einem Hinweis.

import { formatiereDatum } from "@/lib/datum";

export const KUENDIGUNG_VON = ["MIETER", "VERMIETER"] as const;
export type KuendigungVon = (typeof KUENDIGUNG_VON)[number];
export const VON_TEXT: Record<KuendigungVon, string> = { MIETER: "Mieter", VERMIETER: "Vermieter" };

export const KUENDIGUNG_ARTEN = ["ORDENTLICH", "AUSSERORDENTLICH", "SONDERKUENDIGUNG"] as const;
export type KuendigungArt = (typeof KUENDIGUNG_ARTEN)[number];
export const ART_TEXT: Record<KuendigungArt, string> = { ORDENTLICH: "ordentlich", AUSSERORDENTLICH: "außerordentlich (fristlos)", SONDERKUENDIGUNG: "Sonderkündigung" };

export const KUENDIGUNG_FORMEN = ["SCHRIFT", "E_MAIL", "MUENDLICH", "ANDERE"] as const;
export type KuendigungForm = (typeof KUENDIGUNG_FORMEN)[number];
export const FORM_TEXT: Record<KuendigungForm, string> = { SCHRIFT: "Schriftform (Brief mit Unterschrift)", E_MAIL: "E-Mail oder Scan", MUENDLICH: "mündlich", ANDERE: "andere" };

export type KuendigungStatus = "ERFASST" | "BESTAETIGT" | "ZURUECKGENOMMEN";
export const STATUS_TEXT: Record<KuendigungStatus, string> = { ERFASST: "erfasst", BESTAETIGT: "bestätigt", ZURUECKGENOMMEN: "zurückgenommen" };

export const BEGRUENDUNG_MIN = 5;
export const MELDUNG_BEGRUENDUNG = "Das festgelegte Mietende weicht vom berechneten ab. Bitte kurz begründen, z. B. „Einigung mit den Mietern vom 05.03.2027“.";
export const MELDUNG_ENDE_FEHLT = "Für diese Kündigung rechnet die App kein Mietende. Bitte zuerst unter „Bearbeiten“ das Mietende festlegen.";

const gleich = (a: Date | null, b: Date | null) => a?.getTime() === b?.getTime();

/** Regel 2: das Mietende, das die Kündigung setzt (null: noch nicht festgelegt). */
export function geltendesEnde(k: { festgelegtesEnde: Date | null }, berechnet: Date | null): Date | null {
  return k.festgelegtesEnde ?? berechnet;
}

/** Regel 2: Braucht das festgelegte Ende eine Begründung? */
export function weichtAb(festgelegt: Date | null, berechnet: Date | null): boolean {
  return festgelegt !== null && berechnet !== null && !gleich(festgelegt, berechnet);
}

/** Regel 2: Meldung, wenn die Begründung fehlt, sonst null. */
export function begruendungFehlt(festgelegt: Date | null, berechnet: Date | null, begruendung: string | null): string | null {
  return weichtAb(festgelegt, berechnet) && (begruendung ?? "").trim().length < BEGRUENDUNG_MIN ? MELDUNG_BEGRUENDUNG : null;
}

/** Regel 4: Was wird beim Zurücknehmen aus dem Mietende? `aendern: false` = es bleibt, wie es ist. */
export function endeNachRuecknahme(k: { status: KuendigungStatus; gesetztesEnde: Date | null; vorigesEnde: Date | null }, heutigesEnde: Date | null): { aendern: boolean; ende: Date | null; hinweis: string | null } {
  if (k.status !== "BESTAETIGT") return { aendern: false, ende: heutigesEnde, hinweis: null };
  if (!gleich(k.gesetztesEnde, heutigesEnde)) {
    return {
      aendern: false,
      ende: heutigesEnde,
      hinweis: `Das Mietende steht inzwischen anders am Mietverhältnis (${heutigesEnde ? formatiereDatum(heutigesEnde) : "kein Ende"} statt ${formatiereDatum(k.gesetztesEnde)}) und bleibt unverändert.`,
    };
  }
  return { aendern: !gleich(k.vorigesEnde, heutigesEnde), ende: k.vorigesEnde, hinweis: null };
}

export interface HinweisEingabe {
  form: KuendigungForm;
  von: KuendigungVon;
  /** Stellplatz: § 568 BGB gilt nur für Wohnraum */
  einheitArt?: string | null;
  anzahlMieter: number;
  /** heutiges Ende am Mietverhältnis */
  mietende: Date | null;
}

/** Hinweise zu den Angaben (Regel 5; nie eine Aussage zur Wirksamkeit). */
export function kuendigungHinweise(e: HinweisEingabe): string[] {
  const aus: string[] = [];
  if (e.form !== "SCHRIFT" && e.einheitArt !== "STELLPLATZ") aus.push("Die Kündigung von Wohnraum braucht die Schriftform (§ 568 Abs. 1 BGB), also einen Brief mit eigenhändiger Unterschrift. Bitte prüfen.");
  if (e.anzahlMieter > 1) aus.push("Mehrere Mieter: Bitte prüfen, ob die Kündigung von allen bzw. an alle gerichtet ist.");
  if (e.von === "VERMIETER") aus.push("Die App erfasst die Kündigung nur. Ob ein Kündigungsgrund vorliegt und richtig angegeben ist, prüft sie nicht.");
  if (e.mietende) aus.push(`Am Mietverhältnis ist schon ein Ende eingetragen (${formatiereDatum(e.mietende)}). Bestätigen ersetzt es.`);
  return aus;
}
