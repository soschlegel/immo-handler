// Datenordner des Mieter-Images aus Sicht der Verwaltung (Paket „ablage“). Ihn kennt nur der Dienst „mieter-dateien“
// (src/worker/mieter-dateien.ts), der als einziger beide Seiten eingebunden hat. App und Worker haben ihn nicht.

import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";

/** MIETER_DATA_DIR: Ordner mit `freigabe/` und `eingang/`. Null = nicht eingerichtet. */
export function mieterDatenOrdner(): string | null {
  const roh = process.env.MIETER_DATA_DIR?.trim();
  return roh ? resolve(roh) : null;
}

/** Legt fehlende Unterordner an (im Stack bindet Compose sie einzeln ein). */
export async function legeMieterOrdnerAn(wurzel: string): Promise<void> {
  for (const name of ["freigabe", "eingang"]) await mkdir(join(wurzel, name), { recursive: true });
}
