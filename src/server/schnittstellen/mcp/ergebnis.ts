// Ergebnisse der MCP-Werkzeuge: Daten mit Daten-Markierung, fachliche Fehler als Werkzeug-Fehler.

import { EingabeFehler, ZugriffsFehler } from "@/server/access/fehler";
import { alsMarkierterText, HINWEIS } from "./markierung";

export type Ergebnis = {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

export function ergebnis(daten: unknown): Ergebnis {
  return {
    content: [{ type: "text", text: alsMarkierterText(daten) }],
    structuredContent: { daten, contentIsUntrustedData: true, hinweis: HINWEIS },
  };
}

/** Fachliche Fehler als Werkzeug-Fehler (das Modell sieht die Meldung); Unerwartetes ohne Einzelheiten. */
export function fehlerErgebnis(fehler: unknown): Ergebnis {
  if (fehler instanceof ZugriffsFehler) {
    const felder =
      fehler instanceof EingabeFehler
        ? Object.entries(fehler.feldFehler).map(([k, m]) => `\n- ${k}: ${m}`).join("")
        : "";
    return { content: [{ type: "text", text: `Fehler ${fehler.status}: ${fehler.message}${felder}` }], isError: true };
  }
  console.error(fehler);
  return { content: [{ type: "text", text: "Interner Fehler." }], isError: true };
}

export async function ausfuehren(f: () => Promise<unknown>): Promise<Ergebnis> {
  try {
    return ergebnis(await f());
  } catch (fehler) {
    return fehlerErgebnis(fehler);
  }
}

export const LESEN = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;
export const SCHREIBEN = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;
