// ZIP-Archiv als Datenstrom (Verfahren „store“, ohne Kompression – Belege sind meist schon komprimierte PDFs und
// Bilder). Ohne Abhängigkeit: Prüfsumme über `zlib.crc32` (Node ≥ 22.2). Jede Datei wird erst beim Schreiben
// geladen und danach freigegeben; im Speicher bleibt nur das Inhaltsverzeichnis.
//
// Grenzen: kein ZIP64 – höchstens 65 535 Einträge und unter 4 GiB insgesamt (`ZIP_GRENZE_BYTES`); der Aufrufer
// prüft das vorher und meldet es (nie still gekürzt). Dateinamen in UTF-8 (Bit 11), Zeitstempel im DOS-Format.

import { crc32 } from "node:zlib";

export interface ZipEintrag {
  /** Pfad im Archiv mit „/“ als Trenner, ohne führendes „/“ und ohne „..“ */
  name: string;
  /** lädt den Inhalt erst, wenn der Eintrag geschrieben wird */
  inhalt: () => Promise<Uint8Array>;
  geaendert?: Date;
}

export const ZIP_MAX_EINTRAEGE = 65_535;
/** etwas unter 4 GiB, damit Kopf und Inhaltsverzeichnis Platz haben */
export const ZIP_GRENZE_BYTES = 4_000_000_000;

const encoder = new TextEncoder();

export function pruefeZipName(name: string): void {
  if (!name || name.startsWith("/") || name.includes("\\") || name.split("/").some((t) => t === "" || t === "." || t === "..")) {
    throw new Error(`Ungültiger Name im ZIP: ${name}`);
  }
}

/** DOS-Zeit und -Datum (lokale Zeit ist im ZIP üblich; hier Berlin-unabhängig als UTC). */
function dosZeit(d: Date): { zeit: number; datum: number } {
  const jahr = Math.min(Math.max(d.getUTCFullYear(), 1980), 2107);
  return {
    zeit: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2),
    datum: ((jahr - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate(),
  };
}

interface Verzeichnis {
  name: Uint8Array;
  crc: number;
  groesse: number;
  offset: number;
  zeit: number;
  datum: number;
}

function lokalerKopf(v: Verzeichnis): Uint8Array {
  const b = Buffer.alloc(30 + v.name.length);
  b.writeUInt32LE(0x04034b50, 0);
  b.writeUInt16LE(20, 4); // benötigte Version 2.0
  b.writeUInt16LE(0x0800, 6); // UTF-8-Namen
  b.writeUInt16LE(0, 8); // store
  b.writeUInt16LE(v.zeit, 10);
  b.writeUInt16LE(v.datum, 12);
  b.writeUInt32LE(v.crc, 14);
  b.writeUInt32LE(v.groesse, 18);
  b.writeUInt32LE(v.groesse, 22);
  b.writeUInt16LE(v.name.length, 26);
  b.writeUInt16LE(0, 28);
  b.set(v.name, 30);
  return b;
}

function zentralEintrag(v: Verzeichnis): Uint8Array {
  const b = Buffer.alloc(46 + v.name.length);
  b.writeUInt32LE(0x02014b50, 0);
  b.writeUInt16LE(20, 4); // erstellt mit 2.0
  b.writeUInt16LE(20, 6);
  b.writeUInt16LE(0x0800, 8);
  b.writeUInt16LE(0, 10);
  b.writeUInt16LE(v.zeit, 12);
  b.writeUInt16LE(v.datum, 14);
  b.writeUInt32LE(v.crc, 16);
  b.writeUInt32LE(v.groesse, 20);
  b.writeUInt32LE(v.groesse, 24);
  b.writeUInt16LE(v.name.length, 28);
  // Extra, Kommentar, Datenträger, interne und externe Attribute: 0
  b.writeUInt32LE(v.offset, 42);
  b.set(v.name, 46);
  return b;
}

function ende(anzahl: number, groesse: number, offset: number): Uint8Array {
  const b = Buffer.alloc(22);
  b.writeUInt32LE(0x06054b50, 0);
  b.writeUInt16LE(anzahl, 8);
  b.writeUInt16LE(anzahl, 10);
  b.writeUInt32LE(groesse, 12);
  b.writeUInt32LE(offset, 16);
  return b;
}

/** Erzeugt die Teile des Archivs nacheinander. */
export async function* zipTeile(eintraege: Iterable<ZipEintrag> | AsyncIterable<ZipEintrag>): AsyncGenerator<Uint8Array> {
  const verzeichnis: Verzeichnis[] = [];
  const namen = new Set<string>();
  let offset = 0;
  for await (const e of eintraege) {
    pruefeZipName(e.name);
    if (namen.has(e.name)) throw new Error(`Doppelter Name im ZIP: ${e.name}`);
    namen.add(e.name);
    if (verzeichnis.length >= ZIP_MAX_EINTRAEGE) throw new Error("Zu viele Einträge für ein ZIP.");
    const daten = await e.inhalt();
    if (offset + daten.length + 30 + e.name.length > ZIP_GRENZE_BYTES) throw new Error("Das ZIP würde zu groß.");
    const v: Verzeichnis = { name: encoder.encode(e.name), crc: crc32(daten) >>> 0, groesse: daten.length, offset, ...dosZeit(e.geaendert ?? new Date()) };
    const kopf = lokalerKopf(v);
    yield kopf;
    yield daten;
    offset += kopf.length + daten.length;
    verzeichnis.push(v);
  }
  let groesse = 0;
  for (const v of verzeichnis) {
    const z = zentralEintrag(v);
    groesse += z.length;
    yield z;
  }
  yield ende(verzeichnis.length, groesse, offset);
}

/** ZIP als ReadableStream (für eine Response); lädt erst, wenn der Empfänger liest. */
export function zipStrom(eintraege: Iterable<ZipEintrag> | AsyncIterable<ZipEintrag>): ReadableStream<Uint8Array> {
  const teile = zipTeile(eintraege);
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await teile.next();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (fehler) {
        controller.error(fehler);
      }
    },
    async cancel() {
      await teile.return(undefined);
    },
  });
}
