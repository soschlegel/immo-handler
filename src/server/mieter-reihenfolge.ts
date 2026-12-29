// Reihenfolge der Mieter eines Mietverhältnisses (Paket „vertragrest“), einzige Stelle: Zusammen angelegte Mieter haben denselben Zeitpunkt; ohne
// die Id könnten sie zwischen zwei Abfragen die Plätze tauschen (Vertragskopf, Anschrift und Anrede der Schreiben, Listen).

import type { Prisma } from "@/generated/prisma/client";

export const MIETER_REIHENFOLGE: Prisma.MieterOrderByWithRelationInput[] = [{ erstelltAm: "asc" }, { id: "asc" }];
