// Eingebettete Bilder in E-Mails (Signaturen, Logos, Symbole, Zählpixel) von echten Bild-Anhängen unterscheiden.
// Reine Funktionen ohne neue Abhängigkeit: Abmessungen werden aus dem Dateikopf gelesen (PNG, JPEG, GIF, WebP, TIFF).
//
// Regel (Entwurf, Abschnitt „E-Mail-Abruf“):
// - Nur Bilder (image/*) können übersprungen werden; PDFs und alles andere bleiben immer Anhänge.
// - Kleinstbild: lesbares Bild unter KLEINSTBILD_BYTES → übersprungen, gleich ob markiert (Zählpixel, Social-Icons, Abstandhalter).
// - Sonst nur mit Einbettungs-Merkmal (Disposition inline, Content-ID mit `cid:`-Verweis im HTML, Content-ID ohne
//   „attachment“, Outlook-Name image001.png) UND klein: längste Kante ≤ EINGEBETTET_MAX_KANTE px bzw., wenn die
//   Abmessungen nicht lesbar sind, höchstens EINGEBETTET_OHNE_MASSE_MAX_BYTES.
// - Größere Bilder mit Merkmal bleiben Anhänge: Ein in den Text eingefügtes Foto (Outlook „image002.jpg“) oder ein
//   Handyfoto aus Apple Mail (inline gesendet) ist Inhalt, kein Schmuck.
// Was übersprungen wird, steht mit Grund an der E-Mail (nichts verschwindet still).

import { bildMasse } from "@/server/texterkennung/bildmasse";

export const KLEINSTBILD_BYTES = 4 * 1024;
export const EINGEBETTET_MAX_KANTE = 400;
export const EINGEBETTET_OHNE_MASSE_MAX_BYTES = 50 * 1024;

export type EinbettungsMerkmal = "inline" | "cid-verweis" | "content-id" | "outlook-name";

export const MERKMAL_TEXT: Record<EinbettungsMerkmal, string> = {
  inline: "als „inline“ gesendet",
  "cid-verweis": "im Text der E-Mail angezeigt",
  "content-id": "mit Content-ID",
  "outlook-name": "Outlook-Name",
};

export interface Abmessungen {
  breite: number;
  hoehe: number;
}

/** Content-ID ohne spitze Klammern, klein geschrieben (für den Vergleich mit `cid:`-Verweisen). */
export function normiereCid(wert: string | null | undefined): string | null {
  const t = (wert ?? "").trim().replace(/^<|>$/g, "").trim().toLowerCase();
  return t || null;
}

