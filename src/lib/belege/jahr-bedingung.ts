// Jahr eines Dokuments als Datenbank-Bedingung (Paket „dokumente“): dieselbe Regel wie `dokumentJahr` in der Sicht „angefallen“
// (`jahr.ts`), damit die Liste „Alle Dokumente“ in der Datenbank filtern und blättern kann und jedes Dokument in genau einem Jahr steht.
// Den Gleichstand mit der Funktion prüft `dokument-uebersicht.db.test.ts`.

import type { Prisma } from "@/generated/prisma/client";

/** 1. Januar in Berlin, 00:00 Uhr (im Winter eine Stunde vor UTC). */
const neujahrInBerlin = (jahr: number) => new Date(Date.UTC(jahr - 1, 11, 31, 23));

export function dokumentImJahrBedingung(jahr: number): Prisma.DokumentWhereInput {
  const ab = new Date(Date.UTC(jahr, 0, 1));
  const vor = new Date(Date.UTC(jahr + 1, 0, 1));
  return {
    OR: [
      { abrechnung: { jahr } },
      {
        abrechnungId: null,
        OR: [
          { datum: { gte: ab, lt: vor } },
          // Ohne Belegdatum: Jahr der frühesten Buchung, sonst des Hochladens.
          { datum: null, buchungen: { some: { datum: { gte: ab, lt: vor } }, none: { datum: { lt: ab } } } },
          { datum: null, buchungen: { none: {} }, erstelltAm: { gte: neujahrInBerlin(jahr), lt: neujahrInBerlin(jahr + 1) } },
        ],
      },
    ],
  };
}
