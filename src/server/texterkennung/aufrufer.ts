// Aufruf der Programme der Texterkennung (tesseract, pdftoppm, pdfinfo): immer ohne Shell mit Argumentliste,
// mit Zeitlimit (danach SIGKILL), begrenzter Ausgabe und schmaler Umgebung (keine Geheimnisse aus der Umgebung des
// Workers an fremde Programme). Tests ersetzen den Aufrufer (`setzeAufrufer`), damit sie ohne die Programme laufen.

import { execFile } from "node:child_process";

export interface AufrufErgebnis {
  /** Exit-Code; null, wenn das Programm nicht startete oder abgebrochen wurde. */
  code: number | null;
  stdout: string;
  stderr: string;
  /** true, wenn das Programm nicht gefunden wurde (ENOENT). */
  fehlt: boolean;
  /** true, wenn das Zeitlimit abgelaufen ist (Programm beendet). */
  zeitlimit: boolean;
}

export interface AufrufOptionen {
  zeitlimitMs: number;
  /** Arbeitsordner (Standard: der des Workers). */
  cwd?: string;
}

export type Aufrufer = (programm: string, argumente: string[], o: AufrufOptionen) => Promise<AufrufErgebnis>;

/** Höchstens so viel Ausgabe je Aufruf (Text einer Seite liegt weit darunter). */
const MAX_AUSGABE = 16 * 1024 * 1024;

/** Umgebung der Programme: nur der Suchpfad, ein Thread für Tesseract (schont kleine Server), feste Sprache. */
function umgebung(): Record<string, string> {
  return {
    PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
    OMP_THREAD_LIMIT: "1",
    LC_ALL: "C.UTF-8",
  };
}

export const echterAufrufer: Aufrufer = (programm, argumente, o) =>
  new Promise((fertig) => {
    execFile(
      programm,
      argumente,
      {
        cwd: o.cwd,
        env: umgebung() as NodeJS.ProcessEnv,
        timeout: o.zeitlimitMs,
        killSignal: "SIGKILL",
        maxBuffer: MAX_AUSGABE,
        encoding: "utf8",
        windowsHide: true,
        shell: false,
      },
      (fehler, stdout, stderr) => {
        const f = fehler as (NodeJS.ErrnoException & { killed?: boolean; signal?: string | null; code?: unknown }) | null;
        const fehlt = f?.code === "ENOENT";
        const zeitlimit = !!f && !fehlt && f.killed === true && f.signal === "SIGKILL";
        const code = !f ? 0 : typeof f.code === "number" ? f.code : null;
        fertig({ code, stdout: String(stdout ?? ""), stderr: String(stderr ?? (f && !fehlt ? f.message : "")), fehlt, zeitlimit });
      },
    );
  });

let aktuell: Aufrufer = echterAufrufer;

/** Der wirksame Aufrufer (in Tests ersetzt). */
export function aufrufer(): Aufrufer {
  return aktuell;
}

/** Nur für Tests: Aufrufer ersetzen; ohne Argument wieder der echte. */
export function setzeAufrufer(neu?: Aufrufer): void {
  aktuell = neu ?? echterAufrufer;
}
