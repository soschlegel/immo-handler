// Nachgestellte Programme der Texterkennung für Tests (ohne tesseract und poppler-utils).

import { writeFile } from "node:fs/promises";
import type { AufrufErgebnis, Aufrufer } from "./aufrufer";

export interface TestProgramme {
  /** false: alle Programme fehlen (ENOENT). */
  vorhanden?: boolean;
  /** Sprachen in `tesseract --list-langs`. */
  sprachen?: string[];
  /** Seiten in `pdfinfo`. */
  seiten?: number;
  /** Text je Seite bzw. Bild (Seite ab 1). */
  text?: (seite: number) => string;
  /** tesseract für diese Seite: Zeitlimit oder Exit-Code 1. */
  zeitlimitBeiSeite?: number;
  fehlerBeiSeite?: number;
  /** nice vorhanden (Standard true). */
  nice?: boolean;
  /** tiffcp (tiff-tools) vorhanden (Standard true). */
  tiffcp?: boolean;
}

export interface TestAufrufer {
  aufrufer: Aufrufer;
  /** Alle Aufrufe als „programm arg1 arg2 …“. */
  aufrufe: string[];
  /** Arbeitsordner (cwd) der Aufrufe. */
  ordner: Set<string>;
}

const ok = (stdout = "", stderr = ""): AufrufErgebnis => ({ code: 0, stdout, stderr, fehlt: false, zeitlimit: false });

export function testAufrufer(p: TestProgramme = {}): TestAufrufer {
  const aufrufe: string[] = [];
  const ordner = new Set<string>();
  let seite = 0;
  const aufrufer: Aufrufer = async (programm, argumente, o) => {
    aufrufe.push([programm, ...argumente].join(" "));
    if (o.cwd) ordner.add(o.cwd);
    if (p.vorhanden === false) return { code: null, stdout: "", stderr: "", fehlt: true, zeitlimit: false };
    let [prog, args] = [programm, argumente];
    if (prog === "nice") {
      if (p.nice === false) return { code: null, stdout: "", stderr: "", fehlt: true, zeitlimit: false };
      [prog, args] = [args[2], args.slice(3)];
    }
    if (args[0] === "--version" || args[0] === "-v") return ok(`${prog} 5.5.5\n`);
    if (prog === "tesseract" && args[0] === "--list-langs") return ok(`List of available languages (2):\n${(p.sprachen ?? ["deu", "osd"]).join("\n")}\n`);
    if (prog === "pdfinfo") return ok(`Title: Test\nPages:          ${p.seiten ?? 1}\n`);
    if (prog === "tiffcp") {
      if (p.tiffcp === false) return { code: null, stdout: "", stderr: "", fehlt: true, zeitlimit: false };
      if (args.length < 2) return { code: 1, stdout: "", stderr: "usage: tiffcp …", fehlt: false, zeitlimit: false };
      seite = Number(args[0].split(",").at(-1)) + 1;
      await writeFile(args[1], "seite");
      return ok();
    }
    if (prog === "pdftoppm") {
      seite = Number(args[1]);
      await writeFile(`${args[args.length - 1]}.pgm`, "bild");
      return ok();
    }
    if (prog === "tesseract") {
      const nr = args[0].endsWith(".pgm") || args[0].endsWith("seite.tif") ? seite : 1;
      if (p.zeitlimitBeiSeite === nr) return { code: null, stdout: "", stderr: "", fehlt: false, zeitlimit: true };
      if (p.fehlerBeiSeite === nr) return { code: 1, stdout: "", stderr: "Error in pixReadStream", fehlt: false, zeitlimit: false };
      return ok(`${(p.text ?? ((n) => `Seite ${n}: Sehr geehrte Mieterin, die Nebenkostenabrechnung für 2025 liegt bei.`))(nr)}\f`);
    }
    return { code: 1, stdout: "", stderr: `unbekannt: ${prog}`, fehlt: false, zeitlimit: false };
  };
  return { aufrufer, aufrufe, ordner };
}

/**
 * TIFF-Kopf (ohne Bilddaten) mit diesen Seitenmaßen, little- oder big-endian; Breite als SHORT, Höhe als LONG.
 */
export function tiffKopf(seiten: { breite: number; hoehe: number }[], le = true): Buffer {
  const b = Buffer.alloc(8 + seiten.length * (2 + 2 * 12 + 4));
  const u16 = (o: number, v: number) => (le ? b.writeUInt16LE(v, o) : b.writeUInt16BE(v, o));
  const u32 = (o: number, v: number) => (le ? b.writeUInt32LE(v, o) : b.writeUInt32BE(v, o));
  b.write(le ? "II" : "MM", 0, "latin1");
  u16(2, 42);
  u32(4, 8);
  let o = 8;
  seiten.forEach((s, i) => {
    u16(o, 2);
    u16(o + 2, 256);
    u16(o + 4, 3);
    u32(o + 6, 1);
    u16(o + 10, s.breite);
    u16(o + 14, 257);
    u16(o + 16, 4);
    u32(o + 18, 1);
    u32(o + 22, s.hoehe);
    const naechste = i < seiten.length - 1 ? o + 30 : 0;
    u32(o + 26, naechste);
    o += 30;
  });
  return b;
}

/** Kopf eines PNG mit diesen Maßen (für die Maßprüfung; der Inhalt wird nicht dekodiert). */
export function pngKopf(breite: number, hoehe: number): Buffer {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "latin1");
  b.writeUInt32BE(breite, 16);
  b.writeUInt32BE(hoehe, 20);
  b[24] = 8;
  return b;
}
