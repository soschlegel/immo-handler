// Breite und Höhe eines Bildes aus dem Dateikopf (PNG, JPEG, WebP, TIFF), ohne es zu dekodieren. Schutz vor
// „Pixelbomben“ (kleine Datei, riesige Fläche) für Texterkennung, PDF-Bau und Foto-Uploads (gemeinsamer Ort seit
// Paket „sicher“; ohne sharp, damit auch der Worker es nutzen kann) und um Symbole und Logos auszusortieren.
// TIFF kann mehrere Seiten haben (Scanner): `tiffSeiten` liefert die Maße jeder Seite.

export interface Masse {
  breite: number;
  hoehe: number;
}

function png(b: Buffer): Masse | null {
  // Signatur (8), Länge (4), „IHDR“ (4), Breite (4), Höhe (4)
  if (b.length < 24 || b.toString("latin1", 12, 16) !== "IHDR") return null;
  return { breite: b.readUInt32BE(16), hoehe: b.readUInt32BE(20) };
}

/** SOF-Marker (Start of Frame) aller Kodierungen; C4 (DHT), C8 (JPG) und CC (DAC) sind keine. */
function istSof(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

function jpeg(b: Buffer): Masse | null {
  let i = 2; // nach FF D8
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) {
      i += 1; // Füllbyte
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2; // Marker ohne Länge
      continue;
    }
    const laenge = b.readUInt16BE(i + 2);
    if (laenge < 2) return null;
    if (istSof(marker)) return { hoehe: b.readUInt16BE(i + 5), breite: b.readUInt16BE(i + 7) };
    if (marker === 0xd9 || marker === 0xda) return null; // Ende bzw. Bilddaten ohne vorheriges SOF
    i += 2 + laenge;
  }
  return null;
}

function webp(b: Buffer): Masse | null {
  if (b.length < 30) return null;
  const art = b.toString("latin1", 12, 16);
  if (art === "VP8X") return { breite: 1 + b.readUIntLE(24, 3), hoehe: 1 + b.readUIntLE(27, 3) };
  if (art === "VP8L") {
    if (b[20] !== 0x2f) return null;
    const bits = b.readUInt32LE(21);
    return { breite: 1 + (bits & 0x3fff), hoehe: 1 + ((bits >>> 14) & 0x3fff) };
  }
  if (art === "VP8 ") {
    // Schlüsselbild: Startcode 9D 01 2A, danach 14 Bit Breite und Höhe
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return { breite: b.readUInt16LE(26) & 0x3fff, hoehe: b.readUInt16LE(28) & 0x3fff };
  }
  return null;
}

/** Höchstens so viele Seiten (Verzeichnisse) eines TIFF werden gelesen; mehr gilt als unlesbar. */
export const TIFF_SEITEN_HOECHSTENS = 2000;

/**
 * Maße aller Seiten eines TIFF (klassisches TIFF, „II*\0“ oder „MM\0*“; kein BigTIFF) aus den Verzeichnissen (IFD),
 * ohne die Bilddaten zu lesen. null, wenn der Kopf nicht lesbar ist, eine Seite keine Maße hat, die Kette der
 * Verzeichnisse in sich zurückläuft oder es mehr als TIFF_SEITEN_HOECHSTENS Seiten sind.
 */
export function tiffSeiten(b: Buffer): Masse[] | null {
  try {
    if (b.length < 8) return null;
    const kopf = b.toString("latin1", 0, 2);
    if (kopf !== "II" && kopf !== "MM") return null;
    const le = kopf === "II";
    const u16 = (o: number) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o));
    const u32 = (o: number) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
    if (u16(2) !== 42) return null;
    const seiten: Masse[] = [];
    const besucht = new Set<number>();
    let ifd = u32(4);
    while (ifd !== 0) {
      if (besucht.has(ifd) || seiten.length >= TIFF_SEITEN_HOECHSTENS || ifd + 2 > b.length) return null;
      besucht.add(ifd);
      const anzahl = u16(ifd);
      if (ifd + 2 + anzahl * 12 + 4 > b.length) return null;
      let breite = 0;
      let hoehe = 0;
      for (let i = 0; i < anzahl; i++) {
        const e = ifd + 2 + i * 12;
        const tag = u16(e);
        if (tag !== 256 && tag !== 257) continue;
        const typ = u16(e + 2);
        // SHORT (3) steht vorn im Wertfeld, LONG (4) füllt es.
        const wert = typ === 3 ? u16(e + 8) : typ === 4 ? u32(e + 8) : 0;
        if (tag === 256) breite = wert;
        else hoehe = wert;
      }
      if (breite <= 0 || hoehe <= 0) return null;
      seiten.push({ breite, hoehe });
      ifd = u32(ifd + 2 + anzahl * 12);
    }
    return seiten.length > 0 ? seiten : null;
  } catch {
    return null;
  }
}

