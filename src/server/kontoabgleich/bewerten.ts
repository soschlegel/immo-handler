// Einen Umsatz bewerten (Paket „abgleich“, eine Stelle für Einlesen, Neuberechnen und Zurücknehmen): Erkenner → „schon
// gebucht?“ → eindeutige Miete. Bis 0.2.141 lief beim Neuberechnen nur der Erkenner; ein beim Einlesen nicht erkannter Umsatz
// (z. B. die letzte Miete vor einem Mieterwechsel) wurde so nach dem Merken der IBAN „sicher“, obwohl er gebucht war.
//
// Eindeutige Miete (`findeMiete` in `src/lib/kontoabgleich/vorhanden.ts`): Vorschlag „Miete“ bzw. „Miete mit Nachzahlung“ mit
// genau einem Mietverhältnis über die bekannte IBAN oder den Namen (nicht allein über die Höhe der Miete), genau eine Menge
// vorhandener Buchungen dieses Mietverhältnisses mit Rest und kein zweiter offener Umsatz desselben Zahlers über denselben
// Betrag für denselben Monat (`konkurrenz`). Nur dann `eindeutig`.

import { erkenne } from "@/lib/kontoabgleich/erkenner";
import { restVon } from "@/lib/kontoabgleich/anteile";
import type { ErkennUmsatz, Kontext, Vorschlag } from "@/lib/kontoabgleich/typen";
import { findeMiete, grenzMonat } from "@/lib/kontoabgleich/vorhanden";
import { plusTage } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { verknuepftJe } from "./anteile";
import { mitAufteilBefund } from "./aufteilen";
import type { UmsatzKern } from "./buchen";
import { mitBefund, pruefeSchonGebucht, zielMonatVon } from "./schon-gebucht";

type Zahlung = { datum: Date; betragCent: number; ibanHash: string | null; gegenseite?: string | null };
const zahler = (u: Zahlung) => u.ibanHash ?? u.gegenseite ?? "";
/** Betrag und Monat eines Umsatzes; dazu der Zahler (leer = unbekannt, z. B. nach dem Zurücknehmen). */
const schluessel = (u: Zahlung, wer: string) => `${u.betragCent}|${grenzMonat(u.datum)}|${wer}`;

/** Wie viele dieser Umsätze konkurrieren um dieselben Buchungen: gleicher Betrag, Monat und Zahler – oder Zahler unbekannt. */
export function zaehleKonkurrenz(umsaetze: readonly Zahlung[]): (u: Zahlung) => number {
  const je = new Map<string, number>();
  for (const u of umsaetze) if (u.betragCent > 0) je.set(schluessel(u, zahler(u)), (je.get(schluessel(u, zahler(u))) ?? 0) + 1);
  return (u) => Math.max(1, (je.get(schluessel(u, zahler(u))) ?? 0) + (zahler(u) ? (je.get(schluessel(u, "")) ?? 0) : 0));
}

/** „Schon gebucht?“ und „eindeutige Miete“ zu einem fertigen Vorschlag. `konkurrenz` = Zahl gleicher Umsätze (mit diesem). */
export async function mitPruefung(akteur: Akteur, u: UmsatzKern, v: Vorschlag, konkurrenz: number): Promise<Vorschlag> {
  if (v.art === "AUFTEILUNG") return mitAufteilBefund(u, v, akteur);
  const geprueft = mitBefund(v, await pruefeSchonGebucht(u, v, { akteur }), u.datum);
  const treffer = await eindeutigeMiete(u, geprueft, konkurrenz);
  return treffer ? { ...geprueft, eindeutig: true, vorhandene: treffer } : geprueft;
}

export async function bewerte(akteur: Akteur, u: ErkennUmsatz, ctx: Kontext, konkurrenz: number): Promise<Vorschlag> {
  return mitPruefung(akteur, u, erkenne(u, ctx), konkurrenz);
}

async function eindeutigeMiete(u: UmsatzKern, v: Vorschlag, konkurrenz: number): Promise<string[] | null> {
  if ((v.art !== "MIETE" && v.art !== "MIETE_MIT_NACHZAHLUNG") || !v.ziel.mietverhaeltnisId || u.betragCent <= 0 || konkurrenz > 1 || !v.befund) return null;
  const codes = new Set(v.gruende.map((g) => g.code));
  if (codes.has("mehrere_kandidaten") || !(codes.has("iban_bekannt") || codes.has("name_passt"))) return null;
  const mvId = v.ziel.mietverhaeltnisId;
  const roh = await db.buchung.findMany({
    where: { mietverhaeltnisId: mvId, art: "EINNAHME", datum: { gte: plusTage(u.datum, -31), lte: plusTage(u.datum, 37) } },
    select: { id: true, betragCent: true, datum: true, kategorie: true, beschreibung: true },
    orderBy: [{ datum: "asc" }, { id: "asc" }],
  });
  const verknuepft = await verknuepftJe(db, roh.map((b) => b.id));
  const t = findeMiete(u, roh.map((b) => ({ ...b, restCent: restVon(b.betragCent, verknuepft.get(b.id) ?? 0) })), await zielMonatVon(mvId, u.datum));
  return t.eindeutig?.map((b) => b.id) ?? null;
}
