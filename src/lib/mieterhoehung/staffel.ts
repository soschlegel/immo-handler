// Staffelmiete (§ 557a BGB, Paket „mieterhoehung“): vereinbarte Staffeln als künftige Mietstufen (Grund „Staffelmiete“). Reine
// Funktionen auf Kalendertagen. Rechtsstand: Dezember 2026. Keine Rechtsberatung.
//
// Regeln:
// 1. Zwischen zwei Mieten liegt mindestens ein Jahr (§ 557a Abs. 2), auch vom Mietbeginn bis zur ersten Staffel. Verstoß ist
//    eine Warnung, kein Fehler: Die App hält fest, was vereinbart ist. Beispiel: Beginn 01.03.2026, Staffel ab 01.02.2027 →
//    Warnung; ab 01.03.2027 → keine.
// 2. Nicht höher als die Miete davor → Warnung.
// 3. Fehler (nichts wird gespeichert): kein Datum oder Betrag, Betrag 0, zweimal derselbe Tag, Tag mit vorhandener Stufe, Tag
//    am oder vor Mietbeginn oder nach dem Mietende.

import { formatiereDatum, plusJahre } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { sortiereStufen, type Laufzeit, type Stufe } from "@/lib/mietkonto/stufen";

export const MAX_STAFFELN = 10;

export interface Staffel {
  gueltigAb: Date | null;
  kaltmieteCent: number | null;
}

export interface StaffelPruefung {
  /** Schlüssel „staffeln.<Nr. ab 0>.gueltigAb“ bzw. „….kaltmiete“ */
  fehler: Record<string, string>;
  warnungen: string[];
}

export function pruefeStaffeln(laufzeit: Laufzeit, stufen: readonly Stufe[], neu: readonly Staffel[]): StaffelPruefung {
  const fehler: Record<string, string> = {};
  const belegt = new Set(stufen.map((s) => s.gueltigAb.getTime()));
  const gesehen = new Set<number>();
  neu.forEach((s, i) => {
    const feld = `staffeln.${i}.gueltigAb`;
    const t = s.gueltigAb?.getTime();
    if (t === undefined) fehler[feld] = "Bitte das Datum angeben.";
    else if (t <= laufzeit.beginn.getTime()) fehler[feld] = `Eine Staffel beginnt nach dem Mietbeginn (${formatiereDatum(laufzeit.beginn)}).`;
    else if (laufzeit.ende && t > laufzeit.ende.getTime()) fehler[feld] = `Das Mietverhältnis endet am ${formatiereDatum(laufzeit.ende)}.`;
    else if (gesehen.has(t)) fehler[feld] = "Dieser Tag steht schon in einer anderen Zeile.";
    else if (belegt.has(t)) fehler[feld] = "Ab diesem Tag gibt es schon eine Mietstufe. Bitte dort ändern.";
    if (t !== undefined) gesehen.add(t);
    if (!s.kaltmieteCent || s.kaltmieteCent <= 0) fehler[`staffeln.${i}.kaltmiete`] = "Bitte die neue Kaltmiete angeben.";
  });
  if (Object.keys(fehler).length > 0) return { fehler, warnungen: [] };

  const neue = neu.map((s) => ({ gueltigAb: s.gueltigAb!, kaltmieteCent: s.kaltmieteCent!, nebenkostenVorauszahlungCent: null, istNeu: true }));
  const alle = sortiereStufen([...stufen.map((s) => ({ ...s, istNeu: false })), ...neue]);
  const warnungen: string[] = [];
  // Vorige Stufe mit anderer Kaltmiete; reine Änderungen der Vorauszahlung unterbrechen das Jahr nicht.
  let davor = alle[0];
  for (const s of alle.slice(1)) {
    if (s.istNeu && s.kaltmieteCent <= davor.kaltmieteCent) {
      warnungen.push(`Die Staffel ab ${formatiereDatum(s.gueltigAb)} ist mit ${euroText(s.kaltmieteCent)} nicht höher als die Miete davor (${euroText(davor.kaltmieteCent)}).`);
    }
    if (s.kaltmieteCent === davor.kaltmieteCent && !s.istNeu) continue;
    if ((s.istNeu || davor.istNeu) && plusJahre(davor.gueltigAb, 1).getTime() > s.gueltigAb.getTime()) {
      warnungen.push(`Zwischen ${formatiereDatum(davor.gueltigAb)} und ${formatiereDatum(s.gueltigAb)} liegt weniger als ein Jahr (§ 557a Abs. 2 BGB).`);
    }
    davor = s;
  }
  return { fehler, warnungen };
}

/** Künftige Staffeln, nächste zuerst. */
export function naechsteStaffeln<S extends Stufe & { grund: string }>(stufen: readonly S[], heute: Date): S[] {
  return sortiereStufen(stufen).filter((s) => s.grund === "STAFFEL" && s.gueltigAb.getTime() > heute.getTime());
}
