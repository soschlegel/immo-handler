// Metadaten aus Bilddateien entfernen, ohne ein Pixel zu ändern (Paket „nacharbeit8“): Kameras schreiben Ort, Gerät und Zeit in
// die Datei. Reine Funktionen ohne sharp, damit auch der Worker (E-Mail-Anhänge) und der Eingang sie nutzen können.
//
// Behalten wird nur, was für die Darstellung nötig ist (Positivliste):
// - JPEG: Bilddaten und Tabellen, JFIF, ICC-Farbprofil, Adobe-Farbkennung. EXIF, XMP, IPTC, Kommentare, eingebettete Zweitbilder
//   (MPF) und alles hinter dem Bildende fallen weg.
// - PNG: Bild, Palette, Transparenz, Farbangaben, Auflösung, Animation. Texte, EXIF und Zeitstempel fallen weg.
// - WebP: Bild, Transparenz, Animation, ICC-Farbprofil. EXIF und XMP fallen weg.
// Steht im EXIF eine Drehung, bleibt genau diese eine Angabe als neuer, sonst leerer EXIF-Block – sonst läge das Bild verkehrt.
// Der gewöhnliche Weg für Fotos (`bild-neu.ts`) dreht die Pixel selbst und braucht das nicht.
//
// Ein bereits bereinigtes Bild kommt unverändert zurück (gleiche Bytes, gleicher Hash). TIFF bleibt, wie es ist: Es kommt von
// Scannern und kann mehrere Seiten haben.

import { crc32 } from "node:zlib";
import { EingabeFehler } from "@/server/access/fehler";

export const MELDUNG_BILD_UNLESBAR = "Das Bild ist beschädigt oder nicht lesbar. Bitte neu fotografieren oder in ein anderes Format umwandeln.";

/** Drehung (1–8) aus einem EXIF-Block („II“/„MM“ …); 1 = keine oder nicht lesbar. */
function drehungAus(b: Buffer): number {
  const klein = b.toString("latin1", 0, 2) === "II";
  if ((!klein && b.toString("latin1", 0, 2) !== "MM") || b.length < 8) return 1;
  const u16 = (p: number) => (p + 2 <= b.length ? (klein ? b.readUInt16LE(p) : b.readUInt16BE(p)) : 0);
  const ab = klein ? b.readUInt32LE(4) : b.readUInt32BE(4);
  for (let i = 0, n = u16(ab); i < n; i++) {
    const p = ab + 2 + i * 12;
    if (u16(p) === 0x0112) {
      const wert = u16(p + 8);
      return wert >= 1 && wert <= 8 ? wert : 1;
    }
  }
  return 1;
}

/** EXIF-Block, der nur die Drehung nennt (big-endian, ein Eintrag). */
function nurDrehung(drehung: number): Buffer {
  const b = Buffer.alloc(26);
  b.write("MM", 0, "latin1");
  b.writeUInt16BE(42, 2);
  b.writeUInt32BE(8, 4);
  b.writeUInt16BE(1, 8);
  b.writeUInt16BE(0x0112, 10);
  b.writeUInt16BE(3, 12);
  b.writeUInt32BE(1, 14);
  b.writeUInt16BE(drehung, 18);
  return b;
}

const EXIF = Buffer.from("Exif\0\0", "latin1");

