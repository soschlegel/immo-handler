// Reiter der Einheit (Seite /wohnungen/[id], Paket „navigation“) und wohin frühere Adressen führen. Namen und Reihenfolge: `reiter.ts`,
// Mechanik wie am Wohnobjekt (`detail-reiter.ts`). „Kauf“ gibt es nur bei Kandidaten und bei gekauften Einheiten mit Kaufrechnung, sonst
// stehen die Kaufdaten auf der Übersicht; bei Kandidaten steht er gleich hinter der Übersicht. Reine Funktionen, auch für Links.

import { zeigt, type Ansicht } from "@/lib/ansicht/bereiche";
import { detailReiter, type DetailReiterWahl } from "./detail-reiter";
import { FRUEHERE_REITER, reiterText, reiterVon, UMGEZOGEN, type ReiterVon } from "./reiter";

export type EinheitReiter = ReiterVon<"wohnung">;
export const EINHEIT_REITER = reiterVon("wohnung");

/** Abschnitte mit Anker (`#zaehler`) und ihr Reiter. */
export const EINHEIT_ABSCHNITTE = {
  // ohne eigenen Reiter „Kauf“
  kauf: "uebersicht",
  interessenten: "vermietung",
  uebergaben: "vermietung",
  buchungen: "geld",
  abrechnungen: "geld",
  dokumente: "dokumente",
  emails: "dokumente",
  schaeden: "vorgaenge",
  aufgaben: "vorgaenge",
  vertraege: "vorgaenge",
  zaehler: "zaehler",
} as const satisfies Record<string, EinheitReiter>;
export type EinheitAbschnitt = keyof typeof EINHEIT_ABSCHNITTE;

/** Einzelne Einträge und Teile des Abschnitts Buchungen (`#aufgabe-<id>`, `#abschreibung-<id>`). */
const EINTRAGS_ANKER: Record<string, EinheitAbschnitt> = {
  darlehen: "buchungen",
  grundsteuer: "buchungen",
  abschreibung: "buchungen",
  wirtschaftsgueter: "buchungen",
  aufgabe: "aufgaben",
  vertrag: "vertraege",
};

/** Formulare im Detailfeld (`?formular=buchung:<id>`) und der Abschnitt mit ihrem Knopf; die übrigen stehen im Kopf oder auf der Übersicht. */
export const EINHEIT_FORMULARE: Record<string, EinheitAbschnitt> = {
  neuvermietung: "interessenten",
  buchung: "buchungen",
  beleg: "buchungen",
  darlehen: "buchungen",
  grundsteuer: "buchungen",
  abschreibung: "buchungen",
  wirtschaftsgut: "buchungen",
  dokument: "dokumente",
  "titel-vorschlaege": "dokumente",
  schaden: "schaeden",
  aufgabe: "aufgaben",
  vertrag: "vertraege",
  zaehler: "zaehler",
  zaehlerstand: "zaehler",
};

export const EINHEIT_SEITE = detailReiter<EinheitReiter, EinheitAbschnitt>({
  pfad: "/wohnungen",
  reiter: EINHEIT_REITER,
  abschnitte: EINHEIT_ABSCHNITTE,
  eintragsAnker: EINTRAGS_ANKER,
  formulare: EINHEIT_FORMULARE,
  fruehereReiter: FRUEHERE_REITER.wohnung,
  umgezogen: UMGEZOGEN.wohnung,
});

/** Adresse eines Reiters der Einheit bzw. mit Sprung zum Abschnitt. */
export const einheitReiterHref = EINHEIT_SEITE.reiterHref;
export const einheitAbschnittHref = EINHEIT_SEITE.abschnittHref;

/** Welcher Reiter offen ist; `kauf`: ob die Einheit den Reiter „Kauf“ zeigt (sonst stehen die Kaufdaten auf der Übersicht). */
export function waehleEinheitReiter(roh: string | string[] | undefined, o: { kauf: boolean; formular?: string | string[] }): DetailReiterWahl<EinheitReiter, EinheitAbschnitt> {
  const wahl = EINHEIT_SEITE.waehle(roh, { formular: o.formular });
  return wahl.reiter === "kauf" && !o.kauf ? { reiter: "uebersicht", abschnitt: "kauf", umleiten: true } : wahl;
}

/**
 * Sichtbare Reiter der Einheit. Paket „ansicht“: ohne Vermietung kein Exposé, außer der Reiter ist gerade offen (`offen`), z. B. über einen
 * Link; „Vermietung“ heißt dann „Nutzung“ und zeigt die Selbstnutzung. Paket „nachzug“: Bei Kaufkandidaten (`kandidat`) geht es zuerst um
 * den Kauf, darum steht „Kauf“ dort direkt hinter der Übersicht; im Bestand gilt die Reihenfolge des Schemas.
 */
export function sichtbareEinheitReiter(o: { kauf: boolean; kandidat?: boolean }, ansicht: Ansicht = "BEIDES", offen?: EinheitReiter): EinheitReiter[] {
  const sichtbar = EINHEIT_REITER.filter((r) => (r !== "kauf" || o.kauf) && (r !== "expose" || r === offen || zeigt(ansicht, "expose")));
  if (!o.kandidat || !o.kauf) return sichtbar;
  const [uebersicht, ...weitere] = sichtbar.filter((r) => r !== "kauf");
  return [uebersicht, "kauf", ...weitere];
}

export function einheitReiterText(r: EinheitReiter, ansicht: Ansicht = "BEIDES"): { text: string; kurz?: string } {
  return r === "vermietung" && !zeigt(ansicht, "mietverhaeltnisse") ? { text: "Nutzung" } : reiterText(r);
}

/**
 * Zeigt die Einheit den Reiter „Kauf“? Bei Kaufkandidaten immer, bei Einheiten im Bestand nur mit Kaufrechnung
 * (Szenario des Kaufrechners am Objekt); sonst stehen die Kaufdaten auf der Übersicht.
 */
export function zeigtKaufReiter(kandidat: boolean, kaufrechnung: boolean, status: string): boolean {
  return kandidat || (status === "BESTAND" && kaufrechnung);
}
