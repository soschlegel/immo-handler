// Gemeinsame Bausteine der Arten für REST und MCP (Paket „pflege3“, vorher in mehreren Dateien kopiert):
// Zod-Felder für Text und Datum mit festen Meldungen, Datum- und Kopf-Ausgabe, Pflicht von base_version, Feldnamen
// der Dienst-Fehler nach außen und die Umsetzung von Zahlen in Texte der Dienste. Fehlertexte sind wortgleich zu vorher.

import { datumZuEingabe } from "@/lib/datum";
import { EingabeFehler } from "@/server/access/fehler";
import { centZuText, feldnamenNachAussen } from "./eingabe";

/** Optionaler Text bzw. optionales Datum JJJJ-MM-TT (auch null) mit festen Meldungen: stehen in eingabe.ts. */
export { datum, MELDUNG_DATUM, MELDUNG_TEXT, text } from "./eingabe";

const MELDUNG_BASE_VERSION = "Pflichtfeld: die zuletzt gelesene Version.";

/** Datum ohne Uhrzeit als JJJJ-MM-TT oder null. */
export const tag = (d: Date | null) => (d ? datumZuEingabe(d) : null);

/** Id, Version und Zeitstempel eines Eintrags. */
export const kopf = (o: { id: string; version: number; erstelltAm: Date; geaendertAm: Date }) => ({
  id: o.id,
  version: o.version,
  erstelltAm: o.erstelltAm.toISOString(),
  geaendertAm: o.geaendertAm.toISOString(),
});

/** base_version muss beim Ändern dabei sein (Konflikterkennung); `meldung` für Arten mit eigener Erklärung. */
export function verlangeBaseVersion(baseVersion: unknown, meldung = MELDUNG_BASE_VERSION): void {
  if (baseVersion === undefined || baseVersion === null) {
    throw new EingabeFehler({ base_version: meldung });
  }
}

/**
 * Ruft einen Dienst und setzt Feldnamen in dessen Eingabefehlern nach außen um: ohne `umbenennen` über die
 * allgemeine Tabelle (feldnamenNachAussen, „kaltmiete“ → „kaltmieteCent“), sonst je ganzem Schlüssel.
 */
export async function mitAussenNamen<T>(f: () => Promise<T>, umbenennen?: (feld: string) => string): Promise<T> {
  try {
    return await f();
  } catch (fehler) {
    if (!umbenennen) throw feldnamenNachAussen(fehler);
    if (!(fehler instanceof EingabeFehler)) throw fehler;
    throw new EingabeFehler(Object.fromEntries(Object.entries(fehler.feldFehler).map(([k, m]) => [umbenennen(k), m])), fehler.message);
  }
}

/** Umbenennung je Tabelle (Dienst → außen), dazu baseVersion → base_version. */
export function nachAussen(tabelle: Record<string, string>): (feld: string) => string {
  return (feld) => tabelle[feld] ?? (feld === "baseVersion" ? "base_version" : feld);
}

/** Außen → Dienst: Felder umbenennen (`umbenannt`), Zahlen als Text (…Cent als Euro-Text), undefined weglassen. */
export function zuDienstMitCent(daten: Record<string, unknown>, umbenannt: Record<string, string> = {}): Record<string, unknown> {
  const aus: Record<string, unknown> = {};
  for (const [k, w] of Object.entries(daten)) {
    if (w === undefined) continue;
    const name = umbenannt[k] ?? k;
    if (typeof w === "number") aus[name] = k.endsWith("Cent") ? centZuText(w) : String(w);
    else aus[name] = w;
  }
  return aus;
}
