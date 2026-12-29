// Quelle „Interessenten“ der Suche (Paket „kleinkram“): Name, E-Mail und Telefon der Personen einer Neuvermietung. Rechte prüft der
// Dienst `suche`; die eingeschränkte Sicht gilt je Einheit wie in `listeInteressenten`.
//
// - Beendete (Vertrag, abgesagt, zurückgezogen) stehen nach den offenen.
// - Wessen Angaben schon gelöscht sind (`pruefdatenGeloeschtAm`), erscheint nicht: Dort steht nur noch der Name.
// - Nie durchsucht: Notizen, Eingaben der Links, Bankverbindung, Anschrift, Geburtsdatum. Namen können von Dritten stammen (Links).

import { Prisma } from "@/generated/prisma/client";
import { BEENDET, STAND_TEXT, type InteressentStand } from "@/lib/interessenten/arten";
import { imBereichUndSicht, type SuchQuelle } from "./quellen";
import { einfacheAbfrage, inListe } from "./volltext";

const raw = Prisma.raw;
const wohnung = raw(`i."wohnungId"`);

export const interessenten: SuchQuelle = {
  name: "interessenten",
  bezeichnung: "Interessenten",
  async suche(k) {
    const imBereich = imBereichUndSicht(
      k,
      (b) => Prisma.sql`AND (${inListe(wohnung, b.wohnungen)} OR ${inListe(raw(`i."mietverhaeltnisId"`), b.mietverhaeltnisse)})`,
      (s) => Prisma.sql`AND ${inListe(wohnung, s.wohnungen)}`,
    );
    const beendet = Prisma.sql`(i.stand::text = ANY(${[...BEENDET]}::text[]))`;
    const zeilen = await einfacheAbfrage<{ namen: string; emails: string | null; telefone: string | null; stand: InteressentStand; wohnungId: string }>(
      k,
      // Telefon zusätzlich nur mit Ziffern: „0341 111“ findet man auch als „0341111“
      `concat_ws(' ', p.namen, p.emails, p.telefone, p.ziffern)`,
      "p.namen",
      (bedingung, rang) => Prisma.sql`
        SELECT i.id, p.namen, p.emails, p.telefone, i.stand::text AS stand, i."wohnungId", i."geaendertAm" AS datum, ${rang} AS rang
        FROM "Interessent" i
        JOIN LATERAL (
          SELECT string_agg(btrim(concat_ws(' ', x.vorname, x.name)), ', ' ORDER BY x.reihenfolge) AS namen,
            string_agg(nullif(x.email, ''), ', ' ORDER BY x.reihenfolge) AS emails,
            string_agg(nullif(x.telefon, ''), ', ' ORDER BY x.reihenfolge) AS telefone,
            string_agg(nullif(regexp_replace(x.telefon, '[^0-9]', '', 'g'), ''), ' ' ORDER BY x.reihenfolge) AS ziffern
          FROM "InteressentPerson" x WHERE x."interessentId" = i.id
        ) p ON true
        WHERE i."pruefdatenGeloeschtAm" IS NULL AND ${bedingung} ${imBereich}
        ORDER BY ${beendet}, rang DESC, datum DESC, i.id LIMIT ${k.zeilen}`,
    );
    return zeilen.map((z) => ({
      id: z.id,
      titel: z.namen || "Interessent",
      untertitel: [STAND_TEXT[z.stand], z.emails, z.telefone].filter(Boolean).join(" · "),
      auszug: null,
      datum: z.datum,
      rang: Number(z.rang),
      ort: { art: "wohnung" as const, id: z.wohnungId },
      link: `/interessenten/${z.id}`,
      nachrangig: (BEENDET as readonly string[]).includes(z.stand),
    }));
  },
};
