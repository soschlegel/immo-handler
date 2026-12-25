// Angaben der Wohnungsgeberbestätigung nach § 19 Abs. 3 BMG (Paket „interessenten“): eine Quelle für das PDF und den Block „Angaben für
// den Onlinedienst“. Reine Funktionen; Rechtsstand in ./regeln.ts.

import { formatiereDatum } from "@/lib/datum";
import { ortAus } from "@/lib/schreiben/brief";

export interface WgbDaten {
  wohnungsgeber: { name: string; anschrift: string }[];
  /** nur wenn der Wohnungsgeber nicht Eigentümer ist */
  eigentuemer: string | null;
  einzug: Date;
  /** Anschrift der Wohnung mit Zusatz und Lage */
  wohnung: { strasse: string; plz: string; ort: string; lage: string | null };
  personen: string[];
  /** unterschreibt für den Wohnungsgeber */
  beauftragt: string | null;
  datum: Date;
}

export interface WgbFeld {
  titel: string;
  wert: string;
}

const einzeilig = (t: string) => t.replace(/\s*\n\s*/g, ", ").trim();

/** Die Angaben in der Reihenfolge des Gesetzes; je Feld ein Wert zum Kopieren. */
export function wgbFelder(d: Omit<WgbDaten, "beauftragt" | "datum">): WgbFeld[] {
  const mehrere = d.wohnungsgeber.length > 1;
  return [
    ...d.wohnungsgeber.flatMap((w, i) => [
      { titel: `Name des Wohnungsgebers${mehrere ? ` (${i + 1})` : ""}`, wert: w.name },
      { titel: `Anschrift des Wohnungsgebers${mehrere ? ` (${i + 1})` : ""}`, wert: einzeilig(w.anschrift) },
    ]),
    ...(d.eigentuemer ? [{ titel: "Name des Eigentümers", wert: d.eigentuemer }] : []),
    { titel: "Einzugsdatum", wert: formatiereDatum(d.einzug) },
    { titel: "Straße und Hausnummer der Wohnung", wert: d.wohnung.strasse },
    ...(d.wohnung.lage ? [{ titel: "Lage der Wohnung", wert: d.wohnung.lage }] : []),
    { titel: "PLZ und Ort der Wohnung", wert: `${d.wohnung.plz} ${d.wohnung.ort}` },
    ...d.personen.map((p, i) => ({ titel: d.personen.length > 1 ? `Einziehende Person (${i + 1})` : "Einziehende Person", wert: p })),
  ];
}

/** „Leipzig, 01.03.2027“ */
export function wgbOrtDatum(d: Pick<WgbDaten, "wohnungsgeber" | "datum">): string {
  const ort = d.wohnungsgeber[0] ? ortAus(d.wohnungsgeber[0].anschrift) : null;
  return `${ort ? `${ort}, ` : ""}${formatiereDatum(d.datum)}`;
}

export const WGB_TITEL = "Wohnungsgeberbestätigung";
export const WGB_VORLAGE = { version: "1.0", stand: "25.12.2026" } as const;
export const WGB_SATZ = "Hiermit wird der Einzug der genannten Personen in die genannte Wohnung zum genannten Datum bestätigt.";
