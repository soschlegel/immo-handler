// Regeln „nicht buchen“ (Paket „konto“): je Person; Gegenseite und IBAN nur als Hash, Stichwort im Klartext (vom
// Anwender gewählt). Ein Stichwort trifft, wenn es (ohne Groß-/Kleinschreibung, Umlaute umschrieben, ohne
// Satzzeichen) im Verwendungszweck vorkommt.

import { zweckNormal } from "@/lib/kontoabgleich/umsatz";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";

export interface RegelKern {
  art: "GEGENSEITE" | "IBAN" | "STICHWORT";
  wertHash: string | null;
  stichwort: string | null;
}

export function ladeRegeln(akteur: Akteur): Promise<RegelKern[]> {
  return db.kontoRegel.findMany({ where: { nutzerId: akteur.nutzer.id }, select: { art: true, wertHash: true, stichwort: true } });
}

export function regelTrifft(regeln: readonly RegelKern[], u: { ibanHash: string | null; gegenseiteHash: string | null; zweck: string }): boolean {
  const zweck = zweckNormal(u.zweck);
  return regeln.some((r) => {
    if (r.art === "IBAN") return !!u.ibanHash && r.wertHash === u.ibanHash;
    if (r.art === "GEGENSEITE") return !!u.gegenseiteHash && r.wertHash === u.gegenseiteHash;
    const w = r.stichwort ? zweckNormal(r.stichwort) : "";
    return w.length >= 3 && zweck.includes(w);
  });
}
