// Anlässe des Pakets „schaeden“ (Regeln in src/lib/schaeden/):
// - Schalter „Schadensmeldung eines Mieters“: „schaden-meldung“ (aus dem Mieterbereich, solange der Status „gemeldet“ ist), statt
//   dessen „schaden-notfallmeldung“, wenn der Mieter sie als Notfall gemeldet hat (durchbricht die Ruhezeit; ordnet die
//   Verwaltung anders ein, bleibt es dieser Hinweis – sonst entstünde ein zweiter), und „schaden-ergaenzung“ (der jüngste
//   Eintrag im Verlauf eines offenen Schadens stammt vom Mieter und seitdem sind weder Handwerker noch Termin eingetragen).
// - Schalter „Offene Schäden“: „schaden-notfall“ (offener Notfall) und „schaden-stillstand“ (offen, seit 14 Tagen ohne Bewegung).
// Je Schaden entsteht höchstens ein Hinweis, in dieser Reihenfolge: Meldung, Ergänzung, Stillstand. Ist ein Schalter aus, rückt der
// nächste Anlass nach. Ein offener Notfall steht immer dabei, auch neben Meldung oder Ergänzung (Paket „nacharbeit7“); nur die
// Notfallmeldung des Mieters sagt schon dasselbe und ersetzt ihn. Beide teilen bei einem vom Mieter gemeldeten Notfall den
// Schlüssel: Wechselt der Status, wird derselbe Hinweis nachgeführt (keine zweite Mitteilung am selben Tag). Beide wiederholen sich
// täglich, solange niemand reagiert hat (`notfallWartet`). Bezug ist der Schaden; Texte des Mieters stehen nie in den Daten.

import { OHNE_BEWEGUNG_TAGE } from "@/lib/schaeden/arten";
import { notfallWartet } from "@/lib/schaeden/regeln";
import { heute as tagVon, plusTage, TAG_MS } from "@/lib/datum";
import { BESTAND_OBJEKT_ODER_WOHNUNG } from "@/server/access/bestand";
import { objektOderWohnungBedingung, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import { OFFENER_SCHADEN } from "@/server/dienste/schaeden-filter";
import type { AnlassDefinition, Fund, Kontext } from "../typen";

const notfallSchluessel = (x: { id: string; notfallGemeldet: boolean }) => `${x.notfallGemeldet ? "schaden-notfallmeldung" : "schaden-notfall"}:${x.id}`;
const notfall = (d: string) => ({ notfall: d === "NOTFALL" ? 1 : 0 });

/** Hinweise aus Meldungen und Ergänzungen der Mieter. */
async function vomMieter({ sicht }: Kontext): Promise<Fund[]> {
  const liste = await db.schaden.findMany({
    where: undBereich({ AND: [{ ...BESTAND_OBJEKT_ODER_WOHNUNG, gemeldetVon: "MIETERBEREICH" as const }, OFFENER_SCHADEN] }, objektOderWohnungBedingung(sicht)),
    select: {
      id: true,
      status: true,
      dringlichkeit: true,
      gemeldetAm: true,
      notfallGemeldet: true,
      vorgangAm: true,
      beauftragtAm: true,
      terminAm: true,
      verlauf: { select: { id: true, nachStatus: true, ergaenzung: true, fotos: true, erstelltAm: true }, orderBy: [{ erstelltAm: "desc" }, { id: "desc" }], take: 1 },
    },
  });
  return liste.flatMap((x): Fund[] => {
    if (x.status === "GEMELDET") {
      const gemeinsam = { bezugId: x.id, datum: x.gemeldetAm, daten: notfall(x.dringlichkeit) };
      return x.notfallGemeldet
        ? [{ ...gemeinsam, anlass: "schaden-notfallmeldung", schluessel: notfallSchluessel(x), wiederholen: notfallWartet(x) }]
        : [{ ...gemeinsam, anlass: "schaden-meldung", schluessel: `schaden-meldung:${x.id}` }];
    }
    const v = x.verlauf[0];
    if (!v || v.nachStatus !== null || (v.ergaenzung === null && v.fotos === 0)) return [];
    if (x.vorgangAm && x.vorgangAm.getTime() >= v.erstelltAm.getTime()) return [];
    return [{ anlass: "schaden-ergaenzung", schluessel: `schaden-ergaenzung:${v.id}`, kette: `schaden-ergaenzung:${x.id}`, bezugId: x.id, datum: tagVon(v.erstelltAm), daten: notfall(x.dringlichkeit) }];
  });
}

export const schadensmeldungAnlass: AnlassDefinition = {
  anlaesse: ["schaden-meldung", "schaden-notfallmeldung", "schaden-ergaenzung"],
  finde: async (k) => ({ funde: await vomMieter(k) }),
};

export const schaedenAnlass: AnlassDefinition = {
  anlaesse: ["schaden-notfall", "schaden-stillstand"],
  async finde(k) {
    const grenze = new Date(k.jetzt.getTime() - OHNE_BEWEGUNG_TAGE * TAG_MS);
    const [liste, gemeldet] = await Promise.all([
      db.schaden.findMany({
        where: undBereich({ AND: [BESTAND_OBJEKT_ODER_WOHNUNG, OFFENER_SCHADEN, { OR: [{ dringlichkeit: "NOTFALL" as const }, { bewegtAm: { lte: grenze } }] }] }, objektOderWohnungBedingung(k.sicht)),
        select: { id: true, status: true, dringlichkeit: true, notfallGemeldet: true, gemeldetAm: true, bewegtAm: true, beauftragtAm: true, terminAm: true },
      }),
      k.einstellungen.anlaesse.schadensmeldung ? vomMieter(k) : [],
    ]);
    const schon = new Set(gemeldet.map((f) => f.bezugId));
    const alsNotfallGemeldet = new Set(gemeldet.filter((f) => f.anlass === "schaden-notfallmeldung").map((f) => f.bezugId));
    return {
      funde: liste
        .filter((x) => !(x.dringlichkeit === "NOTFALL" ? alsNotfallGemeldet : schon).has(x.id))
        .map((x): Fund => {
          if (x.dringlichkeit === "NOTFALL") return { anlass: "schaden-notfall", schluessel: notfallSchluessel(x), bezugId: x.id, datum: x.gemeldetAm, daten: notfall(x.dringlichkeit), wiederholen: notfallWartet(x) };
          const seit = tagVon(x.bewegtAm);
          return { anlass: "schaden-stillstand", schluessel: `schaden-stillstand:${x.id}:${seit.toISOString().slice(0, 10)}`, kette: `schaden-stillstand:${x.id}`, bezugId: x.id, datum: plusTage(seit, OHNE_BEWEGUNG_TAGE) };
        }),
    };
  },
};
