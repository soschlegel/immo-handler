// Zahlen an den Reitern des Wohnobjekts (Paket „objektseite“): nur zählen, damit die Seite sonst nichts für geschlossene
// Reiter lädt. Gezählt wird mit denselben Bedingungen wie in den Listen dahinter. Wer am Objekt nur einzelne Einheiten sieht
// (Hülle), bekommt nur deren Zahl.

import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { darfAmOrt, dokumentBedingung as dokumentImBereich, ladeSicht, undBereich, verlangeWohnobjekt, wohnungBedingung } from "@/server/access/sicht";
import { db } from "@/server/db";
import { listeAufgaben } from "./aufgaben";
import { listeEmails } from "./emails";
import { finanzOrtFelder } from "./finanz-ort";
import { listeSchaeden } from "./schaeden";

export interface ObjektZahlen {
  einheiten: number;
  /** Dokumente am Objekt und E-Mails */
  dokumenteUndPost: number;
  /** offene Aufgaben und offene Schäden (samt denen der Einheiten) */
  offeneVorgaenge: number;
  /** Zähler am Objekt (nicht die der Einheiten) */
  zaehler: number;
}

export async function zaehleObjektReiter(akteur: Akteur, wohnobjektId: string): Promise<ObjektZahlen> {
  verlangeLesen(akteur);
  await verlangeWohnobjekt(akteur, wohnobjektId, "lesen");
  const s = await ladeSicht(akteur);
  const einheiten = db.wohnung.count({ where: undBereich({ wohnobjektId }, wohnungBedingung(s)) });
  if (!(await darfAmOrt(akteur, { wohnobjektId }, "lesen"))) return { einheiten: await einheiten, dokumenteUndPost: 0, offeneVorgaenge: 0, zaehler: 0 };
  const ort = { art: "wohnobjekt", id: wohnobjektId } as const;
  const [anzahl, dokumente, emails, aufgaben, schaeden, zaehler] = await Promise.all([
    einheiten,
    db.dokument.count({ where: undBereich({ wohnobjektId }, dokumentImBereich(s)) }),
    listeEmails(akteur, { ort, proSeite: 1 }),
    listeAufgaben(akteur, { ort, status: "offen", proSeite: 1 }),
    listeSchaeden(akteur, { ort, status: "offen", proSeite: 1 }),
    db.zaehler.count({ where: finanzOrtFelder(ort) }),
  ]);
  return { einheiten: anzahl, dokumenteUndPost: dokumente + emails.gesamt, offeneVorgaenge: aufgaben.gesamt + schaeden.gesamt, zaehler };
}
