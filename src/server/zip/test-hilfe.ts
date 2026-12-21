// Liest ein ZIP („store“) für Tests: über das zentrale Verzeichnis, mit Prüfung von Kopf, Größe und Prüfsumme.

import { crc32 } from "node:zlib";

export async function stromZuBytes(strom: ReadableStream<Uint8Array>): Promise<Buffer> {
  const teile: Uint8Array[] = [];
  const leser = strom.getReader();
  for (;;) {
    const { value, done } = await leser.read();
    if (done) break;
    teile.push(value);
  }
  return Buffer.concat(teile);
}

export function leseZip(zip: Buffer): Map<string, Buffer> {
  const endeAb = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (endeAb < 0) throw new Error("kein Ende des zentralen Verzeichnisses");
  const anzahl = zip.readUInt16LE(endeAb + 10);
  let pos = zip.readUInt32LE(endeAb + 16);
  const dateien = new Map<string, Buffer>();
  for (let i = 0; i < anzahl; i++) {
    if (zip.readUInt32LE(pos) !== 0x02014b50) throw new Error("Eintrag des Verzeichnisses kaputt");
    const crc = zip.readUInt32LE(pos + 16);
    const groesse = zip.readUInt32LE(pos + 20);
    const nameLaenge = zip.readUInt16LE(pos + 28);
    const extra = zip.readUInt16LE(pos + 30);
    const kommentar = zip.readUInt16LE(pos + 32);
    const offset = zip.readUInt32LE(pos + 42);
    const name = zip.subarray(pos + 46, pos + 46 + nameLaenge).toString("utf8");
    if (zip.readUInt32LE(offset) !== 0x04034b50) throw new Error(`lokaler Kopf von ${name} kaputt`);
    const start = offset + 30 + zip.readUInt16LE(offset + 26) + zip.readUInt16LE(offset + 28);
    const daten = zip.subarray(start, start + groesse);
    if ((crc32(daten) >>> 0) !== crc) throw new Error(`Prüfsumme von ${name} falsch`);
    dateien.set(name, daten);
    pos += 46 + nameLaenge + extra + kommentar;
  }
  return dateien;
}
