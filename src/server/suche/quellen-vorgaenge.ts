// Quellen „Aufgaben“ und „Verträge“ der Suche (kleine Tabellen: Volltext oder Teilwort, ohne eigenen Index).
// Erledigte Aufgaben werden gefunden, aber nach den offenen eingereiht. Rechte prüft der Dienst `suche`.

import { Prisma } from "@/generated/prisma/client";
import { STATUS_BEZEICHNUNG, type AufgabenStatus } from "@/lib/aufgaben";
import { formatiereDatum } from "@/lib/datum";
import { VERTRAEGE_TITEL, VERTRAGS_KATEGORIE_BEZEICHNUNG, type VertragsKategorie } from "@/lib/vertraege";
import type { OrtVerweis } from "./orte";
import { imBereichUndSicht, type SuchQuelle } from "./quellen";
import { auszug, einfacheAbfrage, inListe } from "./volltext";

const raw = Prisma.raw;

/** Filter der Listen /aufgaben und /vertraege („wohnung:id“ bzw. „wohnobjekt:id“). */
function ortFilter(z: { wohnobjektId: string | null; wohnungId: string | null }): string | null {
  return z.wohnungId ? `wohnung:${z.wohnungId}` : z.wohnobjektId ? `wohnobjekt:${z.wohnobjektId}` : null;
}

export const aufgaben: SuchQuelle = {
  name: "aufgaben",
  bezeichnung: "Aufgaben",
  async suche(k) {
    const imBereich = imBereichUndSicht(
      k,
      (b) => Prisma.sql`AND (${inListe(raw(`a."wohnobjektId"`), b.wohnobjekte)} OR ${inListe(raw(`a."wohnungId"`), b.wohnungen)}
          OR ${inListe(raw(`a."mietverhaeltnisId"`), b.mietverhaeltnisse)})`,
    );
    const zeilen = await einfacheAbfrage<{
      titel: string;
      status: AufgabenStatus;
      faelligAm: Date | null;
      kategorie: string | null;
      wohnobjektId: string | null;
      wohnungId: string | null;
      mietverhaeltnisId: string | null;
      auszug: string | null;
    }>(k, `concat_ws(' ', a.titel, a.beschreibung, a.kategorie)`, "a.titel", (bedingung, rang) => Prisma.sql`
      SELECT a.id, a.titel, a.status::text AS status, a."faelligAm", a.kategorie, a."wohnobjektId", a."wohnungId",
        a."mietverhaeltnisId", a."geaendertAm" AS datum, ${rang} AS rang,
        ${auszug(Prisma.sql`coalesce(a.beschreibung, '')`, k.text)} AS auszug
      FROM "Aufgabe" a WHERE ${bedingung} ${imBereich}
      ORDER BY (a.status = 'ERLEDIGT'), rang DESC, datum DESC, a.id LIMIT ${k.zeilen}`);
    return zeilen.map((z) => {
      const ort: OrtVerweis | null = z.mietverhaeltnisId
        ? { art: "mietverhaeltnis", id: z.mietverhaeltnisId }
        : z.wohnungId
          ? { art: "wohnung", id: z.wohnungId }
          : z.wohnobjektId
            ? { art: "wohnobjekt", id: z.wohnobjektId }
            : null;
      const erledigt = z.status === "ERLEDIGT";
      const p = new URLSearchParams();
      if (erledigt) p.set("status", "ERLEDIGT");
      const filter = ortFilter(z);
      if (filter) p.set("ort", filter);
      return {
        id: z.id,
        titel: z.titel,
        untertitel: [STATUS_BEZEICHNUNG[z.status] ?? z.status, z.faelligAm ? `fällig ${formatiereDatum(z.faelligAm)}` : null, z.kategorie]
          .filter(Boolean)
          .join(" · "),
        auszug: z.auszug,
        datum: z.datum,
        rang: Number(z.rang),
        ort,
        link: `/aufgaben${p.size ? `?${p.toString()}` : ""}`,
        nachrangig: erledigt,
      };
    });
  },
};

export const vertraege: SuchQuelle = {
  name: "vertraege",
  bezeichnung: VERTRAEGE_TITEL,
  async suche(k) {
    const imBereich = imBereichUndSicht(
      k,
      (b) => Prisma.sql`AND (${inListe(raw(`v."wohnobjektId"`), b.wohnobjekte)} OR ${inListe(raw(`v."wohnungId"`), b.wohnungen)})`,
    );
    const zeilen = await einfacheAbfrage<{
      name: string;
      kategorie: VertragsKategorie;
      anbieter: string | null;
      wohnobjektId: string | null;
      wohnungId: string | null;
      auszug: string | null;
    }>(k, `concat_ws(' ', v.name, v.anbieter, v.vertragsnummer, v.notiz)`, "v.name", (bedingung, rang) => Prisma.sql`
      SELECT v.id, v.name, v.kategorie::text AS kategorie, v.anbieter, v."wohnobjektId", v."wohnungId",
        v."geaendertAm" AS datum, ${rang} AS rang, ${auszug(Prisma.sql`coalesce(v.notiz, '')`, k.text)} AS auszug
      FROM "Vertrag" v WHERE ${bedingung} ${imBereich}
      ORDER BY rang DESC, datum DESC, v.id LIMIT ${k.zeilen}`);
    return zeilen.map((z) => {
      const ort: OrtVerweis | null = z.wohnungId ? { art: "wohnung", id: z.wohnungId } : z.wohnobjektId ? { art: "wohnobjekt", id: z.wohnobjektId } : null;
      const p = new URLSearchParams({ kategorie: z.kategorie, ort: ortFilter(z) ?? "ohne" });
      return {
        id: z.id,
        titel: z.name,
        untertitel: [VERTRAGS_KATEGORIE_BEZEICHNUNG[z.kategorie] ?? z.kategorie, z.anbieter].filter(Boolean).join(" · "),
        auszug: z.auszug,
        datum: z.datum,
        rang: Number(z.rang),
        ort,
        link: `/vertraege?${p.toString()}`,
      };
    });
  },
};
