// Prüfpunkt „Verbrauchserfassung fernablesbar?“ am Wohnobjekt und seine Hinweise (Paket „stichtage“). Reine Funktionen.
//
// Rechtsstand (HeizkostenV, gelesen am 26.12.2026 auf gesetze-im-internet.de/heizkostenv/):
// - § 5 Abs. 3: Nicht fernablesbare Ausstattungen, die bis zum 01.12.2021 (oder als Ersatz eines einzelnen Geräts nach Abs. 2 Satz 4 später) installiert wurden,
//   müssen bis zum 31.12.2026 nachgerüstet oder ausgetauscht sein; nicht, wenn das im Einzelfall technisch nicht möglich ist oder zu
//   unangemessenem Aufwand oder sonst zu einer unbilligen Härte führt.
// - § 12 Abs. 1 Satz 2 und 3: Der Nutzer darf seinen Anteil um 3 % kürzen, wenn entgegen § 5 Abs. 2 oder 3 keine fernablesbare Ausstattung
//   installiert ist, und ebenso, wenn die Informationen nach § 6a fehlen oder unvollständig sind.
// - § 12 Abs. 1 Satz 4: Das gilt nicht zwischen dem einzelnen Wohnungseigentümer und der Gemeinschaft. Zum Mieter steht der vermietende
//   Wohnungseigentümer dem Gebäudeeigentümer gleich (§ 1 Abs. 2 Nr. 3); ihm gegenüber bleibt das Kürzungsrecht also bestehen.
// - § 3 Satz 2: Für Anbringung und Auswahl der Geräte gelten in der WEG die Regeln der gemeinschaftlichen Verwaltung.
// - § 6a Abs. 1 Nr. 2: Mit fernablesbaren Geräten seit 01.01.2022 monatliche Verbrauchsinformation.
//
// Regeln:
// 1. Offen ist der Prüfpunkt ohne Antwort, bei „weiß nicht“ und bei „nein“. „Ja“ und „nicht nötig“ schließen ihn.
// 2. Bis zum Stichtag nennt der Hinweis die Frist, danach das Kürzungsrecht. Die App kürzt nie selbst.
// 3. Die Verordnung sagt nicht ausdrücklich, ob nach dem Stichtag auch für einen Zeitraum bis 31.12.2026 gekürzt werden darf; das steht dann dabei.

import { formatiereDatum } from "@/lib/datum";
import type { Zeitraum } from "./zeit";

export const FERNABLESBAR_ANTWORTEN = ["JA", "NEIN", "UNBEKANNT", "NICHT_NOETIG"] as const;
export type FernablesbarAntwort = (typeof FERNABLESBAR_ANTWORTEN)[number];

export const FERNABLESBAR_TEXT: Record<FernablesbarAntwort, string> = {
  JA: "ja",
  NEIN: "nein",
  UNBEKANNT: "weiß nicht",
  NICHT_NOETIG: "nicht nötig (z. B. keine zentrale Heizung oder Ausnahme)",
};

/** Letzter Tag der Frist, § 5 Abs. 3 Satz 1 HeizkostenV */
export const FERNABLESUNG_FRIST = new Date("2026-12-31T00:00:00.000Z");
/** § 6a Abs. 1 Nr. 2 HeizkostenV */
const VERBRAUCHSINFO_AB = new Date("2022-01-01T00:00:00.000Z");

export interface FernablesungsStand {
  fernablesbar: FernablesbarAntwort | null;
  verbrauchsinfo: boolean | null;
}

/** Regel 1. */
export function fernablesungOffen(antwort: FernablesbarAntwort | null): boolean {
  return antwort === null || antwort === "NEIN" || antwort === "UNBEKANNT";
}

export const fristVorbei = (heute: Date) => heute.getTime() > FERNABLESUNG_FRIST.getTime();

/** Zusatz für Objekte mit WEG: wessen Sache die Geräte sind. */
export const WEG_ZUSATZ =
  "In einer Eigentümergemeinschaft entscheidet die Gemeinschaft über die Geräte (§ 3 HeizkostenV); fragen Sie die Hausverwaltung oder den Messdienst. Ihrem Mieter gegenüber gilt das Kürzungsrecht trotzdem.";

const FRAGE: Record<"NEIN" | "UNBEKANNT" | "OFFEN", string> = {
  NEIN: "Laut Prüfpunkt am Wohnobjekt sind die Geräte nicht aus der Ferne ablesbar.",
  UNBEKANNT: "Laut Prüfpunkt am Wohnobjekt ist nicht bekannt, ob die Geräte aus der Ferne ablesbar sind.",
  OFFEN: "Der Prüfpunkt „Verbrauchserfassung fernablesbar?“ am Wohnobjekt ist nicht beantwortet.",
};

