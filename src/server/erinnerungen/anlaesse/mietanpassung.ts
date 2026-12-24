// Anlässe des Pakets „mieterhoehung“ (Vorläufe in src/lib/mieterhoehung/arten.ts):
// - „mieterhoehung-frist“: versendetes Mieterhöhungsverlangen ohne Ergebnis, ab 14 Tage vor dem Ende der Zustimmungsfrist und
//   danach, bis das Ergebnis festgehalten ist. Daten: abgelaufen (1/0).
// - „index-uebernehmen“: versendete Indexerklärung, die noch nicht übernommen ist, ab 14 Tage vor Beginn der neuen Miete.
// - „staffel“: nächste Mietstufe mit Grund „Staffelmiete“ in höchstens 30 Tagen. Daten: neue Kaltmiete.
// Bezug ist immer das Mietverhältnis; keine Namen in den Daten.

import { datumZuEingabe, plusTage } from "@/lib/datum";
import { VORLAUF_FRIST_TAGE, VORLAUF_STAFFEL_TAGE } from "@/lib/mieterhoehung/arten";
import { BESTAND_AN_MIETVERHAELTNIS } from "@/server/access/bestand";
import { anMietverhaeltnisBedingung, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import type { AnlassDefinition, Fund } from "../typen";

export const mietanpassungAnlass: AnlassDefinition = {
  anlaesse: ["mieterhoehung-frist", "index-uebernehmen", "staffel"],
  async finde({ sicht, heute }) {
    const [schreiben, staffeln] = await Promise.all([
      db.mieterhoehung.findMany({
        where: undBereich(
          {
            ...BESTAND_AN_MIETVERHAELTNIS,
            ergebnis: null,
            versendetAm: { not: null },
            OR: [{ art: "VERGLEICHSMIETE" as const, fristBis: { lte: plusTage(heute, VORLAUF_FRIST_TAGE) } }, { art: "INDEX" as const, wirksamAb: { lte: plusTage(heute, VORLAUF_FRIST_TAGE) } }],
          },
          anMietverhaeltnisBedingung(sicht),
        ),
        select: { id: true, mietverhaeltnisId: true, art: true, fristBis: true, wirksamAb: true, neuCent: true, mietverhaeltnis: { select: { ende: true } } },
      }),
      db.mietstufe.findMany({
        where: undBereich({ ...BESTAND_AN_MIETVERHAELTNIS, grund: "STAFFEL" as const, gueltigAb: { gt: heute, lte: plusTage(heute, VORLAUF_STAFFEL_TAGE) } }, anMietverhaeltnisBedingung(sicht)),
        select: { id: true, mietverhaeltnisId: true, gueltigAb: true, kaltmieteCent: true, mietverhaeltnis: { select: { ende: true } } },
      }),
    ]);
    // Endet das Mietverhältnis vor der neuen Miete, ist nichts mehr zu tun.
    const laeuft = (e: { mietverhaeltnis: { ende: Date | null } }, tag: Date) => !e.mietverhaeltnis.ende || e.mietverhaeltnis.ende.getTime() >= tag.getTime();
    const funde: Fund[] = schreiben.filter((m) => laeuft(m, m.wirksamAb)).map((m) =>
      m.art === "VERGLEICHSMIETE"
        ? { anlass: "mieterhoehung-frist", schluessel: `mieterhoehung-frist:${m.id}`, bezugId: m.mietverhaeltnisId, datum: m.fristBis!, daten: { abgelaufen: m.fristBis!.getTime() < heute.getTime() ? 1 : 0 } }
        : { anlass: "index-uebernehmen", schluessel: `index-uebernehmen:${m.id}`, bezugId: m.mietverhaeltnisId, datum: m.wirksamAb, daten: { neuCent: m.neuCent } },
    );
    for (const s of staffeln.filter((x) => laeuft(x, x.gueltigAb))) funde.push({ anlass: "staffel", schluessel: `staffel:${s.id}:${datumZuEingabe(s.gueltigAb)}`, bezugId: s.mietverhaeltnisId, datum: s.gueltigAb, daten: { neuCent: s.kaltmieteCent } });
    return { funde };
  },
};
