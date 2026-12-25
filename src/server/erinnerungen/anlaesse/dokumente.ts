// Anlass „dokument-loeschen“ (Paket „interessenten“), Schalter „Löschdatum von Dokumenten“: Das Löschdatum eines Dokuments ist erreicht.
// Der Hinweis bleibt und wiederholt sich täglich (`TAEGLICH_WIEDERHOLT`), bis das Dokument gelöscht oder das Datum geändert ist. Von selbst
// löscht die App nichts.

import type { Prisma } from "@/generated/prisma/client";
import { BESTAND_DOKUMENT } from "@/server/access/bestand";
import { dokumentBedingung, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import type { AnlassDefinition } from "../typen";

export const dokumentLoeschenAnlass: AnlassDefinition = {
  anlaesse: ["dokument-loeschen"],
  async finde(k) {
    const liste = await db.dokument.findMany({
      where: undBereich<Prisma.DokumentWhereInput>({ AND: [{ loeschenAb: { lte: k.heute } }, BESTAND_DOKUMENT] }, dokumentBedingung(k.sicht)),
      select: { id: true, loeschenAb: true },
    });
    return {
      funde: liste.map((d) => ({
        anlass: "dokument-loeschen" as const,
        schluessel: `dokument-loeschen:${d.id}:${d.loeschenAb!.toISOString().slice(0, 10)}`,
        kette: `dokument-loeschen:${d.id}`,
        bezugId: d.id,
        datum: d.loeschenAb!,
        wiederholen: true,
      })),
    };
  },
};