/** Text für „Was noch fehlt“ (kurz, je Objekt); null = erledigt. */
export function fernablesungZusatz(antwort: FernablesbarAntwort | null, weg: boolean, heute: Date): string | null {
  if (!fernablesungOffen(antwort)) return null;
  const was = antwort === "NEIN" ? "nicht fernablesbar" : antwort === "UNBEKANNT" ? "nicht bekannt" : "nicht beantwortet";
  const frist = fristVorbei(heute) ? `Frist war der ${formatiereDatum(FERNABLESUNG_FRIST)}` : `Frist bis ${formatiereDatum(FERNABLESUNG_FRIST)}`;
  return `${was} – ${frist}${weg ? ", Hausverwaltung oder Messdienst fragen" : ""}`;
}

/** Lage am Wohnobjekt in ganzen Sätzen (Karte des Prüfpunkts); null = erledigt. */
export function fernablesungLage(s: FernablesungsStand, heute: Date): string | null {
  if (fernablesungOffen(s.fernablesbar)) {
    return fristVorbei(heute)
      ? `Seit dem ${formatiereDatum(FERNABLESUNG_FRIST)} müssen Zähler und Heizkostenverteiler aus der Ferne ablesbar sein (§ 5 Abs. 3 HeizkostenV). Fehlen sie, darf der Mieter seinen Anteil an den Heiz- und Warmwasserkosten um 3 % kürzen (§ 12 Abs. 1 Satz 2), wenn keine Ausnahme greift.`
      : `Zähler und Heizkostenverteiler müssen bis ${formatiereDatum(FERNABLESUNG_FRIST)} aus der Ferne ablesbar sein (§ 5 Abs. 3 HeizkostenV). Danach darf der Mieter seinen Anteil an den Heiz- und Warmwasserkosten um 3 % kürzen (§ 12 Abs. 1 Satz 2), wenn keine Ausnahme greift. Für Geräte, die nach dem 01.12.2021 eingebaut wurden, gilt die Pflicht grundsätzlich schon seit dem Einbau (§ 5 Abs. 2).`;
  }
  return s.fernablesbar === "JA" && s.verbrauchsinfo === false ? INFO_FEHLT : null;
}

const INFO_FEHLT =
  "Die monatliche Verbrauchsinformation wird laut Prüfpunkt nicht verschickt (§ 6a Abs. 1 Nr. 2 HeizkostenV). Der Mieter darf seinen Anteil an den Heiz- und Warmwasserkosten deshalb um 3 % kürzen (§ 12 Abs. 1 Satz 3).";

/** Hinweis an den Heizkosten einer noch nicht versendeten Nebenkostenabrechnung (Regeln 1–3); null = keiner. */
export function fernablesungHinweis(s: FernablesungsStand & { weg: boolean }, zeitraum: Zeitraum, heute: Date): { ton: "warnung" | "info"; text: string } | null {
  if (!fernablesungOffen(s.fernablesbar)) {
    if (s.fernablesbar !== "JA" || s.verbrauchsinfo !== false || zeitraum.bis.getTime() < VERBRAUCHSINFO_AB.getTime()) return null;
    return { ton: "warnung", text: `${INFO_FEHLT} Die App kürzt nicht.` };
  }
  const frage = FRAGE[s.fernablesbar === "NEIN" || s.fernablesbar === "UNBEKANNT" ? s.fernablesbar : "OFFEN"];
  const weg = s.weg ? ` ${WEG_ZUSATZ}` : "";
  if (!fristVorbei(heute)) {
    return {
      ton: "info",
      text: `Heizkosten: ${frage} Bis ${formatiereDatum(FERNABLESUNG_FRIST)} müssen Zähler und Heizkostenverteiler fernablesbar sein (§ 5 Abs. 3 HeizkostenV); danach darf der Mieter seinen Anteil um 3 % kürzen, wenn keine Ausnahme greift (§ 12 Abs. 1 Satz 2).${weg}`,
    };
  }
  const alt = zeitraum.bis.getTime() <= FERNABLESUNG_FRIST.getTime();
  const wenn = s.fernablesbar === "NEIN" ? "Der Mieter darf" : "Fehlen fernablesbare Geräte, darf der Mieter";
  return {
    ton: "warnung",
    text: `Heizkosten: ${frage} Die Frist lief am ${formatiereDatum(FERNABLESUNG_FRIST)} ab (§ 5 Abs. 3 HeizkostenV). ${wenn} seinen Anteil um 3 % kürzen, wenn keine Ausnahme greift (§ 12 Abs. 1 Satz 2).${alt ? ` Ob das auch für diesen Zeitraum bis ${formatiereDatum(zeitraum.bis)} gilt, sagt die Verordnung nicht ausdrücklich.` : ""} Die App kürzt nicht.${weg}`,
  };
}
