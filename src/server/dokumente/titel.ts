// Titelvorschlag auf dem Server (Paket „dokumente2“; Regel in `src/lib/dokumente/titel.ts`): Name des Orts laden, Titel für ein
// Dokument ohne Angabe bestimmen, Vorschläge für gespeicherte Titel, die nach Dateiname aussehen. Rechte prüft der Aufrufer.

import { datumZuEingabe } from "@/lib/datum";
import type { Ort } from "@/lib/dokument-ort";
import type { DokumentEintrag } from "@/lib/dokumente/eintrag";
import { schlageTitelVor, siehtNachDateinameAus, type TitelOrt, type TitelVorschlag } from "@/lib/dokumente/titel";
import { db, type Tx } from "@/server/db";
import { leseKiErgebnis } from "@/server/ki/vorschlag";

type Client = Tx | typeof db;

export async function ladeTitelOrt(client: Client, ort: Ort): Promise<TitelOrt | null> {
  const { art, id } = ort;
  if (art === "wohnobjekt") {
    const o = await client.wohnobjekt.findUnique({ where: { id }, select: { name: true } });
    return o && { art, name: o.name };
  }
  if (art === "wohnung") {
    const w = await client.wohnung.findUnique({ where: { id }, select: { bezeichnung: true } });
    return w && { art, name: w.bezeichnung };
  }
  if (art === "mietverhaeltnis") {
    const m = await client.mietverhaeltnis.findUnique({ where: { id }, select: { beginn: true, wohnung: { select: { bezeichnung: true } } } });
    return m && { art, name: m.wohnung.bezeichnung, mietbeginn: datumZuEingabe(m.beginn) };
  }
  const a = await client.abrechnung.findUnique({ where: { id }, select: { art: true, jahr: true, wohnung: { select: { bezeichnung: true } } } });
  return a && { art, name: a.wohnung.bezeichnung, abrechnung: { art: a.art, jahr: a.jahr } };
}

/**
 * Vorschläge für Dokumente eines Orts, deren Titel nach Dateiname aussieht. Ein gespeichertes Ergebnis der KI-Auswertung dient
 * als Quelle für Jahr, Art und Absender; ausgewertet wird dafür nichts. Kein Vorschlag, wenn er dem Titel gleicht.
 */
export async function titelVorschlaegeFuer(client: Client, ort: Ort, dokumente: readonly DokumentEintrag[]): Promise<Map<string, TitelVorschlag>> {
  const technisch = dokumente.filter((d) => !d.vorgang && siehtNachDateinameAus(d.titel));
  if (technisch.length === 0) return new Map();
  const titelOrt = await ladeTitelOrt(client, ort);
  const ergebnisse = await client.dokument.findMany({ where: { id: { in: technisch.map((d) => d.id) }, kiStatus: "FERTIG" }, select: { id: true, kiErgebnis: true } });
  const ki = new Map(ergebnisse.map((d) => [d.id, leseKiErgebnis(d.kiErgebnis)]));
  return new Map(
    technisch.flatMap((d) => {
      // Der Titel ist der Dateiname (oder sagt mehr als er): Er ist die Quelle, nicht der womöglich nichtssagende Name der Datei.
      const v = schlageTitelVor({ kategorie: d.kategorie, datum: d.datum, dateiname: d.titel, abrechnungsRolle: d.abrechnungsRolle, ort: titelOrt, ki: ki.get(d.id) ?? null });
      return v && v.titel !== d.titel ? [[d.id, v] as const] : [];
    }),
  );
}
