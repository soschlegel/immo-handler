// Welcher KI-Endpunkt gilt (reine Regel, ohne Aufruf einer KI). Genutzt von src/server/ki/wirksam.ts und der Datenschutzerklärung
// (src/server/dienste/rechtliches.ts).
//
// Reihenfolge: der aktive Endpunkt aus der Datenbank. Gibt es keinen eingerichteten Endpunkt, als Rückfall
// ANTHROPIC_API_KEY aus der Umgebung (Modell ANTHROPIC_MODEL). Sind Endpunkte eingerichtet, aber keiner aktiv,
// gilt „keine KI“ – bewusst kein stiller Rückfall auf die Umgebung.

export const STANDARD_MODELL = "claude-opus-5-5";

export type Wirksam<Endpunkt> =
  | { quelle: "keine"; endpunkteEingerichtet: boolean }
  | { quelle: "datenbank"; endpunkt: Endpunkt }
  | { quelle: "umgebung"; modell: string; apiKey: string };

export function bestimmeWirksamenEndpunkt<Endpunkt>(
  anzahlEingerichtet: number,
  aktiv: Endpunkt | null,
  umgebung: Record<string, string | undefined>,
): Wirksam<Endpunkt> {
  if (aktiv) return { quelle: "datenbank", endpunkt: aktiv };
  if (anzahlEingerichtet > 0) return { quelle: "keine", endpunkteEingerichtet: true };
  const key = umgebung.ANTHROPIC_API_KEY?.trim();
  if (key) return { quelle: "umgebung", modell: umgebung.ANTHROPIC_MODEL?.trim() || STANDARD_MODELL, apiKey: key };
  return { quelle: "keine", endpunkteEingerichtet: false };
}
