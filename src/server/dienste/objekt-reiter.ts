// Zahlen an den Reitern des Wohnobjekts (Paket „objektseite“): nur zählen, damit die Seite sonst nichts für geschlossene
// Reiter lädt. Gezählt wird mit denselben Bedingungen wie in den Listen dahinter. Wer am Objekt nur einzelne Einheiten sieht
// (Hülle), bekommt nur deren Zahl.

import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { darfAmOrt, dokumentBedingung as dokumentImBereich, ladeSicht, undBereich, verlangeWohnobjekt, wohnungBedingung } from "@/server/access/sicht";
import { db } from "@/server/db";
import { listeAufgaben } from "./aufgaben";
import { listeSchaeden } from "./schaeden";

export interface ObjektZahlen {
  einheiten: number;
  dokumente: number;
  /** offene Aufgaben und offene Schäden (samt denen der Einheiten) */
  offeneVorgaenge: number;
}

export async function zaehleObjektReiter(akteur: Akteur, wohnobjektId: string): Promise<ObjektZahlen> {
  verlangeLesen(akteur);
  await verlangeWohnobjekt(akteur, wohnobjektId, "lesen");
  const s = await ladeSicht(akteur);
  const einheiten = db.wohnung.count({ where: undBereich({ wohnobjektId }, wohnungBedingung(s)) });
  if (!(await darfAmOrt(akteur, { wohnobjektId }, "lesen"))) return { einheiten: await einheiten, dokumente: 0, offeneVorgaenge: 0 };
  const ort = { art: "wohnobjekt", id: wohnobjektId } as const;
  const [anzahl, dokumente, aufgaben, schaeden] = await Promise.all([
    einheiten,
    db.dokument.count({ where: undBereich({ wohnobjektId }, dokumentImBereich(s)) }),
    listeAufgaben(akteur, { ort, status: "offen", proSeite: 1 }),
    listeSchaeden(akteur, { ort, status: "offen", proSeite: 1 }),
  ]);
  return { einheiten: anzahl, dokumente, offeneVorgaenge: aufgaben.gesamt + schaeden.gesamt };
}
