// Überschneidung einer Neuvermietung mit Selbstnutzung oder Mietverhältnis (Paket „gefuehrt“): früher Hinweis, der nichts sperrt, was der Dienst erlaubt.
// Verbindlich prüft weiter `pruefeBelegung` beim Anlegen des Mietverhältnisses. Reine Funktion auf Kalendertagen.
//
// Gerechnet wird mit einem unbefristeten Mietverhältnis ab „frei ab“ (bzw. dem Mietbeginn der Vertragsbedingungen).
// 1. Läuft eine Nutzung ohne Ende, passt kein neues Mietverhältnis: `sperrt`.
// 2. Endet sie erst später, verschiebt sich der früheste Beginn. Beispiel: frei ab 01.02.2027, Mietende 28.02.2027 → frühestens 01.03.2027.
// 3. Beginnt eine Nutzung ohne Ende erst später, muss das neue Mietverhältnis vorher enden; Hinweis ohne Sperre.
// Ohne „frei ab“ zählt nur eine Nutzung ohne Ende, denn der Beginn steht dann noch nicht fest.

import { formatiereDatum, plusTage } from "@/lib/datum";
import { ueberschneiden, type Zeitraum } from "@/lib/zeitraum";

export interface Nutzung extends Zeitraum {
  art: "mietverhaeltnis" | "selbstnutzung";
  id: string;
}

export interface BelegungsHinweis {
  art: Nutzung["art"];
  id: string;
  text: string;
  /** Solange das so ist, lässt sich kein Mietverhältnis anlegen. */
  sperrt: boolean;
}

export function belegungsHinweis(nutzungen: readonly Nutzung[], ab: Date | null, heute: Date): BelegungsHinweis | null {
  const beginn = ab ?? heute;
  const treffer = nutzungen.filter((n) => (ab ? ueberschneiden(n, { beginn: ab, ende: null }) : n.ende === null));
  const sperrt = (n: Nutzung) => n.ende === null && n.beginn.getTime() <= beginn.getTime();
  const n = treffer.find(sperrt) ?? [...treffer].sort((a, b) => a.beginn.getTime() - b.beginn.getTime())[0];
  if (!n) return null;
  const selbst = n.art === "selbstnutzung";
  const von = formatiereDatum(n.beginn);
  const text = sperrt(n)
    ? selbst
      ? `Die Einheit ist seit ${von} selbst genutzt, ohne Enddatum. Ein Mietverhältnis lässt sich erst anlegen, wenn das Ende der Selbstnutzung eingetragen ist.`
      : `Das Mietverhältnis ab ${von} hat kein Enddatum. Ein neues lässt sich erst anlegen, wenn sein Ende eingetragen ist.`
    : n.ende
      ? `${selbst ? "Die Selbstnutzung" : "Das Mietverhältnis"} ab ${von} geht bis ${formatiereDatum(n.ende)}. Das neue Mietverhältnis kann frühestens am ${formatiereDatum(plusTage(n.ende, 1))} beginnen.`
      : `Ab ${von} ist schon ${selbst ? "eine Selbstnutzung" : "ein Mietverhältnis"} eingetragen. Ein neues Mietverhältnis müsste vorher enden.`;
  return { art: n.art, id: n.id, text, sperrt: sperrt(n) };
}
