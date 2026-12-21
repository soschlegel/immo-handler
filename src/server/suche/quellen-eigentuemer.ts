// Quelle „Eigentümer“ der Suche (Paket „eigentuemer“): Name und Anschrift – nie Steuer-ID, IBAN oder Notiz.
// Eigentümer haben keinen Ort; mit einem Ort-Filter liefert die Quelle nichts. Rechte prüft der Dienst `suche`.

import { Prisma } from "@/generated/prisma/client";
import type { SuchQuelle } from "./quellen";
import { einfacheAbfrage, inListe } from "./volltext";

export const eigentuemer: SuchQuelle = {
  name: "eigentuemer",
  bezeichnung: "Eigentümer",
  async suche(k) {
    if (k.bereich) return [];
    // Eingeschränkte Sicht (Paket „zugang“): nur Eigentümer, für die die Person handelt (Anschrift steht im Treffer).
    const imSicht = k.sicht ? Prisma.sql`AND ${inListe(Prisma.raw("e.id"), k.sicht.eigentuemer)}` : Prisma.empty;
    const zeilen = await einfacheAbfrage<{ name: string; anschrift: string }>(
      k,
      `concat_ws(' ', e.name, e.anschrift)`,
      "e.name",
      (bedingung, rang) => Prisma.sql`
      SELECT e.id, e.name, e.anschrift, e."geaendertAm" AS datum, ${rang} AS rang
      FROM "Eigentuemer" e WHERE ${bedingung} ${imSicht}
      ORDER BY rang DESC, datum DESC, e.id LIMIT ${k.zeilen}`,
    );
    return zeilen.map((z) => ({
      id: z.id,
      titel: z.name,
      untertitel: z.anschrift.replace(/\s*\n\s*/g, ", "),
      auszug: null,
      datum: z.datum,
      rang: Number(z.rang),
      ort: null,
      link: `/eigentuemer/${z.id}`,
    }));
  },
};
