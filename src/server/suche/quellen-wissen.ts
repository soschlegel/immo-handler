// Quelle „Wissen“ der Suche (Paket „wissen“): mitgelieferte Artikel und eigene Notizen. Beide sieht jede Person der Verwaltung, auch mit
// eingeschränkter Sicht; sie haben keinen Ort, mit einem Ort-Filter liefert die Quelle nichts. Die Texte der Artikel stehen nicht in der
// Datenbank: Sie gehen als Parameter mit, damit Wortformen, Rang und Auszug wie überall aus Postgres kommen.

import { WISSEN_ARTIKEL } from "@/lib/wissen/artikel";
import { WISSEN_THEMEN } from "@/lib/wissen/typ";
import { suchText } from "@/lib/wissen/text";
import { artikelHref, findeArtikel, notizHref } from "@/lib/wissen/wissen";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import type { SuchQuelle } from "./quellen";
import { auszug, einfacheAbfrage, trifft, tsquery } from "./volltext";

let texte: string | null = null;
const artikelJson = () => (texte ??= JSON.stringify(WISSEN_ARTIKEL.map((a) => ({ id: a.id, titel: a.titel, inhalt: suchText(a) }))));

export const wissen: SuchQuelle = {
  name: "wissen",
  bezeichnung: "Wissen",
  async suche(k) {
    if (k.bereich) return [];
    const ganz = Prisma.sql`concat_ws(' ', a.titel, a.inhalt)`;
    const artikel = await db.$queryRaw<{ id: string; rang: number; auszug: string | null }[]>`
      SELECT a.id, ${auszug(Prisma.sql`a.inhalt`, k.text)} AS auszug,
        ts_rank(setweight(to_tsvector('german'::regconfig, a.titel), 'A') || setweight(to_tsvector('german'::regconfig, a.inhalt), 'D'), ${tsquery(k.text)}) AS rang
      FROM jsonb_to_recordset(${artikelJson()}::jsonb) AS a(id text, titel text, inhalt text)
      WHERE ${trifft(ganz, k.text, k.woerter)}
      ORDER BY rang DESC, a.id LIMIT ${k.zeilen}`;
    const notizen = await einfacheAbfrage<{ titel: string; artikelId: string | null; auszug: string | null }>(
      k,
      `concat_ws(' ', n.titel, n.text)`,
      "n.titel",
      (bedingung, rang) => Prisma.sql`
        SELECT n.id, n.titel, n."artikelId", n."geaendertAm" AS datum, ${rang} AS rang, ${auszug(Prisma.sql`n.text`, k.text)} AS auszug
        FROM "WissenNotiz" n WHERE ${bedingung}
        ORDER BY rang DESC, datum DESC, n.id LIMIT ${k.zeilen}`,
    );
    return [
      ...artikel.map((z) => {
        const a = findeArtikel(z.id)!;
        return {
          id: a.id,
          titel: a.titel,
          untertitel: `Artikel · ${WISSEN_THEMEN.find((t) => t.id === a.thema)!.titel}`,
          auszug: z.auszug,
          datum: null,
          rang: Number(z.rang),
          ort: null,
          link: artikelHref(a.id),
        };
      }),
      ...notizen.map((z) => ({
        id: z.id,
        titel: z.titel,
        untertitel: `Eigene Notiz · ${findeArtikel(z.artikelId)?.titel ?? "Sonstiges"}`,
        auszug: z.auszug,
        datum: z.datum,
        rang: Number(z.rang),
        ort: null,
        link: notizHref(z),
      })),
    ];
  },
};
