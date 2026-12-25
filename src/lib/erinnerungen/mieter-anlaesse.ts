// Mitteilungen aufs Gerät von Mietern (Paket „nacharbeit7“): die Anlässe mit ihrem festen Text und ihren Regeln. Reine Daten und
// Funktionen. Getrennt von den Anlässen der Verwaltung (./anlaesse.ts): Kein Mieter bekommt je einen von dort und umgekehrt.
//
// Datenschutz: Der Text läuft über den Push-Dienst des Browser-Herstellers und steht auf dem Sperrbildschirm. Er ist deshalb FEST
// – kein Titel, kein Freitext, kein Termin, kein Name, keine Anschrift, auch nicht „mit Einzelheiten“.
//
// Regeln je Anlass (`mitteilungFaellig`):
// - Bündelung: Eine Neuigkeit geht erst hinaus, wenn zum selben Eintrag `SAMMEL_MS` nichts Neues dazukam; zwischen zwei Mitteilungen
//   zum selben Eintrag liegen mindestens `abstandMs`. Beispiel: Status um 10:00, Nachricht um 10:03 → eine Mitteilung um 10:08.
// - Grenze: höchstens `MAX_JE_TAG` in 24 Stunden je Mietverhältnis über alle Anlässe; was darüber liegt, wartet.
// - Ruhezeit: fest 21–7 Uhr deutscher Zeit; danach eine Mitteilung je Eintrag für alles, was sich angesammelt hat.
// - Nachgeholt wird höchstens `FENSTER_MS` lang; danach bleibt nur der Hinweis im Mieterbereich.
//
// Ein weiterer Anlass: Eintrag in MIETER_ANLAESSE und MIETER_ANLASS sowie eine Suche in src/server/erinnerungen/mieter-lauf.ts.

import type { Mitteilung } from "./anlaesse";
import { berlinZeit, inRuhezeit } from "./regeln";

export const MIETER_ANLAESSE = ["schaden-neues"] as const;
export type MieterAnlass = (typeof MIETER_ANLAESSE)[number];

export interface MieterAnlassRegel {
  titel: string;
  text: string;
  /** Mindestabstand zweier Mitteilungen zum selben Eintrag */
  abstandMs: number;
  ruheVon: number;
  ruheBis: number;
}

const MINUTE_MS = 60 * 1000;
export const SAMMEL_MS = 5 * MINUTE_MS;
export const MAX_JE_TAG = 10;
export const TAG_FENSTER_MS = 24 * 60 * MINUTE_MS;
export const FENSTER_MS = 48 * 60 * MINUTE_MS;

export const MIETER_ANLASS: Record<MieterAnlass, MieterAnlassRegel> = {
  "schaden-neues": {
    titel: "Neues zu Ihrer Meldung",
    text: "Zu Ihrer Schadensmeldung gibt es eine Neuigkeit.",
    abstandMs: 15 * MINUTE_MS,
    ruheVon: 21,
    ruheBis: 7,
  },
};

/** Die Mitteilung, wie sie hinausgeht; `ziel` ist ein Pfad im Mieterbereich (Ids, keine Inhalte). */
export function mieterMitteilung(anlass: MieterAnlass, ziel: string): Mitteilung {
  const { titel, text } = MIETER_ANLASS[anlass];
  return { titel, text, ziel };
}

export interface MitteilungsLage {
  /** Zeitpunkt der letzten Neuigkeit */
  neuAm: Date;
  /** bis wohin Neuigkeiten zu diesem Eintrag schon mitgeteilt sind */
  mitgeteiltBis: Date | null;
  /** letzter Versand zu diesem Eintrag, auch ein gescheiterter */
  zuletztAm: Date | null;
  /** Mitteilungen dieses Mietverhältnisses in den letzten 24 Stunden */
  zahlAmTag: number;
}

/** Geht zu dieser Neuigkeit jetzt eine Mitteilung hinaus? Regeln im Dateikopf. */
export function mitteilungFaellig(l: MitteilungsLage, regel: MieterAnlassRegel, jetzt: Date): boolean {
  const seit = (d: Date) => jetzt.getTime() - d.getTime();
  if (l.mitgeteiltBis && l.mitgeteiltBis.getTime() >= l.neuAm.getTime()) return false;
  if (seit(l.neuAm) < SAMMEL_MS || seit(l.neuAm) > FENSTER_MS) return false;
  if (l.zuletztAm && seit(l.zuletztAm) < regel.abstandMs) return false;
  if (l.zahlAmTag >= MAX_JE_TAG) return false;
  return !inRuhezeit(berlinZeit(jetzt).stunde, regel.ruheVon, regel.ruheBis);
}
