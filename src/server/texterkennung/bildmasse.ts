// Breite und Höhe eines Bildes aus dem Dateikopf (PNG, JPEG, WebP), ohne es zu dekodieren. Dient der
// Texterkennung als Schutz vor „Pixelbomben“ (kleine Datei, riesige Fläche) und um Symbole und Logos auszusortieren.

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

/** Maße des Bildes oder null, wenn der Kopf nicht lesbar ist. */
export function bildMasse(inhalt: Buffer, mimeTyp: string): Masse | null {
  try {
    const m = mimeTyp === "image/png" ? png(inhalt) : mimeTyp === "image/jpeg" ? jpeg(inhalt) : mimeTyp === "image/webp" ? webp(inhalt) : null;
    return m && m.breite > 0 && m.hoehe > 0 ? m : null;
  } catch {
    return null;
  }
}
