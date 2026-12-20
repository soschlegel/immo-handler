// Welcher KI-Endpunkt gilt (reine Funktionen; die Datenbankabfrage steht in `wirksam.ts`).
//
// Reihenfolge: der aktive Endpunkt aus der Datenbank. Gibt es keinen eingerichteten Endpunkt, als Rückfall
// ANTHROPIC_API_KEY aus der Umgebung (Modell ANTHROPIC_MODEL). Sind Endpunkte eingerichtet, aber keiner aktiv,
// gilt „keine KI“ – bewusst kein stiller Rückfall auf die Umgebung.

import type { KiEndpunktFaehigkeit } from "@/lib/ki-grundlage";

export type KiEndpunktArt = "ANTHROPIC" | "OPENAI_KOMPATIBEL";

export const STANDARD_MODELL = "claude-opus-5-5";

export const ART_BEZEICHNUNG: Record<KiEndpunktArt, string> = {
  ANTHROPIC: "Anthropic (Claude API)",
  OPENAI_KOMPATIBEL: "OpenAI-kompatibel",
};

/** Gespeicherter Endpunkt, wie ihn die Datenbank liefert (Key noch verschlüsselt). */
export interface KiEndpunktZeile {
  id: string;
  name: string;
  art: KiEndpunktArt;
  basisUrl: string | null;
  modell: string;
  apiKeyVerschluesselt: string | null;
  kannDateien: boolean;
}

export type WirksamerEndpunkt =
  | { quelle: "keine"; endpunkteEingerichtet: boolean }
  | { quelle: "datenbank"; endpunkt: KiEndpunktZeile }
  | { quelle: "umgebung"; modell: string; apiKey: string };

/** Endpunkt mit entschlüsseltem Key – nur im Server-Prozess für den Aufruf, nie ausgeben oder protokollieren. */
export interface AufrufEndpunkt {
  name: string;
  art: KiEndpunktArt;
  basisUrl: string | null;
  modell: string;
  apiKey: string | null;
  kannDateien: boolean;
}

export const NAME_UMGEBUNG = "aus der Umgebung";

export function bestimmeWirksamenEndpunkt(
  anzahlEingerichtet: number,
  aktiv: KiEndpunktZeile | null,
  umgebung: Record<string, string | undefined>,
): WirksamerEndpunkt {
  if (aktiv) return { quelle: "datenbank", endpunkt: aktiv };
  if (anzahlEingerichtet > 0) return { quelle: "keine", endpunkteEingerichtet: true };
  const key = umgebung.ANTHROPIC_API_KEY?.trim();
  if (key) return { quelle: "umgebung", modell: umgebung.ANTHROPIC_MODEL?.trim() || STANDARD_MODELL, apiKey: key };
  return { quelle: "keine", endpunkteEingerichtet: false };
}

/** Zustand in einem Satz für die Oberfläche (ohne Key und ohne Adresse). */
export function zustandsSatz(w: WirksamerEndpunkt): string {
  switch (w.quelle) {
    case "datenbank":
      return `Aktiv: ${w.endpunkt.name} (${ART_BEZEICHNUNG[w.endpunkt.art]}, Modell ${w.endpunkt.modell})`;
    case "umgebung":
      return `Aus der Umgebung: Anthropic (Claude API), Modell ${w.modell}`;
    case "keine":
      return w.endpunkteEingerichtet ? "Keine KI aktiv – kein Endpunkt ist aktiviert" : "Keine KI eingerichtet";
  }
}

/**
 * Was der wirksame Endpunkt kann: Art und ob er Dateien liest. Ohne Endpunkt (nur in Tests mit ersetztem Aufruf)
 * wie die Claude API.
 */
export function endpunktFaehigkeit(w: WirksamerEndpunkt): KiEndpunktFaehigkeit {
  if (w.quelle === "datenbank") {
    return { art: w.endpunkt.art, kannDateien: w.endpunkt.art === "ANTHROPIC" || w.endpunkt.kannDateien };
  }
  return { art: "ANTHROPIC", kannDateien: true };
}

/** Kurze Angabe, wer auswertet, z. B. „Ollama (llama3.2)“; null ohne KI. */
export function auswerterText(w: WirksamerEndpunkt): string | null {
  if (w.quelle === "datenbank") return `${w.endpunkt.name} (${w.endpunkt.modell})`;
  if (w.quelle === "umgebung") return `Anthropic ${NAME_UMGEBUNG} (${w.modell})`;
  return null;
}

/**
 * Prüft und vereinheitlicht die Basisadresse eines OpenAI-kompatiblen Endpunkts. Nur http/https, keine
 * Zugangsdaten in der Adresse, kein Abfrage- oder Fragmentteil; abschließende „/“ werden entfernt.
 *
 * Bewusste Ausnahme vom sonst üblichen Schutz gegen Anfragen ins eigene Netz (SSRF): Adressen im eigenen
 * Netz und `localhost` sind erlaubt, weil lokale Modelle (Ollama, LM Studio) genau dort laufen und nur
 * Administratoren die Adresse setzen können.
 *
 * Ergebnis: die vereinheitlichte Adresse oder eine Meldung für das Formular.
 */
export function pruefeBasisUrl(eingabe: string): { ok: true; url: string } | { ok: false; meldung: string } {
  const text = eingabe.trim();
  if (!text) return { ok: false, meldung: "Bitte die Adresse angeben, z. B. http://localhost:11434/v1." };
  if (text.length > 500) return { ok: false, meldung: "Die Adresse ist zu lang." };
  if (/\s/.test(text)) return { ok: false, meldung: "Die Adresse darf keine Leerzeichen enthalten." };
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, meldung: "Bitte eine vollständige Adresse mit http:// oder https:// angeben." };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, meldung: "Nur Adressen mit http:// oder https:// sind erlaubt." };
  }
  if (url.username || url.password || /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*@/i.test(text)) {
    return { ok: false, meldung: "Zugangsdaten gehören nicht in die Adresse, sondern in das Feld API-Key." };
  }
  if (url.search || text.includes("?")) return { ok: false, meldung: "Die Adresse darf keinen Abfrageteil (?…) enthalten." };
  if (url.hash || text.includes("#")) return { ok: false, meldung: "Die Adresse darf keinen Teil mit # enthalten." };
  const pfad = url.pathname.replace(/\/+$/, "");
  return { ok: true, url: `${url.protocol}//${url.host}${pfad}` };
}

/** Ursprung (Schema, Host, Port) einer Adresse; null, wenn ungültig. */
export function ursprung(adresse: string | null): string | null {
  if (!adresse) return null;
  try {
    return new URL(adresse).origin;
  } catch {
    return null;
  }
}
