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

/**
 * Nachkommastellen der Anzeige: `zwei` immer zwei („3,50 %“, Zinssätze), `ohneNullen` bis zwei ohne Nullen am Ende
 * („3,5 %“, Hinweise), `ganzOderZwei` keine bei ganzen Zahlen, sonst zwei („50 %“, „33,33 %“, Anteile).
 */
export type ProzentStellen = "zwei" | "ohneNullen" | "ganzOderZwei";

/** Basispunkte → „3,50 %“ (Paket „pflege3“: eine Schreibweise): geschütztes Leerzeichen vor „%“, „−“ bei negativen. */
export function formatiereBp(bp: number, stellen: ProzentStellen): string {
  const betrag = Math.abs(Math.round(bp));
  const ganz = String(Math.floor(betrag / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  let nach = String(betrag % 100).padStart(2, "0");
  if (stellen === "ohneNullen") nach = nach.replace(/0+$/, "");
  if (stellen === "ganzOderZwei" && nach === "00") nach = "";
  return `${bp < 0 ? "\u2212" : ""}${ganz}${nach ? `,${nach}` : ""}\u00a0%`;
}
