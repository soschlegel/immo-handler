// Vorschlag für die Schlüssel einer Einheit, an der noch keine gepflegt sind (Paket „schluessel“): aus dem jüngsten abgeschlossenen
// Übergabeprotokoll, sonst aus dem zuletzt von der App erzeugten Mietvertrag. Das Protokoll geht vor, weil es nennt, was wirklich übergeben wurde.
// Nur ein Vorschlag im Formular; gespeichert wird er mit der Einheit.

import { leseSchluesselliste, type Schluesselangabe } from "@/lib/schluessel";
import { leseAngaben } from "@/lib/mietvertrag/angaben";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { db } from "@/server/db";

export interface SchluesselVorschlag {
  quelle: "protokoll" | "vertrag";
  /** Tag der Übergabe bzw. Zeitpunkt des Erzeugens */
  vom: Date;
  schluessel: Schluesselangabe[];
}

export async function holeSchluesselVorschlag(akteur: Akteur, wohnungId: string): Promise<SchluesselVorschlag | null> {
  verlangeSchreiben(akteur);
  await verlangeOrt(akteur, { wohnungId }, "aendern", "Diese Einheit gibt es nicht.");
  const protokoll = await db.uebergabeprotokoll.findFirst({
    where: { status: "ABGESCHLOSSEN", mietverhaeltnis: { wohnungId } },
    select: { datum: true, schluessel: true },
    orderBy: [{ datum: "desc" }, { id: "asc" }],
  });
  const uebergeben = leseSchluesselliste(protokoll?.schluessel);
  if (protokoll && uebergeben.length > 0) return { quelle: "protokoll", vom: protokoll.datum, schluessel: uebergeben };
  const vertrag = await db.mietvertragsentwurf.findFirst({
    where: { status: "ERZEUGT", mietverhaeltnis: { wohnungId } },
    select: { angaben: true, erzeugtAm: true },
    orderBy: [{ erzeugtAm: "desc" }, { id: "asc" }],
  });
  if (!vertrag?.erzeugtAm) return null;
  const vereinbart = leseSchluesselliste(leseAngaben(vertrag.angaben).mietsache.schluessel);
  return vereinbart.length > 0 ? { quelle: "vertrag", vom: vertrag.erzeugtAm, schluessel: vereinbart } : null;
}
