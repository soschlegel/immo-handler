// Abgleich Ablage ↔ Datenbank (Paket „pflege3“, täglich im Worker): Reste abgebrochener Schreibvorgänge (`.tmp`,
// älter als eine Stunde) werden gelöscht. Dateien ohne Verweis in der Datenbank und Verweise ohne Datei werden nur
// GEZÄHLT, nie gelöscht – das Ergebnis steht im Systemzustand und unter Einstellungen › Automatik (nur ADMIN).
// Betrachtet werden nur Dateien, die älter als ein Tag sind (laufende Uploads und Aufräumvorgänge stören nicht).
//
// Spalten mit Datei-Hash: Ein Wächter-Test (ablage.test.ts) vergleicht DATEI_SPALTEN mit dem Prisma-Schema.

import type { Dirent } from "node:fs";
import { readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ablageWurzel, dateiVorhanden, istSha256 } from "@/server/speicher";

export const SCHLUESSEL_ABLAGE = "ablage-pruefung";
const STUNDE_MS = 60 * 60 * 1000;
const TAG_MS = 24 * STUNDE_MS;
/** Höchstens so viele Beispiele fehlender Dateien (Art und Id der Zeile) im Ergebnis. */
const MAX_BEISPIELE = 10;

/** Alle Spalten mit dem SHA-256 einer Datei in der Ablage: Modell.Feld (Wächter-Test gegen das Schema). */
export const DATEI_SPALTEN = [
  "Dokument.sha256",
  "EingangsDatei.sha256",
  "ProtokollFoto.sha256",
  "SchadenFoto.sha256",
  "InteressentUnterlage.sha256",
  "InteressentSchreiben.sha256",
  "Uebergabeprotokoll.unterschriftVermieterSha",
  "Uebergabeprotokoll.unterschriftMieterSha",
  "Unterschriftsbild.sha256",
] as const;

export interface AblagePruefung {
  geprueftAm: string;
  /** Dateien ohne Verweis in der Datenbank (nur gezählt) */
  ohneVerweis: { anzahl: number; bytes: number };
  /** Zeilen, deren Datei fehlt (nur gezählt), mit wenigen Beispielen */
  ohneDatei: { anzahl: number; beispiele: { art: string; id: string }[] };
  /** gelöschte `.tmp`-Reste */
  tmpGeloescht: number;
}

interface Verweis {
  art: string;
  id: string;
  hash: string;
}

/** Alle Verweise auf Dateien (je Zeile und Spalte); ohne Uploads, die noch im Eingang des Mieter-Images liegen. */
async function ladeVerweise(): Promise<Verweis[]> {
  const [dokumente, eingang, fotos, schadenFotos, unterlagen, protokolle, unterschriftsbilder, schreiben] = await Promise.all([
    db.dokument.findMany({ select: { id: true, sha256: true } }),
    db.eingangsDatei.findMany({ select: { id: true, sha256: true } }),
    db.protokollFoto.findMany({ select: { id: true, sha256: true } }),
    db.schadenFoto.findMany({ where: { imEingang: false }, select: { id: true, sha256: true } }),
    db.interessentUnterlage.findMany({ where: { imEingang: false }, select: { id: true, sha256: true } }),
    db.uebergabeprotokoll.findMany({
      where: { OR: [{ unterschriftVermieterSha: { not: null } }, { unterschriftMieterSha: { not: null } }] },
      select: { id: true, unterschriftVermieterSha: true, unterschriftMieterSha: true },
    }),
    db.unterschriftsbild.findMany({ select: { eigentuemerId: true, sha256: true } }),
    db.interessentSchreiben.findMany({ select: { id: true, sha256: true } }),
  ]);
  return [
    ...dokumente.map((d) => ({ art: "Dokument", id: d.id, hash: d.sha256 })),
    ...eingang.map((d) => ({ art: "EingangsDatei", id: d.id, hash: d.sha256 })),
    ...fotos.map((d) => ({ art: "ProtokollFoto", id: d.id, hash: d.sha256 })),
    ...schadenFotos.map((d) => ({ art: "SchadenFoto", id: d.id, hash: d.sha256 })),
    ...unterlagen.map((d) => ({ art: "InteressentUnterlage", id: d.id, hash: d.sha256 })),
    ...protokolle.flatMap((p) =>
      [p.unterschriftVermieterSha, p.unterschriftMieterSha]
        .filter((h): h is string => h !== null)
        .map((hash) => ({ art: "Uebergabeprotokoll", id: p.id, hash })),
    ),
    ...schreiben.map((d) => ({ art: "InteressentSchreiben", id: d.id, hash: d.sha256 })),
    ...unterschriftsbilder.map((u) => ({ art: "Unterschriftsbild", id: u.eigentuemerId, hash: u.sha256 })),
  ];
}