/** Alle `cid:`-Verweise im HTML-Teil (src="cid:…", auch ohne Anführungszeichen, URL-kodiert). */
export function cidVerweise(html: string | null): Set<string> {
  const ergebnis = new Set<string>();
  if (!html) return ergebnis;
  for (const m of html.matchAll(/cid:([^"'\s>)]+)/gi)) {
    let wert = m[1];
    try {
      wert = decodeURIComponent(wert);
    } catch {
      // unverändert lassen
    }
    const n = normiereCid(wert);
    if (n) ergebnis.add(n);
  }
  return ergebnis;
}

const OUTLOOK_NAME = /^image\d{3}\.(png|jpe?g|gif|bmp)$/i;

/** Merkmal, dass ein Bild eingebettet ist (null: wie ein gewöhnlicher Anhang gesendet). */
export function einbettungsMerkmal(p: {
  mimeTyp: string;
  disposition: string | null;
  contentId: string | null;
  dateiname: string;
  verweise: Set<string>;
}): EinbettungsMerkmal | null {
  if (!p.mimeTyp.toLowerCase().startsWith("image/")) return null;
  const disp = (p.disposition ?? "").trim().toLowerCase();
  const cid = normiereCid(p.contentId);
  if (disp.startsWith("inline")) return "inline";
  if (cid && p.verweise.has(cid)) return "cid-verweis";
  if (cid && !disp.startsWith("attachment")) return "content-id";
  if (OUTLOOK_NAME.test(p.dateiname.trim())) return "outlook-name";
  return null;
}

function jpegAbmessungen(b: Uint8Array): Abmessungen | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = b[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const laenge = (b[i + 2] << 8) | b[i + 3];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const hoehe = (b[i + 5] << 8) | b[i + 6];
      const breite = (b[i + 7] << 8) | b[i + 8];
      return breite > 0 && hoehe > 0 ? { breite, hoehe } : null;
    }
    if (laenge < 2) return null;
    i += 2 + laenge;
  }
  return null;
}

function webpAbmessungen(b: Uint8Array): Abmessungen | null {
  const art = String.fromCharCode(b[12], b[13], b[14], b[15]);
  if (art === "VP8X" && b.length >= 30) {
    return { breite: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), hoehe: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
  }
  if (art === "VP8 " && b.length >= 30) {
    return { breite: (b[26] | (b[27] << 8)) & 0x3fff, hoehe: (b[28] | (b[29] << 8)) & 0x3fff };
  }
  if (art === "VP8L" && b.length >= 25) {
    const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
    return { breite: (bits & 0x3fff) + 1, hoehe: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;
}

/** Breite und Höhe aus dem Dateikopf; null, wenn das Format unbekannt oder der Kopf unvollständig ist. */
export function bildAbmessungen(b: Uint8Array): Abmessungen | null {
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const breite = dv.getUint32(16);
    const hoehe = dv.getUint32(20);
    return breite > 0 && hoehe > 0 ? { breite, hoehe } : null;
  }
  if (b.length >= 10 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {
    const breite = b[6] | (b[7] << 8);
    const hoehe = b[8] | (b[9] << 8);
    return breite > 0 && hoehe > 0 ? { breite, hoehe } : null;
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) return jpegAbmessungen(b);
  if (b.length >= 16 && String.fromCharCode(b[0], b[1], b[2], b[3]) === "RIFF" && String.fromCharCode(b[8], b[9], b[10], b[11]) === "WEBP") {
    return webpAbmessungen(b);
  }
  // TIFF (selten in Mails, z. B. Fax- oder Scanner-Anhänge): Maße der ersten Seite aus dem Dateikopf.
  if (b.length >= 8 && ((b[0] === 0x49 && b[1] === 0x49) || (b[0] === 0x4d && b[1] === 0x4d))) {
    return bildMasse(Buffer.from(b.buffer, b.byteOffset, b.byteLength), "image/tiff");
  }
  return null;
}

export type BildEntscheidung = { ueberspringen: false } | { ueberspringen: true; grund: string };

/** Entscheidung für einen geladenen Anhang nach der Regel oben. */
export function pruefeBild(p: { mimeTyp: string; inhalt: Uint8Array; merkmal: EinbettungsMerkmal | null }): BildEntscheidung {
  if (!p.mimeTyp.toLowerCase().startsWith("image/")) return { ueberspringen: false };
  // Nur echte Bilder (lesbarer Kopf): ein falsch benanntes PDF bleibt Sache der Dateiprüfung.
  const masse = bildAbmessungen(p.inhalt);
  if (masse && p.inhalt.length < KLEINSTBILD_BYTES) {
    return { ueberspringen: true, grund: "Kleinstbild unter 4 KB (Symbol, Zählpixel)" };
  }
  if (!p.merkmal) return { ueberspringen: false };
  if (masse) {
    if (Math.max(masse.breite, masse.hoehe) <= EINGEBETTET_MAX_KANTE) {
      return { ueberspringen: true, grund: `eingebettetes Bild ${masse.breite} × ${masse.hoehe} px (Signatur, Logo; ${MERKMAL_TEXT[p.merkmal]})` };
    }
    return { ueberspringen: false };
  }
  if (p.inhalt.length <= EINGEBETTET_OHNE_MASSE_MAX_BYTES) {
    return { ueberspringen: true, grund: `eingebettetes Bild unter 50 KB (Signatur, Logo; ${MERKMAL_TEXT[p.merkmal]})` };
  }
  return { ueberspringen: false };
}
