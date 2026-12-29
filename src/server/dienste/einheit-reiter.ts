// Zahlen an den Reitern der Einheit (Paket „co2angaben“): nur zählen, mit denselben Bedingungen wie in den Listen dahinter (Muster
// `objekt-reiter.ts`). Gezählt wird, was der Titel des Reiters nennt; „Übersicht“, „Geld“ und „Exposé“ fassen Verschiedenes zusammen.

import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { dokumentBedingung, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { db } from "@/server/db";
import { amOrtBedingung } from "@/server/dokumente/am-ort";
import { listeAufgaben } from "./aufgaben";
import { listeEmails } from "./emails";
import { finanzOrtFelder } from "./finanz-ort";
import { listeSchaeden } from "./schaeden";

export interface EinheitZahlen {
  /** Einträge des Zeitstrahls: Mietverhältnisse und Selbstnutzungen */
  nutzungen: number;
  /** Dokumente ohne Fotos (die stehen im Reiter „Exposé“) und E-Mails, auch die der Mietverhältnisse */
  dokumenteUndPost: number;
  /** offene Schäden und offene Aufgaben */
  offeneVorgaenge: number;
  zaehler: number;
}

export async function zaehleEinheitReiter(akteur: Akteur, wohnungId: string): Promise<EinheitZahlen> {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnungId }, "lesen", "Diese Einheit gibt es nicht.");
  const s = await ladeSicht(akteur);
  const ort = { art: "wohnung", id: wohnungId } as const;
  const offen = { ort, status: "offen", proSeite: 1 } as const;
  const [mietverhaeltnisse, selbstnutzungen, zaehler, dokumente, emails, schaeden, aufgaben] = await Promise.all([
    db.mietverhaeltnis.count({ where: { wohnungId } }),
    db.selbstnutzung.count({ where: { wohnungId } }),
    db.zaehler.count({ where: finanzOrtFelder(ort) }),
    db.dokument.count({ where: undBereich({ AND: [amOrtBedingung(ort), { kategorie: { not: "FOTO" as const } }] }, dokumentBedingung(s)) }),
    listeEmails(akteur, { ort, proSeite: 1 }),
    listeSchaeden(akteur, offen),
    listeAufgaben(akteur, offen),
  ]);
  return { nutzungen: mietverhaeltnisse + selbstnutzungen, dokumenteUndPost: dokumente + emails.gesamt, offeneVorgaenge: schaeden.gesamt + aufgaben.gesamt, zaehler };
}
