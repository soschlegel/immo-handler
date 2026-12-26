// Zahlen an den Reitern des Mietverhältnisses (Paket „mietreiter“): nur zählen, damit die Seite nichts für geschlossene Reiter lädt,
// mit denselben Bedingungen wie in den Listen dahinter (Muster `objekt-reiter.ts`).

import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, dokumentBedingung, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { db } from "@/server/db";
import { amOrtBedingung } from "@/server/dokumente/am-ort";
import { sichtbareMails } from "@/server/mail/recht";
import { listeAufgaben } from "./aufgaben";
import { listeEmails } from "./emails";
import { listeSchaeden } from "./schaeden";

export interface MvZahlen {
  abrechnungen: number;
  /** Dokumente, E-Mails und gesendete E-Mails */
  dokumenteUndPost: number;
  /** offene Schäden und offene Aufgaben */
  offeneVorgaenge: number;
}

export async function zaehleMietverhaeltnisReiter(akteur: Akteur, mietverhaeltnisId: string): Promise<MvZahlen> {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", "Dieses Mietverhältnis gibt es nicht.");
  const s = await ladeSicht(akteur);
  const offen = { mietverhaeltnisId, status: "offen", proSeite: 1 } as const;
  const [abrechnungen, dokumente, emails, gesendet, schaeden, aufgaben] = await Promise.all([
    db.abrechnung.count({ where: undBereich({ mietverhaeltnisId }, anWohnungBedingung(s)) }),
    db.dokument.count({ where: undBereich(amOrtBedingung({ art: "mietverhaeltnis", id: mietverhaeltnisId }, true), dokumentBedingung(s)) }),
    listeEmails(akteur, { ort: { art: "mietverhaeltnis", id: mietverhaeltnisId }, proSeite: 1 }),
    sichtbareMails(akteur, { status: { not: "ENTWURF" }, mietverhaeltnisId }).then((where) => db.ausgehendeMail.count({ where })),
    listeSchaeden(akteur, offen),
    listeAufgaben(akteur, offen),
  ]);
  return { abrechnungen, dokumenteUndPost: dokumente + emails.gesamt + gesendet, offeneVorgaenge: schaeden.gesamt + aufgaben.gesamt };
}
