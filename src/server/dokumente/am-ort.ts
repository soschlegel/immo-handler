// Welche Dokumente zu einem Ort gehören: eine Bedingung für die Liste (`listeDokumente`) und die Zahl am Reiter.

import type { Prisma } from "@/generated/prisma/client";
import { ortFelder, type Ort } from "@/lib/dokument-ort";

/** Dokumente genau am Ort; mit `mitSchreiben` an einem Mietverhältnis auch die Anschreiben seiner Nebenkostenabrechnungen. */
export function amOrtBedingung(ort: Ort, mitSchreiben = false): Prisma.DokumentWhereInput {
  if (!mitSchreiben || ort.art !== "mietverhaeltnis") return ortFelder(ort);
  return { OR: [ortFelder(ort), { abrechnungsRolle: "ANSCHREIBEN", abrechnung: { art: "NEBENKOSTEN", mietverhaeltnisId: ort.id } }] };
}
