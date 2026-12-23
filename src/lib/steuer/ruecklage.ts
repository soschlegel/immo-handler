// Erhaltungsrücklage einer Eigentumswohnung im Steuer-Report (Paket „steuer“). Reine Funktion je Einheit und Jahr.
//
// Rechtsstand (vom Hauptagenten am 22.12.2026 nachgelesen): BFH, Urteil vom 14.01.2025, IX R 19/24 (BStBl 2025 II
// S. 291; die Finanzverwaltung folgt dem; Quellen: Zusammenfassungen von KPMG, Haufe, NWB, Volltext bei rewis.io) –
// Zahlungen in die Erhaltungsrücklage einer Wohnungseigentümergemeinschaft sind im Jahr der Zahlung noch keine
// Werbungskosten; abziehbar werden sie erst, wenn die Gemeinschaft die Mittel für Erhaltungsmaßnahmen ausgibt.
//
// Regeln (Entscheidung des Eigentümers: „Zuführung abziehen, Entnahme ansetzen“):
// 1. Hausgeld des Jahres = steuerrelevante Hausgeld-Ausgaben der Einheit minus Hausgeld-Erstattungen (volle Beträge,
//    vor einer Selbstnutzung). Nur wenn es größer 0 ist, wird eine Zuführung abgezogen.
// 2. Nennt die Hausgeld-Abrechnung dieses Jahres die Zuführung zur Rücklage (Anteil der Einheit), wird sie abgezogen
//    (Quelle „abrechnung“). Sonst gilt, falls eingetragen, die geplante Zuführung laut Wirtschaftsplan als vorläufiger
//    Wert (Quelle „plan“, Hinweis „vorläufig“). Fehlt auch er, gilt die Summe der Rücklagenanteile, die die
//    Hausverwaltung im Verwendungszweck der Hausgeld-Zahlungen nennt (Paket „konto“: Kontoabgleich; Quelle
//    „kontoauszug“, ebenfalls vorläufig; ein von Hand eingetragener Wirtschaftsplan-Wert hat Vorrang). Fehlt alles,
//    rechnet der Report **nicht** mit 0: Quelle „unbekannt“, das Hausgeld steht vorläufig voll als Ausgabe, der Report
//    zeigt einen deutlichen Hinweis. Beispiel Kontoauszug: zwölf Zahlungen mit „Ruecklage 203,44“ → 2.441,28 €.
//    Paket „konto2“: Die Quelle „kontoauszug“ ist nur vollständig, wenn jede steuerrelevante Hausgeld-Zahlung des
//    Jahres (Ausgabe) einen Rücklagenanteil aus dem Kontoauszug trägt. Sonst wird der bekannte Teil trotzdem
//    abgezogen, das Ergebnis aber als „unvollständig“ gekennzeichnet (Hinweis unter „Bitte prüfen“). Beispiel: 13
//    Hausgeld-Zahlungen, nur eine eingelesen (Anteil 70,00 €) → Abzug 70,00 €, unvollständig 1 von 13.
//    Beispiel: Hausgeld 12 × 310,00 € = 3.720,00 €, Zuführung laut Abrechnung 780,00 € → Hausgeld ohne Rücklage
//    2.940,00 €.
// 3. Aus der Rücklage bezahlte Erhaltungsmaßnahmen (Anteil der Einheit laut Abrechnung dieses Jahres) werden im Jahr
//    der Verausgabung als Erhaltungsaufwand angesetzt – unabhängig von Regel 1. Beispiel: Dachsanierung aus der
//    Rücklage, Anteil 1.150,00 € → Erhaltungsaufwendungen „aus der Rücklage“ 1.150,00 €.
// 4. Ist die Zuführung höher als das Hausgeld, wird sie trotzdem voll abgezogen und der Report weist darauf hin.

export interface HausgeldAngabe {
  wohnungId: string;
  /** Hausgeld-Abrechnung des Jahres (falls vorhanden) */
  abrechnungId: string | null;
  zufuehrungCent: number | null;
  entnahmeCent: number | null;
  /** geplante Zuführung laut Wirtschaftsplan (Tabelle Ruecklagenplan) */
  planId: string | null;
  planCent: number | null;
  /** für das Ändern im Report (`baseVersion`); fehlt = 1 */
  planVersion?: number | null;
  /** Paket „konto“: Summe der Rücklagenanteile aus den Hausgeld-Zahlungen laut Kontoauszug im Jahr (null = keine) */
  kontoauszugCent?: number | null;
  /** Paket „konto2“: Zahl der Hausgeld-Zahlungen mit Rücklagenanteil laut Kontoauszug */
  kontoauszugZahlungen?: number | null;
}

export type RuecklageQuelle = "abrechnung" | "plan" | "kontoauszug" | "unbekannt" | "ohne";

/** Vorläufige Quellen (Hinweis im Report, Prüfpunkt „vorläufig“). */
export function istVorlaeufig(q: RuecklageQuelle): boolean {
  return q === "plan" || q === "kontoauszug";
}

export interface RuecklageErgebnis {
  quelle: RuecklageQuelle;
  /** abzuziehende Zuführung (volle Beträge); 0 bei „unbekannt“ und „ohne“ */
  abzugCent: number;
  /** aus der Rücklage bezahlte Erhaltung (null = nicht angegeben) */
  entnahmeCent: number | null;
  /** Regel 4 */
  hoeherAlsHausgeld: boolean;
  /** Paket „konto2“: Quelle „kontoauszug“, aber nicht für jede Hausgeld-Zahlung ein Anteil bekannt */
  unvollstaendig?: { mit: number; von: number } | null;
}

/**
 * Regeln 1–4. `hausgeldCent`: Ausgaben minus Erstattungen der Kategorie Hausgeld (voll, steuerrelevant);
 * `hausgeldZahlungen`: Zahl der steuerrelevanten Hausgeld-Ausgaben des Jahres (für „unvollständig“, Paket „konto2“).
 */
export function ruecklageFuer(hausgeldCent: number, a: HausgeldAngabe | undefined, hausgeldZahlungen?: number): RuecklageErgebnis {
  const entnahmeCent = a?.entnahmeCent ?? null;
  if (hausgeldCent <= 0) return { quelle: "ohne", abzugCent: 0, entnahmeCent, hoeherAlsHausgeld: false };
  if (a && a.zufuehrungCent !== null) {
    return { quelle: "abrechnung", abzugCent: a.zufuehrungCent, entnahmeCent, hoeherAlsHausgeld: a.zufuehrungCent > hausgeldCent };
  }
  if (a && a.planCent !== null) {
    return { quelle: "plan", abzugCent: a.planCent, entnahmeCent, hoeherAlsHausgeld: a.planCent > hausgeldCent };
  }
  if (a && a.kontoauszugCent !== null && a.kontoauszugCent !== undefined) {
    const mit = a.kontoauszugZahlungen ?? 0;
    const unvollstaendig = hausgeldZahlungen !== undefined && mit < hausgeldZahlungen ? { mit, von: hausgeldZahlungen } : null;
    return { quelle: "kontoauszug", abzugCent: a.kontoauszugCent, entnahmeCent, hoeherAlsHausgeld: a.kontoauszugCent > hausgeldCent, unvollstaendig };
  }
  return { quelle: "unbekannt", abzugCent: 0, entnahmeCent, hoeherAlsHausgeld: false };
}

export const MELDUNG_RUECKLAGE_UNBEKANNT =
  "Rücklagenanteil unbekannt – Hausgeld steht vorläufig voll als Ausgabe; bitte die Abrechnung der Hausverwaltung erfassen oder den Anteil laut Wirtschaftsplan eintragen.";
