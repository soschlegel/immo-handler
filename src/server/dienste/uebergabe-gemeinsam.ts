// Gemeinsame Helfer der Dienste für Übergabeprotokolle (nur innerhalb von src/server/dienste verwenden).

import { KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { verlangeOrt, verlangeZusatzrecht, type OrtRecht } from "@/server/access/sicht";
import { db, type Tx } from "@/server/db";
import { UNBEKANNT_PROTOKOLL } from "@/server/uebergabe/laden";
import { raeumeDateiAuf } from "./dokumente";

export { UNBEKANNT_PROTOKOLL };
export const MELDUNG_ABGESCHLOSSEN = "Das Protokoll ist abgeschlossen und lässt sich nicht mehr ändern.";

export const MELDUNG_NUR_WEB =
  "Unterschreiben, Abschließen, Verwerfen und Fotos entfernen gehen nur in der Web-Oberfläche, ab der Rolle Bearbeiter. " +
  "Ein Assistent legt den Entwurf an; ein Mensch prüft und schließt ihn in der App ab.";

/**
 * Aufnahme in der App mit Unterschreiben, Abschließen, Verwerfen und Fotos entfernen: nur ab EDITOR über die
 * Web-Sitzung, nie per API-Key (Abschließen ist unumkehrbar und gibt das PDF für den Mieter frei).
 */
export function darfProtokollAufnehmen(akteur: Akteur): boolean {
  return akteur.art === "sitzung" && darfSchreiben(akteur);
}

export function verlangeAufnahme(akteur: Akteur): void {
  if (!darfProtokollAufnehmen(akteur)) throw new VerbotenFehler(MELDUNG_NUR_WEB);
}

/**
 * Entwurf anlegen und ändern, Fotos hinzufügen (Paket „Protokoll über MCP“): ab EDITOR, auch mit Schreib-Key (REST/MCP).
 * Ein Entwurf ist bis zum Abschluss in der App folgenlos; die Änderung über einen Key ist im AuditLog (Kanal KEY) zu sehen.
 */
export function verlangeEntwurfBearbeiten(akteur: Akteur): void {
  if (!darfSchreiben(akteur)) {
    throw new VerbotenFehler("Übergabeprotokolle bearbeiten erst ab der Rolle Bearbeiter (bzw. mit Schreib-Key).");
  }
}

/**
 * Eingeschränkte Sicht (Paket „zugang“): Protokolle folgen dem Ort ihres Mietverhältnisses. „zusatz“ ist das Löschen
 * (heute nur ADMIN, eingeschränkt nur an eigenen Orten).
 */
export async function verlangeProtokollOrt(akteur: Akteur, protokollId: string, recht: OrtRecht): Promise<void> {
  const p = await db.uebergabeprotokoll.findUnique({ where: { id: protokollId }, select: { mietverhaeltnisId: true } });
  if (!p) {
    if (recht === "zusatz") await verlangeZusatzrecht(akteur, {}, UNBEKANNT_PROTOKOLL);
    throw new NichtGefundenFehler(UNBEKANNT_PROTOKOLL);
  }
  if (recht === "zusatz") return verlangeZusatzrecht(akteur, p, UNBEKANNT_PROTOKOLL);
  await verlangeOrt(akteur, p, recht, UNBEKANNT_PROTOKOLL);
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