async function eintraege(ordner: string): Promise<Dirent[]> {
  try {
    return await readdir(ordner, { withFileTypes: true });
  } catch {
    return [];
  }
}

/** Durchläuft die Ablage: löscht alte `.tmp`, liefert Hashes aller Dateien (mit Größe und Alter). */
async function durchlaufeAblage(wurzel: string, jetzt: number) {
  const dateien = new Map<string, { bytes: number; alt: boolean }>();
  let tmpGeloescht = 0;
  for (const ordner of await eintraege(wurzel)) {
    if (!ordner.isDirectory() || !/^[0-9a-f]{2}$/.test(ordner.name)) continue;
    const pfad = join(wurzel, ordner.name);
    for (const d of await eintraege(pfad)) {
      if (!d.isFile()) continue;
      const datei = join(pfad, d.name);
      let info;
      try {
        info = await stat(datei);
      } catch {
        continue; // inzwischen entfernt
      }
      if (d.name.endsWith(".tmp")) {
        if (jetzt - info.mtimeMs > STUNDE_MS) {
          await rm(datei, { force: true });
          tmpGeloescht++;
        }
        continue;
      }
      if (istSha256(d.name)) dateien.set(d.name, { bytes: info.size, alt: jetzt - info.mtimeMs > TAG_MS });
    }
  }
  return { dateien, tmpGeloescht };
}

/** Prüft die Ablage (siehe Dateikopf) und speichert das Ergebnis im Systemzustand. */
export async function pruefeAblage(jetzt: Date = new Date(), wurzel: string = ablageWurzel()): Promise<AblagePruefung> {
  const { dateien, tmpGeloescht } = await durchlaufeAblage(wurzel, jetzt.getTime());
  const verweise = await ladeVerweise();
  const bekannt = new Set(verweise.map((v) => v.hash));

  let anzahl = 0;
  let bytes = 0;
  for (const [hash, d] of dateien) {
    if (d.alt && !bekannt.has(hash)) {
      anzahl++;
      bytes += d.bytes;
    }
  }

  // Fehlt die Datei auch beim zweiten Blick und gibt es die Zeile noch (gleichzeitiges Anlegen oder Löschen)?
  const kandidaten = verweise.filter((v) => !dateien.has(v.hash));
  const fehlend: Verweis[] = [];
  for (const v of kandidaten) if (!(await dateiVorhanden(v.hash))) fehlend.push(v);
  const nochDa = fehlend.length > 0 ? new Set((await ladeVerweise()).map((v) => `${v.art}:${v.id}:${v.hash}`)) : new Set<string>();
  const ohneDatei = fehlend.filter((v) => nochDa.has(`${v.art}:${v.id}:${v.hash}`));

  const ergebnis: AblagePruefung = {
    geprueftAm: jetzt.toISOString(),
    ohneVerweis: { anzahl, bytes },
    ohneDatei: { anzahl: ohneDatei.length, beispiele: ohneDatei.slice(0, MAX_BEISPIELE).map(({ art, id }) => ({ art, id })) },
    tmpGeloescht,
  };
  const daten = ergebnis as unknown as Prisma.InputJsonValue;
  await db.systemzustand.upsert({ where: { schluessel: SCHLUESSEL_ABLAGE }, create: { schluessel: SCHLUESSEL_ABLAGE, daten }, update: { daten } });
  return ergebnis;
}

/** Letztes gespeichertes Ergebnis oder null (noch nie geprüft). */
export async function letzteAblagePruefung(): Promise<AblagePruefung | null> {
  const z = await db.systemzustand.findUnique({ where: { schluessel: SCHLUESSEL_ABLAGE }, select: { daten: true } });
  const d = z?.daten as Partial<AblagePruefung> | undefined;
  if (!d || typeof d.geprueftAm !== "string" || !d.ohneVerweis || !d.ohneDatei) return null;
  return d as AblagePruefung;
}
