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
//    Ist auch die Kündigung der anderen Seite bestätigt, gilt danach deren Ende (Regel 6).
// 5. Form: Für Wohnraum verlangt § 568 Abs. 1 BGB die Schriftform. Eine andere Form führt nur zu einem Hinweis.
// 6. Je Seite gibt es höchstens eine offene (erfasste oder bestätigte) Kündigung. Sind beide bestätigt, gilt das frühere
//    Ende: Die zweite setzt das Mietende nur, wenn ihres vor dem am Mietverhältnis eingetragenen liegt.
//    Beispiel A: Vermieter bestätigt zum 31.10.2026, Mieter kündigt zum 30.09.2026 → Mietende 30.09.2026; nimmt der Mieter
//    zurück, gilt wieder der 31.10.2026.
//    Beispiel B: Vermieter bestätigt zum 31.10.2026, Mieter kündigt zum 31.12.2026 → es bleibt der 31.10.2026; wird die
//    Kündigung des Vermieters zurückgenommen, gilt der 31.12.2026. Sind beide zurückgenommen, gilt wieder das Ende von
//    vorher (meist: keines).

import { formatiereDatum } from "@/lib/datum";

export const KUENDIGUNG_VON = ["MIETER", "VERMIETER"] as const;
export type KuendigungVon = (typeof KUENDIGUNG_VON)[number];
export const VON_TEXT: Record<KuendigungVon, string> = { MIETER: "Mieter", VERMIETER: "Vermieter" };
/** „Kündigung …“ */
export const VON_GENITIV: Record<KuendigungVon, string> = { MIETER: "des Mieters", VERMIETER: "des Vermieters" };
export const andereSeite = (von: KuendigungVon): KuendigungVon => (von === "MIETER" ? "VERMIETER" : "MIETER");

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

/** Offene Kündigung der anderen Seite (Regel 6). `gesetztesEnde` ist das beim Bestätigen festgehaltene Ende laut dieser Kündigung. */
export interface AndereKuendigung {
  von: KuendigungVon;
  status: KuendigungStatus;
  gesetztesEnde: Date | null;
  vorigesEnde: Date | null;
}

/** Regel 6: Setzt das Bestätigen das Mietende? Ohne bestätigte Kündigung der anderen Seite immer, sonst nur ein früheres. */
export function endeBeimBestaetigen(eigenes: Date, heutigesEnde: Date | null, andere: AndereKuendigung | null): { aendern: boolean; ende: Date } {
  if (andere?.status !== "BESTAETIGT" || !heutigesEnde || eigenes.getTime() < heutigesEnde.getTime()) return { aendern: true, ende: eigenes };
  return { aendern: false, ende: heutigesEnde };
}

/** Regel 6: Bestimmt die (frühere) Kündigung des Vermieters das Mietende, obwohl auch der Mieter gekündigt hat? */
export function vermieterEndeGilt(k: { von: KuendigungVon; status: KuendigungStatus; gesetztesEnde: Date | null }, heutigesEnde: Date | null, andere: AndereKuendigung | null): boolean {
  if (k.von !== "MIETER" || k.status !== "BESTAETIGT" || andere?.status !== "BESTAETIGT" || !k.gesetztesEnde || !heutigesEnde) return false;
  return gleich(andere.gesetztesEnde, heutigesEnde) && heutigesEnde.getTime() < k.gesetztesEnde.getTime();
}

/** Regeln 4 und 6: Was wird beim Zurücknehmen aus dem Mietende? `aendern: false` = es bleibt, wie es ist. */
export function endeNachRuecknahme(
  k: { status: KuendigungStatus; gesetztesEnde: Date | null; vorigesEnde: Date | null },
  heutigesEnde: Date | null,
  andere: AndereKuendigung | null = null,
): { aendern: boolean; ende: Date | null; hinweis: string | null } {
  if (k.status !== "BESTAETIGT") return { aendern: false, ende: heutigesEnde, hinweis: null };
  if (andere?.status === "BESTAETIGT" && andere.gesetztesEnde) {
    if (gleich(andere.gesetztesEnde, heutigesEnde)) {
      return { aendern: false, ende: heutigesEnde, hinweis: `Das Mietende am ${formatiereDatum(heutigesEnde)} bleibt: Es ergibt sich auch aus der Kündigung ${VON_GENITIV[andere.von]}.` };
    }
    if (gleich(k.gesetztesEnde, heutigesEnde)) {
      // Stand vor dieser Kündigung ein anderes, früheres Ende am Mietverhältnis (z. B. aus einem Aufhebungsvertrag), gilt es wieder.
      const vorher = k.vorigesEnde && !gleich(k.vorigesEnde, andere.vorigesEnde) && k.vorigesEnde.getTime() < andere.gesetztesEnde.getTime() ? k.vorigesEnde : andere.gesetztesEnde;
      return { aendern: !gleich(vorher, heutigesEnde), ende: vorher, hinweis: null };
    }
  }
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
  /** Ende laut dieser Kündigung und offene Kündigung der anderen Seite (Regel 6) */
  eigenesEnde?: Date | null;
  andere?: Pick<AndereKuendigung, "von" | "status"> | null;
}

/** Hinweis zum Mietende, das schon am Mietverhältnis steht, bzw. zur Kündigung der anderen Seite (Regel 6). */
function endeHinweis({ mietende, eigenesEnde, andere }: HinweisEingabe): string[] {
  if (andere?.status === "BESTAETIGT" && mietende) {
    const kopf = `Die Kündigung ${VON_GENITIV[andere.von]} ist schon bestätigt, am Mietverhältnis steht der ${formatiereDatum(mietende)}. Es gilt das frühere Ende`;
    if (!eigenesEnde) return [`${kopf}.`];
    return [eigenesEnde.getTime() < mietende.getTime() ? `${kopf}: Bestätigen setzt es auf den ${formatiereDatum(eigenesEnde)}.` : `${kopf}: Bestätigen ändert es nicht.`];
  }
  return [
    ...(andere ? [`Auch eine Kündigung ${VON_GENITIV[andere.von]} ist erfasst. Sind beide bestätigt, gilt das frühere Ende.`] : []),
    ...(mietende ? [`Am Mietverhältnis ist schon ein Ende eingetragen (${formatiereDatum(mietende)}). Bestätigen ersetzt es.`] : []),
  ];
}

/** Hinweise zu den Angaben (Regel 5; nie eine Aussage zur Wirksamkeit). */
export function kuendigungHinweise(e: HinweisEingabe): string[] {
  const aus: string[] = [];
  if (e.form !== "SCHRIFT" && e.einheitArt !== "STELLPLATZ") aus.push("Die Kündigung von Wohnraum braucht die Schriftform (§ 568 Abs. 1 BGB), also einen Brief mit eigenhändiger Unterschrift. Bitte prüfen.");
  if (e.anzahlMieter > 1) aus.push("Mehrere Mieter: Bitte prüfen, ob die Kündigung von allen bzw. an alle gerichtet ist.");
  if (e.von === "VERMIETER") aus.push("Die App erfasst die Kündigung nur. Ob ein Kündigungsgrund vorliegt und richtig angegeben ist, prüft sie nicht.");
  return [...aus, ...endeHinweis(e)];
}
