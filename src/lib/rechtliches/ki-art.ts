// Art des wirksamen KI-Endpunkts für die Datenschutzerklärung: fremder Dienst oder im eigenen Netz. Veröffentlicht
// wird nur die Art, nie Name, Modell oder Adresse. Im Zweifel „fremd“ (lieber einen Empfänger zu viel nennen).

import type { KiArt } from "./kontext";

/** Ob ein Rechnername bzw. eine IP im eigenen Netz liegt (localhost, private und link-lokale Bereiche, Namen ohne Punkt). */
export function istEigenesNetz(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!h) return false;
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  if (/\.(?:local|lan|internal|home\.arpa)$/.test(h)) return true;
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  if (h.includes(":")) {
    // IPv6: Loopback, eindeutige lokale Adressen (fc00::/7), link-lokal (fe80::/10).
    return h === "::1" || /^f[cd][0-9a-f]{0,2}:/.test(h) || /^fe[89ab][0-9a-f]?:/.test(h);
  }
  // Name ohne Punkt, z. B. ein Dienst im selben Docker-Netz („ollama“).
  return !h.includes(".");
}

/** Art eines Endpunkts: Anthropic immer fremd; OpenAI-kompatibel nach der Basisadresse. */
export function kiArtVon(endpunkt: { art: "ANTHROPIC" | "OPENAI_KOMPATIBEL"; basisUrl: string | null }): KiArt {
  if (endpunkt.art === "ANTHROPIC" || !endpunkt.basisUrl) return "fremd";
  try {
    return istEigenesNetz(new URL(endpunkt.basisUrl).hostname) ? "lokal" : "fremd";
  } catch {
    return "fremd";
  }
}
