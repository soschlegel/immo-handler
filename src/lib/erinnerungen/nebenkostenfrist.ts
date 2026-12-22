// Abrechnungsfrist der Nebenkostenabrechnung als Anlass einer Erinnerung (Paket „erinnerungen“). Eigene, bewusst
// kleine Regel in einer Datei: Nach dem Zusammenführen mit dem Paket „nebenkosten“ soll sie auf dessen Funktion
// umgestellt werden (Hinweis für den Hauptagenten).
//
// Regel (Vorgabe des Hauptagenten): Für das abgelaufene Kalenderjahr J (= Vorjahr des Stichtags) braucht jedes
// Mietverhältnis eine Abrechnung, wenn es in J lief und in J eine Vorauszahlung vereinbart war (eine Mietstufe mit
// Vorauszahlung > 0 galt an mindestens einem Tag in J). Erledigt ist das, sobald es für J eine Nebenkostenabrechnung
// mit Status „versendet“ oder „erledigt“ gibt. Frist ist der 31.12. des Folgejahres: „spätestens bis zum Ablauf des
// zwölften Monats nach Ende des Abrechnungszeitraums“ (§ 556 Abs. 3 Satz 2 BGB); danach ist eine Nachforderung
// ausgeschlossen, außer der Vermieter hat die Verspätung nicht zu vertreten (Satz 3). Nachgelesen am 22.12.2026 unter
// https://www.gesetze-im-internet.de/bgb/__556.html. Erinnert wird 90, 30 und 7 Tage vorher
// (`nebenkostenStufe`). Abrechnungszeiträume, die nicht dem Kalenderjahr folgen, kennt diese Regel nicht.
// Beispiel: Stichtag 22.12.2026 → J = 2025, Frist 31.12.2026, 9 Tage → Stufe 30 (ab 24.12. Stufe 7).

import type { Stufe } from "@/lib/mietkonto/stufen";
import { sortiereStufen } from "@/lib/mietkonto/stufen";
import { nebenkostenStufe, tageBis } from "./regeln";

export interface AbrechnungsFrist {
  jahr: number;
  frist: Date;
  stufe: 90 | 30 | 7 | null;
}

export function abrechnungsFrist(heute: Date): AbrechnungsFrist {
  const jahr = heute.getUTCFullYear() - 1;
  const frist = new Date(Date.UTC(jahr + 1, 11, 31));
  return { jahr, frist, stufe: nebenkostenStufe(tageBis(frist, heute)) };
}

/** Lief das Mietverhältnis in `jahr` mit einer Vorauszahlung > 0 (an mindestens einem Tag)? */
export function brauchtAbrechnung(mv: { beginn: Date; ende: Date | null; stufen: readonly Stufe[] }, jahr: number): boolean {
  const von = Date.UTC(jahr, 0, 1);
  const bis = Date.UTC(jahr, 11, 31);
  const start = Math.max(von, mv.beginn.getTime());
  const ende = Math.min(bis, mv.ende ? mv.ende.getTime() : bis);
  if (start > ende) return false;
  const sortiert = sortiereStufen(mv.stufen);
  return sortiert.some((stufe, i) => {
    const ab = Math.max(start, i === 0 ? mv.beginn.getTime() : stufe.gueltigAb.getTime());
    const naechste = sortiert[i + 1];
    const bisStufe = naechste ? Math.min(ende, naechste.gueltigAb.getTime() - 1) : ende;
    return (stufe.nebenkostenVorauszahlungCent ?? 0) > 0 && ab <= bisStufe;
  });
}
