// Reiter der Einheit (Seite /wohnungen/[id]) und wohin frühere Reiter-Adressen führen (Paket „navigation“,
// Entscheidung des Eigentümers): Überblick | Vermietung | Geld | Zähler & Dokumente | Exposé, dazu „Kauf“ nur bei
// Kandidaten und bei gekauften Einheiten mit Kaufrechnung. Die Ids der Reiter bleiben die bisherigen, wo der Inhalt
// derselbe ist (`mietverhaeltnisse`, `finanzen`, `dokumente`, `expose`), damit bestehende Links ohne Umweg gelten.

import { zeigt, type Ansicht } from "@/lib/ansicht/bereiche";

export const EINHEIT_REITER = [
  // Ein Reiter je Zeile, damit Pakete sich nicht in die Quere kommen (AGENTS.md, Projektregeln).
  // Paket „navigation“: fünf Reiter (bis 0.2.62 zehn); „Kauf“ nur bei Kandidaten und gekauften mit Kaufrechnung.
  "ueberblick",
  "kauf",
  "mietverhaeltnisse",
  "finanzen",
  "dokumente",
  "expose",
] as const;

export type EinheitReiter = (typeof EINHEIT_REITER)[number];

export const EINHEIT_REITER_TITEL: Record<EinheitReiter, string> = {
  ueberblick: "Überblick",
  kauf: "Kauf",
  mietverhaeltnisse: "Vermietung",
  finanzen: "Geld",
  dokumente: "Zähler & Dokumente",
  expose: "Exposé",
};

/**
 * Frühere Reiter (bis 0.2.62) und wo ihr Inhalt jetzt steht: Reiter und Abschnitt (Anker). Die alten Adressen
 * (`?reiter=zaehler` in Lesezeichen, Erinnerungen, Hilfe) führen per Weiterleitung dorthin.
 */
export const FRUEHERE_REITER: Record<string, { reiter: EinheitReiter; abschnitt: string }> = {
  abrechnungen: { reiter: "finanzen", abschnitt: "abrechnungen" },
  aufgaben: { reiter: "ueberblick", abschnitt: "aufgaben" },
  zaehler: { reiter: "dokumente", abschnitt: "zaehler" },
  emails: { reiter: "dokumente", abschnitt: "emails" },
};

export interface ReiterWahl {
  reiter: EinheitReiter;
  /** Abschnitt im Reiter, zu dem gesprungen wird (nur bei einer Weiterleitung) */
  abschnitt: string | null;
  /** Adresse nennt einen früheren oder hier nicht gezeigten Reiter: auf `reiter#abschnitt` weiterleiten */
  umleiten: boolean;
}

/** Welcher Reiter offen ist; `kauf`: ob die Einheit den Reiter „Kauf“ zeigt (sonst steht der Kauf im Überblick). */
export function waehleEinheitReiter(roh: string | string[] | undefined, kauf: boolean): ReiterWahl {
  const wert = Array.isArray(roh) ? roh[0] : roh;
  const frueher = wert ? FRUEHERE_REITER[wert] : undefined;
  if (frueher) return { ...frueher, umleiten: true };
  if (wert === "kauf" && !kauf) return { reiter: "ueberblick", abschnitt: "kauf", umleiten: true };
  const reiter = EINHEIT_REITER.find((r) => r === wert) ?? "ueberblick";
  return { reiter, abschnitt: null, umleiten: false };
}

/**
 * Sichtbare Reiter der Einheit. Paket „ansicht“: ohne Vermietung kein Exposé, außer der Reiter ist gerade offen (`offen`), z. B. über einen
 * Link; „Vermietung“ heißt dann „Nutzung“ und zeigt die Selbstnutzung.
 */
export function sichtbareEinheitReiter(kauf: boolean, ansicht: Ansicht = "BEIDES", offen?: EinheitReiter): EinheitReiter[] {
  return EINHEIT_REITER.filter((r) => (r !== "kauf" || kauf) && (r !== "expose" || r === offen || zeigt(ansicht, "expose")));
}

export function einheitReiterTitel(r: EinheitReiter, ansicht: Ansicht = "BEIDES"): string {
  return r === "mietverhaeltnisse" && !zeigt(ansicht, "mietverhaeltnisse") ? "Nutzung" : EINHEIT_REITER_TITEL[r];
}

/**
 * Zeigt die Einheit den Reiter „Kauf“? Bei Kaufkandidaten immer, bei Einheiten im Bestand nur mit Kaufrechnung
 * (Szenario des Kaufrechners am Objekt); sonst stehen die Kaufdaten im Überblick.
 */
export function zeigtKaufReiter(kandidat: boolean, kaufrechnung: boolean, status: string): boolean {
  return kandidat || (status === "BESTAND" && kaufrechnung);
}

/** Adresse eines Abschnitts der Einheit (für Links aus Listen, Erinnerungen und Brotkrumen). */
export function einheitAbschnittHref(wohnungId: string, frueherReiter: keyof typeof FRUEHERE_REITER): string {
  const z = FRUEHERE_REITER[frueherReiter];
  return `/wohnungen/${wohnungId}?reiter=${z.reiter}#${z.abschnitt}`;
}
