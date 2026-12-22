// Prozent in Basispunkten (1 % = 100 bp): Eingabe lesen (Paket „pflege3“: vorher zwei fast gleiche Parser in
// eigentum.ts und kaufrechner/format.ts). Reine Funktionen, ohne Intl.

export interface ProzentGrenzen {
  /** kleinster erlaubter Wert in bp (einschließlich) */
  min: number;
  /** größter erlaubter Wert in bp (einschließlich) */
  max: number;
  /** „3,“ bzw. „3.“ ohne Nachkommastellen zulassen */
  punktOhneStellen: boolean;
}

/**
 * „33,33“, „3.57 %“, „50“ → Basispunkte; höchstens drei Vor- und zwei Nachkommastellen, Leerraum und „%“ egal.
 * null bei ungültiger Eingabe oder außerhalb von min … max.
 */
export function leseProzentInBp(eingabe: string | number, g: ProzentGrenzen): number | null {
  const text = String(eingabe).trim().replace(/\s|%/g, "").replace(",", ".");
  const m = (g.punktOhneStellen ? /^(\d{1,3})(?:\.(\d{0,2}))?$/ : /^(\d{1,3})(?:\.(\d{1,2}))?$/).exec(text);
  if (!m) return null;
  const bp = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || "0");
  return bp >= g.min && bp <= g.max ? bp : null;
}
