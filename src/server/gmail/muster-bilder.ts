// Gültige PNG-Dateien mit wählbaren Abmessungen und Mindestgröße für Tests, den Schein-Dienst und die
// Beispieldaten (Signaturbild, eingefügtes Foto). Ohne Abhängigkeit; der Füllinhalt steht in einem tEXt-Abschnitt.

import { crc32, deflateSync } from "node:zlib";

function abschnitt(typ: string, daten: Buffer): Buffer {
  const laenge = Buffer.alloc(4);
  laenge.writeUInt32BE(daten.length);
  const typUndDaten = Buffer.concat([Buffer.from(typ, "ascii"), daten]);
  const pruef = Buffer.alloc(4);
  pruef.writeUInt32BE(crc32(typUndDaten) >>> 0);
  return Buffer.concat([laenge, typUndDaten, pruef]);
}

/** PNG `breite` × `hoehe` (einfarbig), mindestens `mindestBytes` groß; `saat` macht den Inhalt (und Hash) eindeutig. */
export function musterPng(breite: number, hoehe: number, mindestBytes = 0, saat = 1): Buffer {
  const kopf = Buffer.alloc(13);
  kopf.writeUInt32BE(breite, 0);
  kopf.writeUInt32BE(hoehe, 4);
  kopf[8] = 8;
  kopf[9] = 2;
  const zeile = Buffer.alloc(1 + breite * 3, (saat * 37) % 256);
  zeile[0] = 0;
  const roh = Buffer.concat(Array.from({ length: hoehe }, () => zeile));
  const teile = [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), abschnitt("IHDR", kopf)];
  const basis = 8 + 25 + 12 + deflateSync(roh).length + 12;
  const fuell = Math.max(0, mindestBytes - basis - 12 - 8) + 8;
  // Pseudozufällige druckbare Zeichen (lineare Kongruenz), damit sich der Abschnitt nicht wegkomprimieren lässt.
  let x = saat >>> 0 || 1;
  const text = Buffer.alloc(fuell);
  for (let i = 0; i < fuell; i++) {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    text[i] = 33 + ((x >>> 16) % 90);
  }
  teile.push(abschnitt("tEXt", Buffer.concat([Buffer.from("Comment\0", "latin1"), text])));
  teile.push(abschnitt("IDAT", deflateSync(roh)), abschnitt("IEND", Buffer.alloc(0)));
  return Buffer.concat(teile);
}
