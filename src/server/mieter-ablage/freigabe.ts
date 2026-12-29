// Hält den Freigabe-Ordner des Mieter-Images genau auf dem Stand dessen, was Mieter ansehen dürfen (Paket „ablage“). Jeder Durchgang vergleicht
// den ganzen Ordner mit der Datenbank; einen Zwischenstand gibt es nicht. Deshalb genügt nach einem Neustart, einer Wiederherstellung oder einem
// geleerten Ordner derselbe Durchgang.
//
// - Was hineingehört, bestimmen dieselben Bedingungen wie in den Diensten des Mieterbereichs (mieter-sicht.ts), für Mietverhältnisse mit einem
//   nicht gesperrten Zugang oder einer laufenden Ansicht der Verwaltung. Nachweise von Interessenten nie: Ansehen kann sie dort niemand.
// - Immer Kopien, nie Hardlinks. Ein Hardlink teilt den Inhalt mit der Ablage; nur der lesende Mount stünde dann zwischen dem Mieter-Image (gleiche
//   uid) und den Originalen. Außerdem gibt es keine Hardlinks zwischen zwei eingebundenen Ordnern, auch nicht auf demselben Dateisystem, und ein
//   gemeinsamer Ordner widerspräche der Regel, dass jeder Dienst nur seinen einbindet. Wo das Dateisystem es kann (btrfs, XFS), belegt die Kopie über
//   COPYFILE_FICLONE trotzdem keinen zweiten Platz und bleibt unabhängig.
// - Erst entfernen, dann hinzufügen: Eine zurückgenommene Freigabe wartet nicht auf große Kopien.

import { randomBytes } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, readdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { heute } from "@/lib/datum";
import { db } from "@/server/db";
import { ANSICHT_MS } from "@/server/mieteransicht";
import { sichtbaresDokument, sichtbaresProtokoll, sichtbaresSchadenFoto } from "@/server/mieter-sicht";
import { dateiPfad, istSha256, mieterDateiPfad } from "@/server/speicher";

/** SHA-256 aller Dateien, die Mieter jetzt ansehen dürfen. */
export async function freigegebeneDateien(jetzt: Date = new Date()): Promise<Set<string>> {
  const auswahl = { mieter: { select: { mietverhaeltnisId: true } } } as const;
  const zugaenge = await db.mieterZugang.findMany({ where: { gesperrtAm: null }, select: auswahl });
  // Der Link gilt 15 Minuten, die Ansicht danach noch einmal so lang. `laeuftAbAm` kann das Mieter-Image nicht ändern.
  const ansichten = await db.mieterAnsicht.findMany({ where: { laeuftAbAm: { gt: new Date(jetzt.getTime() - ANSICHT_MS) } }, select: auswahl });
  const mvIds = [...new Set([...zugaenge, ...ansichten].map((x) => x.mieter.mietverhaeltnisId))];
  if (mvIds.length === 0) return new Set();
  const dokumente = await db.dokument.findMany({ where: sichtbaresDokument(mvIds, heute(jetzt)), select: { sha256: true } });
  const protokolle = await db.uebergabeprotokoll.findMany({
    where: sichtbaresProtokoll(mvIds),
    select: { unterschriftVermieterSha: true, unterschriftMieterSha: true, fotos: { select: { sha256: true } } },
  });
  // Noch nicht Übernommenes zeigt das Mieter-Image aus seinem Eingang; der Hash in der Zeile ist bis dahin ungeprüft.
  const fotos = await db.schadenFoto.findMany({ where: { ...sichtbaresSchadenFoto(mvIds), imEingang: false }, select: { sha256: true } });
  return new Set(
    [...dokumente.map((d) => d.sha256), ...protokolle.flatMap((p) => [p.unterschriftVermieterSha, p.unterschriftMieterSha, ...p.fotos.map((f) => f.sha256)]), ...fotos.map((f) => f.sha256)].filter(
      (h): h is string => h !== null && istSha256(h),
    ),
  );
}

export interface FreigabeAbgleich {
  neu: number;
  entfernt: number;
  /** freigegeben, aber in der Ablage nicht vorhanden */
  fehlend: number;
}

/** Bringt `<wurzel>/freigabe` auf den Stand der Datenbank. Rührt nur Dateien an, die nach einem SHA-256 heißen, und eigene Reste (`.tmp`). */
export async function gleicheFreigabeAb(wurzel: string, jetzt: Date = new Date()): Promise<FreigabeAbgleich> {
  const ordner = join(wurzel, "freigabe");
  const soll = await freigegebeneDateien(jetzt);
  const vorhanden = new Set<string>();
  const ergebnis: FreigabeAbgleich = { neu: 0, entfernt: 0, fehlend: 0 };
  for (const e of await readdir(ordner, { withFileTypes: true })) {
    if (e.isDirectory()) continue;
    if (e.isFile() && soll.has(e.name)) vorhanden.add(e.name);
    else if (istSha256(e.name) || /^[0-9a-f]{64}\.[0-9a-f]+\.tmp$/.test(e.name)) {
      await rm(join(ordner, e.name), { force: true });
      if (istSha256(e.name)) ergebnis.entfernt++;
    }
  }
  for (const hash of soll) {
    if (vorhanden.has(hash)) continue;
    const ziel = mieterDateiPfad("freigabe", hash, wurzel);
    const temp = `${ziel}.${randomBytes(6).toString("hex")}.tmp`;
    try {
      await copyFile(dateiPfad(hash), temp, constants.COPYFILE_FICLONE);
      await rename(temp, ziel);
      ergebnis.neu++;
    } catch (fehler) {
      await rm(temp, { force: true });
      if ((fehler as NodeJS.ErrnoException).code !== "ENOENT") throw fehler;
      ergebnis.fehlend++;
    }
  }
  return ergebnis;
}
