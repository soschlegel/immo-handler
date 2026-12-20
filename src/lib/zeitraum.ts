// Zeiträume von Mietverhältnissen (Entwurf Abschnitt 5). Beginn und Ende zählen jeweils mit;
// ein leeres Ende heißt „unbefristet“. Reine Funktionen.

import { plusTage } from "./datum";

export interface Zeitraum {
  beginn: Date;
  ende: Date | null;
}

const zeit = (d: Date | null) => (d === null ? Number.POSITIVE_INFINITY : d.getTime());

/** true, wenn sich zwei Zeiträume an mindestens einem Tag überschneiden. */
export function ueberschneiden(a: Zeitraum, b: Zeitraum): boolean {
  return a.beginn.getTime() <= zeit(b.ende) && b.beginn.getTime() <= zeit(a.ende);
}

/** true, wenn das Ende vor dem Beginn liegt (ungültig). */
export function endeVorBeginn(z: Zeitraum): boolean {
  return z.ende !== null && z.ende.getTime() < z.beginn.getTime();
}

/** „Aktuell“ = Beginn ≤ heute und Ende leer oder ≥ heute. */
export function istAktuell(z: Zeitraum, heute: Date): boolean {
  return z.beginn.getTime() <= heute.getTime() && zeit(z.ende) >= heute.getTime();
}

export type MietStatus = "aktuell" | "frueher" | "kuenftig";

/** Stand eines Zeitraums zum Stichtag: aktuell (siehe `istAktuell`), künftig (Beginn nach heute) oder früher. */
export function mietStatus(z: Zeitraum, heute: Date): MietStatus {
  if (istAktuell(z, heute)) return "aktuell";
  return z.beginn.getTime() > heute.getTime() ? "kuenftig" : "frueher";
}

/** Das aktuelle Element einer Liste oder null. */
export function aktuelles<T extends Zeitraum>(liste: T[], heute: Date): T | null {
  return liste.find((z) => istAktuell(z, heute)) ?? null;
}

/** Erstes Element der Liste, das sich mit `neu` überschneidet (ohne das mit `ohneId`). */
export function findeUeberschneidung<T extends Zeitraum & { id: string }>(
  liste: T[],
  neu: Zeitraum,
  ohneId?: string,
): T | null {
  return liste.find((z) => z.id !== ohneId && ueberschneiden(z, neu)) ?? null;
}

export type Zeitstrahl<T> =
  | { art: "miete"; eintrag: T }
  | { art: "leerstand"; von: Date; bis: Date | null };

/**
 * Zeitstrahl, neuestes oben: Mietverhältnisse und dazwischen Leerstände (mindestens ein Tag Lücke).
 * Ist das neueste Mietverhältnis vor heute beendet, steht oben ein offener Leerstand „seit …“.
 */
export function zeitstrahl<T extends Zeitraum>(liste: T[], heute: Date): Zeitstrahl<T>[] {
  const sortiert = [...liste].sort((a, b) => a.beginn.getTime() - b.beginn.getTime());
  const aufsteigend: Zeitstrahl<T>[] = [];
  sortiert.forEach((z, i) => {
    const vorher = sortiert[i - 1];
    if (vorher?.ende) {
      const tagDanach = plusTage(vorher.ende, 1);
      if (tagDanach.getTime() < z.beginn.getTime()) {
        aufsteigend.push({ art: "leerstand", von: tagDanach, bis: plusTage(z.beginn, -1) });
      }
    }
    aufsteigend.push({ art: "miete", eintrag: z });
  });
  const letztes = sortiert.at(-1);
  if (letztes?.ende && letztes.ende.getTime() < heute.getTime()) {
    aufsteigend.push({ art: "leerstand", von: plusTage(letztes.ende, 1), bis: null });
  }
  return aufsteigend.reverse();
}
