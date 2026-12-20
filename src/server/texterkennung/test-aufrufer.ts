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
    if (prog === "pdftoppm") {
      seite = Number(args[1]);
      await writeFile(`${args[args.length - 1]}.pgm`, "bild");
      return ok();
    }
    if (prog === "tesseract") {
      const nr = args[0].endsWith(".pgm") ? seite : 1;
      if (p.zeitlimitBeiSeite === nr) return { code: null, stdout: "", stderr: "", fehlt: false, zeitlimit: true };
      if (p.fehlerBeiSeite === nr) return { code: 1, stdout: "", stderr: "Error in pixReadStream", fehlt: false, zeitlimit: false };
      return ok(`${(p.text ?? ((n) => `Seite ${n}: Sehr geehrte Mieterin, die Nebenkostenabrechnung für 2025 liegt bei.`))(nr)}\f`);
    }
    return { code: 1, stdout: "", stderr: `unbekannt: ${prog}`, fehlt: false, zeitlimit: false };
  };
  return { aufrufer, aufrufe, ordner };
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
