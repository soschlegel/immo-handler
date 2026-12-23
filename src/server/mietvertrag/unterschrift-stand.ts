// Stand der Unterschriften je Mietverhältnis (Paket „vertrag“) für die Erinnerung „noch nicht unterschrieben“ und die
// Prüfung auf „Einrichten“ – eine Abfrage für beide, die Regel steht in src/lib/mietvertrag/unterschrift.ts.
// Ohne Rechteprüfung: Der Aufrufer gibt die Bedingung mit Sicht und Bestand vor. Kein `sharp` (Worker).

import type { Prisma } from "@/generated/prisma/client";
import { vertragsZustand, type ErinnerungsMietverhaeltnis } from "@/lib/mietvertrag/unterschrift";
import { db } from "@/server/db";

/** Dokumente der Kategorie Mietvertrag, die kein erzeugtes PDF und noch nicht verknüpft sind. */
export const FREIES_MIETVERTRAGS_DOKUMENT = {
  kategorie: "MIETVERTRAG",
  mietvertragsentwuerfe: { none: {} },
  vertragsunterschrift: { is: null },
} as const satisfies Prisma.DokumentWhereInput;

const EXEMPLAR = { dokumentId: true, vermieterUnterschrieben: true, mieterUnterschrieben: true } as const;

/** Mietverhältnisse mit mindestens einem erzeugten Vertrag, je Id die Angaben für `unterschriftErinnerung`. */
export async function ladeUnterschriftStaende(where: Prisma.MietverhaeltnisWhereInput): Promise<Map<string, ErinnerungsMietverhaeltnis>> {
  const mvs = await db.mietverhaeltnis.findMany({
    where: { AND: [where, { mietvertragsentwuerfe: { some: { status: "ERZEUGT", erzeugtAm: { not: null } } } }] },
    select: {
      id: true,
      ende: true,
      mietvertragsentwuerfe: {
        where: { status: "ERZEUGT", erzeugtAm: { not: null } },
        select: { id: true, erzeugtAm: true, dokumentId: true, unterschriftErinnerungAus: true, unterschriften: { where: { art: "VERTRAG" }, select: EXEMPLAR } },
      },
      vertragsunterschriften: { where: { art: "VERTRAG", mietvertragsentwurfId: null }, select: EXEMPLAR },
      dokumente: { where: FREIES_MIETVERTRAGS_DOKUMENT, select: { id: true, erstelltAm: true } },
    },
  });
  return new Map(
    mvs.map((mv) => [
      mv.id,
      {
        ende: mv.ende,
        vertraege: mv.mietvertragsentwuerfe.map((e) => ({
          id: e.id,
          erzeugtAm: e.erzeugtAm!,
          dokumentId: e.dokumentId,
          abgeschaltet: e.unterschriftErinnerungAus,
          exemplar: e.unterschriften[0] ?? null,
        })),
        externUnterschrieben: mv.vertragsunterschriften.some((x) => vertragsZustand(null, x).zustand === "unterschrieben"),
        mietvertragsDokumente: mv.dokumente,
      },
    ]),
  );
}
