// Gemeinsame Helfer der Dienste für Übergabeprotokolle (nur innerhalb von src/server/dienste verwenden).

import { KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import type { Tx } from "@/server/db";
import { raeumeDateiAuf } from "./dokumente";

export const UNBEKANNT_PROTOKOLL = "Dieses Übergabeprotokoll gibt es nicht.";
export const MELDUNG_ABGESCHLOSSEN = "Das Protokoll ist abgeschlossen und lässt sich nicht mehr ändern.";

/** Aufnehmen, Fotos, Unterschreiben und Abschließen: nur ab EDITOR über die Web-Sitzung, nie per API-Key. */
export function darfProtokollAufnehmen(akteur: Akteur): boolean {
  return akteur.art === "sitzung" && darfSchreiben(akteur);
}

export function verlangeAufnahme(akteur: Akteur): void {
  if (!darfProtokollAufnehmen(akteur)) {
    throw new VerbotenFehler("Übergabeprotokolle werden nur in der Web-Oberfläche aufgenommen, ab der Rolle Bearbeiter.");
  }
}

/** Sperrt das Protokoll bis Transaktionsende (Änderungen nacheinander, Abschluss nicht überholbar). */
export async function sperreProtokoll(tx: Tx, id: string): Promise<void> {
  const r = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Uebergabeprotokoll" WHERE id = ${id} FOR UPDATE`;
  if (r.length !== 1) throw new NichtGefundenFehler(UNBEKANNT_PROTOKOLL);
}

/**
 * Lädt einen Entwurf zum Ändern (gesperrt). Abgeschlossen → RegelFehler; mit `version` zusätzlich Konfliktprüfung.
 */
export async function entwurfZumAendern(tx: Tx, id: string, version?: number) {
  await sperreProtokoll(tx, id);
  const p = await tx.uebergabeprotokoll.findUniqueOrThrow({
    where: { id },
    include: { mietverhaeltnis: { select: { wohnungId: true } } },
  });
  if (p.status !== "ENTWURF") throw new RegelFehler(MELDUNG_ABGESCHLOSSEN);
  if (version !== undefined && p.version !== version) throw new KonfliktFehler();
  return p;
}

/** Felder, die beide Unterschriften zurücksetzen, wenn sich der Inhalt nach dem Unterschreiben ändert. */
export function unterschriftenZuruecksetzen(p: { unterschriftVermieterSha: string | null; unterschriftMieterSha: string | null }) {
  const alte = [p.unterschriftVermieterSha, p.unterschriftMieterSha].filter((h): h is string => !!h);
  return {
    felder: alte.length > 0 ? { unterschriftVermieterSha: null, unterschriftMieterSha: null } : {},
    alte,
  };
}

/** Räumt Dateien auf, auf die (nach dem Löschen eines Verweises) vielleicht niemand mehr zeigt. */
export async function raeumeDateienAuf(hashes: Iterable<string | null | undefined>): Promise<void> {
  for (const h of new Set([...hashes].filter((x): x is string => !!x))) await raeumeDateiAuf(h);
}
