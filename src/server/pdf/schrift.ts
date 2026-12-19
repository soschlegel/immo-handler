// Schrift für PDFs: Inter (SIL Open Font License, siehe schriften/LICENSE-Inter.txt), als statische Schnitte
// Regular (400) und SemiBold (600) aus der variablen Schrift unter src/app/schriften/ abgeleitet (fontTools-Instancer,
// Zeichenvorrat „latin“: Umlaute, ß, €, §, typografische Anführungszeichen, Gedankenstrich).
//
// Die Dateien liegen im Repository und werden zur Laufzeit gelesen. Für das Docker-Image (Next standalone) nimmt
// `outputFileTracingIncludes` in next.config.ts sie mit; der Server startet dort im Ordner der App (process.cwd()).

import { readFileSync } from "node:fs";
import { join } from "node:path";

export const SCHRIFT_NORMAL = "Inter";
export const SCHRIFT_FETT = "Inter-SemiBold";

const DATEIEN = {
  [SCHRIFT_NORMAL]: "inter-latin-regular.ttf",
  [SCHRIFT_FETT]: "inter-latin-semibold.ttf",
} as const;

/** Ordner der Schriftdateien (relativ zum Arbeitsverzeichnis der App). */
export const SCHRIFT_ORDNER = join("src", "server", "pdf", "schriften");

const zwischenspeicher = new Map<string, Buffer>();

/** Bytes eines Schriftschnitts (einmal gelesen, dann im Speicher). */
export function schriftDaten(name: keyof typeof DATEIEN): Buffer {
  let daten = zwischenspeicher.get(name);
  if (!daten) {
    daten = readFileSync(join(process.cwd(), SCHRIFT_ORDNER, DATEIEN[name]));
    zwischenspeicher.set(name, daten);
  }
  return daten;
}
