// Wohnungsgeberbestätigung (Paket „interessenten“). Reine Funktionen auf Kalendertagen (00:00 UTC).
//
// Rechtsstand § 19 Bundesmeldegesetz (BMG), am Wortlaut geprüft vom Hauptagenten am 25.12.2026 (gesetze-im-internet.de/bmg/__19.html):
// 1. Der Wohnungsgeber wirkt nur beim EINZUG mit (Abs. 1), schriftlich oder elektronisch gegenüber der Meldebehörde, innerhalb der
//    Frist des § 17 Abs. 1: zwei Wochen nach dem Einzug.
// 2. Inhalt (Abs. 3): Name und Anschrift des Wohnungsgebers und, wenn dieser nicht Eigentümer ist, der Name des Eigentümers;
//    Einzugsdatum; Anschrift der Wohnung; Namen der meldepflichtigen Personen. Mehr steht nicht in der Bescheinigung.
// 3. Bei elektronischer Bestätigung erhält er ein Zuordnungsmerkmal und teilt es der meldepflichtigen Person mit (Abs. 4).
// 4. Nicht, nicht richtig oder nicht rechtzeitig bestätigen ist eine Ordnungswidrigkeit bis 1.000 Euro (§ 54).
// Für den Auszug gibt es keine gesetzliche Bestätigung; das Schreiben „Bestätigung des Auszugs“ ist freiwillig.

import { formatiereDatum, plusTage } from "@/lib/datum";

export const WGB_FRIST_TAGE = 14;
/** Schritt der Aufgabe zum Einzug (Aufgabe.einzugSchritt) */
export const WGB_SCHRITT = "WOHNUNGSGEBERBESTAETIGUNG";
export const WGB_AUFGABE = {
  titel: "Wohnungsgeberbestätigung ausstellen",
  beschreibung: "Am Mietverhältnis unter „Wohnungsgeberbestätigung“: PDF erzeugen oder Angaben für den Onlinedienst übernehmen. Frist: zwei Wochen nach dem Einzug (§ 19 Abs. 1 und § 17 Abs. 1 BMG).",
};
export const WGB_WEG_TEXT = { PAPIER: "Papier", ELEKTRONISCH: "elektronisch (Onlinedienst)" } as const;
export type WohnungsgeberWeg = keyof typeof WGB_WEG_TEXT;

/** Regel 1: letzter Tag der Frist. Beispiel: Einzug 01.03.2027 → 15.03.2027. */
export const wgbFrist = (einzug: Date): Date => plusTage(einzug, WGB_FRIST_TAGE);

/** Stand am Mietverhältnis. Älteres ohne Angabe gilt als unbekannt, nicht als offen. */
export function wgbStand(mv: { beginn: Date; wgbAusgestelltAm: Date | null; art: string }, heute: Date): { art: "ausgestellt" | "offen" | "unbekannt" | "entfaellt"; text: string } {
  if (mv.wgbAusgestelltAm) return { art: "ausgestellt", text: `ausgestellt am ${formatiereDatum(mv.wgbAusgestelltAm)}` };
  if (mv.art === "STELLPLATZ") return { art: "entfaellt", text: "entfällt" };
  if (plusTage(mv.beginn, 60).getTime() < heute.getTime()) return { art: "unbekannt", text: "nicht festgehalten" };
  return { art: "offen", text: `offen, Frist ${formatiereDatum(wgbFrist(mv.beginn))}` };
}

/** Beim Anlegen eines Mietverhältnisses die Aufgabe vorschlagen? Nur bei Wohnungen und Häusern und solange die Frist nicht vorbei ist. */
export function wgbAufgabeVorschlagen(art: string, beginn: Date, heute: Date): boolean {
  return art !== "STELLPLATZ" && wgbFrist(beginn).getTime() >= heute.getTime();
}

/** Zeilen eines Textfelds als Namen (leere entfallen). */
export const namenAusZeilen = (text: string | null): string[] => (text ?? "").split(/\r?\n|;/).map((x) => x.trim()).filter(Boolean);
