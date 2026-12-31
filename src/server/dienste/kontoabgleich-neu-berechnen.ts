// Vorschläge offener Umsätze neu berechnen und eindeutige Mieten verknüpfen (Paket „abgleich“). Rechte wie Buchen (ab EDITOR,
// auch per Schreib-Key), nur eigene Umsätze. Neu berechnen bucht und verknüpft nichts; „eindeutige verknüpfen“ ist ein eigener,
// ausdrücklicher Schritt (gleiche Regel wie beim Einlesen, `src/server/kontoabgleich/bewerten.ts`) und bucht ebenfalls nichts.

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { Vorschlag } from "@/lib/kontoabgleich/typen";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { bewerteOffeneNeu, type NeuBewertet } from "@/server/kontoabgleich/neu-bewerten";
import { pruefe } from "./gemeinsam";
import { verknuepfeKontoumsatz } from "./kontoabgleich-pruefliste";

const schema = z.object({
  importId: z.string().min(1).max(50).nullish(),
  /** danach ausdrücklich die eindeutigen Mieten verknüpfen */
  eindeutigeVerknuepfen: z.boolean().nullish(),
});

export interface NeuBerechnet extends NeuBewertet {
  /** offene Umsätze, die eindeutig zu vorhandenen Buchungen gehören (vor dem Verknüpfen) */
  eindeutig: number;
  /** jetzt verknüpfte Umsätze (nur mit `eindeutigeVerknuepfen`) */
  verknuepft: { id: string; buchungIds: string[] }[];
}

const eindeutigBedingung = (akteur: Akteur, importId?: string | null): Prisma.KontoumsatzWhereInput => ({
  nutzerId: akteur.nutzer.id,
  status: "OFFEN",
  ...(importId ? { importId } : {}),
  vorschlag: { path: ["eindeutig"], equals: true },
});

export async function berechneKontoVorschlaegeNeu(akteur: Akteur, eingabe?: unknown): Promise<NeuBerechnet> {
  verlangeSchreiben(akteur);
  const e = pruefe(schema, eingabe ?? {});
  if (e.importId && !(await db.kontoimport.findFirst({ where: { id: e.importId, nutzerId: akteur.nutzer.id }, select: { id: true } }))) throw new NichtGefundenFehler("Diesen Import gibt es nicht.");
  const bewertet = await bewerteOffeneNeu(akteur, e.importId ? { importId: e.importId } : {});
  const liste = await db.kontoumsatz.findMany({ where: eindeutigBedingung(akteur, e.importId), select: { id: true, vorschlag: true }, orderBy: [{ datum: "asc" }, { id: "asc" }] });
  const verknuepft: NeuBerechnet["verknuepft"] = [];
  if (e.eindeutigeVerknuepfen === true) {
    for (const u of liste) {
      const ids = (u.vorschlag as unknown as Vorschlag).vorhandene ?? [];
      try {
        // mit festen Buchungen: hat eine inzwischen keinen Rest mehr, bleibt der Umsatz offen
        await verknuepfeKontoumsatz(akteur, u.id, { buchungen: ids.map((buchungId) => ({ buchungId })) });
        verknuepft.push({ id: u.id, buchungIds: ids });
      } catch {
        continue;
      }
    }
  }
  return { ...bewertet, eindeutig: liste.length, verknuepft };
}