function jpeg(b: Buffer): Buffer | null {
  const kopf: Buffer[] = [b.subarray(0, 2)];
  const rest: Buffer[] = [];
  let drehung = 1;
  let i = 2;
  let bild = false;
  while (i + 1 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (marker === 0xd9) {
      rest.push(b.subarray(i, i + 2));
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      rest.push(b.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (i + 4 > b.length) return null;
    const ende = i + 2 + b.readUInt16BE(i + 2);
    if (ende < i + 4 || ende > b.length) return null;
    const teil = b.subarray(i, ende);
    const kennung = (text: string) => teil.toString("latin1", 4, 4 + text.length) === text;
    i = ende;
    if (marker === 0xda) {
      bild = true;
      // Bilddaten: bis zum nächsten Marker, der kein Füllbyte und kein Neustart ist
      let j = ende;
      while (j + 1 < b.length && !(b[j] === 0xff && b[j + 1] !== 0 && b[j + 1] !== 0xff && !(b[j + 1] >= 0xd0 && b[j + 1] <= 0xd7))) j++;
      if (j + 1 >= b.length) j = b.length;
      rest.push(teil, b.subarray(ende, j));
      i = j;
    } else if (marker === 0xe0 && kennung("JFIF\0")) {
      // vor allem anderen; ein zweites JFIF bleibt an seiner Stelle
      (rest.length === 0 ? kopf : rest).push(teil);
    } else if (marker === 0xe1) {
      if (kennung("Exif\0")) drehung = drehungAus(teil.subarray(10));
    } else if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) {
      if ((marker === 0xe2 && kennung("ICC_PROFILE\0")) || (marker === 0xee && kennung("Adobe"))) rest.push(teil);
    } else {
      rest.push(teil);
    }
  }
  if (!bild) return null;
  if (drehung !== 1) {
    const exif = Buffer.concat([EXIF, nurDrehung(drehung)]);
    const laenge = Buffer.from([0xff, 0xe1, 0, 0]);
    laenge.writeUInt16BE(exif.length + 2, 2);
    kopf.push(laenge, exif);
  }
  return Buffer.concat([...kopf, ...rest]);
}

const PNG_BLEIBT = new Set(["tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "cICP", "mDCV", "cLLI", "sBIT", "bKGD", "hIST", "sPLT", "pHYs", "acTL", "fcTL", "fdAT"]);

function png(b: Buffer): Buffer | null {
  const teile: Buffer[] = [b.subarray(0, 8)];
  let drehung = 1;
  for (let i = 8; i + 12 <= b.length; ) {
    const ende = i + 12 + b.readUInt32BE(i);
    if (ende > b.length) return null;
    const art = b.toString("latin1", i + 4, i + 8);
    if (art === "eXIf") drehung = drehungAus(b.subarray(i + 8, ende - 4));
    if (art === "IEND") {
      if (drehung !== 1) {
        const inhalt = Buffer.concat([Buffer.from("eXIf", "latin1"), nurDrehung(drehung)]);
        const zahl = (n: number) => {
          const z = Buffer.alloc(4);
          z.writeUInt32BE(n >>> 0);
          return z;
        };
        // gleich hinter IHDR: Nach den Bilddaten lesen es nicht alle Programme.
        teile.splice(2, 0, zahl(inhalt.length - 4), inhalt, zahl(crc32(inhalt)));
      }
      teile.push(b.subarray(i, ende));
      return Buffer.concat(teile);
    }
    // Großer Anfangsbuchstabe: zum Dekodieren nötig (IHDR, PLTE, IDAT)
    if (/^[A-Z]/.test(art) || PNG_BLEIBT.has(art)) teile.push(b.subarray(i, ende));
    i = ende;
  }
  return null;
}

const WEBP_BLEIBT = new Set(["VP8 ", "VP8L", "VP8X", "ALPH", "ANIM", "ANMF", "ICCP"]);

function webp(b: Buffer): Buffer | null {
  const bis = Math.min(b.length, 8 + b.readUInt32LE(4));
  const teile: Buffer[] = [];
  let drehung = 1;
  let kopf: Buffer | null = null;
  let bild = false;
  for (let i = 12; i + 8 <= bis; ) {
    const laenge = b.readUInt32LE(i + 4);
    const ende = i + 8 + laenge + (laenge % 2);
    // Das Füllbyte am Dateiende lassen manche Programme weg.
    if (i + 8 + laenge > bis) return null;
    const art = b.toString("latin1", i, i + 4);
    if (art === "EXIF") {
      const daten = b.subarray(i + 8, i + 8 + laenge);
      drehung = drehungAus(daten.subarray(0, 6).equals(EXIF) ? daten.subarray(6) : daten);
    } else if (WEBP_BLEIBT.has(art)) {
      const teil = Buffer.from(b.subarray(i, Math.min(ende, bis)));
      if (art === "VP8X") kopf = teil;
      else if (art !== "ICCP" && art !== "ANIM") bild = true;
      teile.push(teil);
    }
    i = ende;
  }
  if (!bild) return null;
  if (kopf && kopf.length > 8) {
    kopf[8] &= ~0x0c; // EXIF (0x08) und XMP (0x04)
    if (drehung !== 1) {
      kopf[8] |= 0x08;
      const exif = nurDrehung(drehung);
      const k = Buffer.from("EXIF\0\0\0\0", "latin1");
      k.writeUInt32LE(exif.length, 4);
      teile.push(k, exif);
    }
  }
  const inhalt = Buffer.concat(teile);
  const riff = Buffer.from("RIFF\0\0\0\0WEBP", "latin1");
  riff.writeUInt32LE(inhalt.length + 4, 4);
  return Buffer.concat([riff, inhalt]);
}

const SPUREN = ["Exif\0", "http://ns.adobe.com/xap/", "eXIf", "EXIF", "<x:xmpmeta"].map((s) => Buffer.from(s, "latin1"));

/**
 * Das Bild ohne Metadaten; andere Dateitypen und schon bereinigte Bilder kommen unverändert zurück. null: Der Aufbau der Datei ist
 * nicht lesbar und sie enthält Metadaten – dann nie das Original speichern.
 */
export function ohneMetadaten(inhalt: Uint8Array, mimeTyp: string): Uint8Array | null {
  const lesen = { "image/jpeg": jpeg, "image/png": png, "image/webp": webp }[mimeTyp];
  if (!lesen) return inhalt;
  const b = Buffer.from(inhalt.buffer, inhalt.byteOffset, inhalt.byteLength);
  const neu = b.length > 12 ? lesen(b) : null;
  if (neu) return neu.equals(b) ? inhalt : new Uint8Array(neu);
  return SPUREN.some((s) => b.includes(s)) ? null : inhalt;
}

/** Wie `ohneMetadaten`, mit Meldung am Feld statt null. */
export function verlangeOhneMetadaten(inhalt: Uint8Array, mimeTyp: string, feld = "datei"): Uint8Array {
  const neu = ohneMetadaten(inhalt, mimeTyp);
  if (!neu) throw new EingabeFehler({ [feld]: MELDUNG_BILD_UNLESBAR });
  return neu;
}
