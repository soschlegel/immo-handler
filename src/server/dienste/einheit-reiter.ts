// Zahlen an den Reitern der Einheit (Paket „co2angaben“): nur zählen, mit denselben Bedingungen wie in den Listen dahinter (Muster
// `objekt-reiter.ts`). Gezählt wird, was der Titel des Reiters nennt; „Überblick“, „Geld“ und „Exposé“ fassen Verschiedenes zusammen.

import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { dokumentBedingung, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { db } from "@/server/db";
import { amOrtBedingung } from "@/server/dokumente/am-ort";
import { finanzOrtFelder } from "./finanz-ort";

export interface EinheitZahlen {
  /** Einträge des Zeitstrahls: Mietverhältnisse und Selbstnutzungen */
  nutzungen: number;
  /** Zähler und Dokumente ohne Fotos (die stehen im Reiter „Exposé“) */
  zaehlerUndDokumente: number;
}

export async function zaehleEinheitReiter(akteur: Akteur, wohnungId: string): Promise<EinheitZahlen> {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnungId }, "lesen", "Diese Einheit gibt es nicht.");
  const s = await ladeSicht(akteur);
  const ort = { art: "wohnung", id: wohnungId } as const;
  const [mietverhaeltnisse, selbstnutzungen, zaehler, dokumente] = await Promise.all([
    db.mietverhaeltnis.count({ where: { wohnungId } }),
    db.selbstnutzung.count({ where: { wohnungId } }),
    db.zaehler.count({ where: finanzOrtFelder(ort) }),
    db.dokument.count({ where: undBereich({ AND: [amOrtBedingung(ort), { kategorie: { not: "FOTO" as const } }] }, dokumentBedingung(s)) }),
  ]);
  return { nutzungen: mietverhaeltnisse + selbstnutzungen, zaehlerUndDokumente: zaehler + dokumente };
}