/** Maße des Bildes (bei TIFF der ersten Seite) oder null, wenn der Kopf nicht lesbar ist. */
export function bildMasse(inhalt: Buffer, mimeTyp: string): Masse | null {
  try {
    const m =
      mimeTyp === "image/png"
        ? png(inhalt)
        : mimeTyp === "image/jpeg"
          ? jpeg(inhalt)
          : mimeTyp === "image/webp"
            ? webp(inhalt)
            : mimeTyp === "image/tiff"
              ? (tiffSeiten(inhalt)?.[0] ?? null)
              : null;
    return m && m.breite > 0 && m.hoehe > 0 ? m : null;
  } catch {
    return null;
  }
}

/** Bildformat am Inhalt (Signatur), für `bildMasse`; null bei anderen Formaten. */
export function bildTypAmInhalt(b: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | "image/tiff" | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 12 && String.fromCharCode(b[0], b[1], b[2], b[3]) === "RIFF" && String.fromCharCode(b[8], b[9], b[10], b[11]) === "WEBP") return "image/webp";
  if (b.length >= 4 && ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a) || (b[0] === 0x4d && b[1] === 0x4d && b[3] === 0x2a))) return "image/tiff";
  return null;
}

/** Maße aus dem Dateikopf, Format am Inhalt erkannt (nicht am angegebenen Typ). */
export function masseAmInhalt(b: Uint8Array): Masse | null {
  const typ = bildTypAmInhalt(b);
  return typ ? bildMasse(Buffer.from(b.buffer, b.byteOffset, b.byteLength), typ) : null;
}

/**
 * Höchstfläche eines Fotos (Upload, PDF-Bau mit sharp): 250 Megapixel. Übliche Handyfotos bis 200 MP
 * (16 320 × 12 240 ≈ 199,8 MP) passen; sharp verkleinert JPEG schon beim Lesen, sodass der Speicher bei dieser Größe
 * beherrschbar bleibt. Darüber liegt praktisch nur, was als „Pixelbombe“ gebaut ist.
 */
export const FOTO_MAX_PIXEL = 250_000_000;

/**
 * Höchstfläche, bis zu der ein Bild unbearbeitet (ohne sharp oder nach einem Fehler von sharp) ins PDF darf:
 * 50 Megapixel. pdfkit und pdf-lib dekodieren PNG vollständig (4 Byte je Pixel, hier höchstens 200 MB), und jeder
 * Leser des PDFs muss das Bild in voller Größe öffnen; 50 MP deckt Kamerafotos in voller Auflösung ab.
 */
export const ORIGINAL_MAX_PIXEL = 50_000_000;

/** Unterschrift aus dem Zeichenfeld: höchstens 4096 px Kante und 4 Megapixel (Feld bis rund 1000 × 300 px bei 2-facher Dichte). */
export const UNTERSCHRIFT_MAX_KANTE = 4096;
export const UNTERSCHRIFT_MAX_PIXEL = 4_000_000;

/** true, wenn die Maße lesbar sind und die Fläche höchstens `maxPixel` beträgt (optional auch je Kante). */
export function flaecheErlaubt(m: Masse | null, maxPixel: number, maxKante = Infinity): boolean {
  return m !== null && m.breite * m.hoehe <= maxPixel && Math.max(m.breite, m.hoehe) <= maxKante;
}
