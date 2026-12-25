// Anlässe des Pakets „interessenten“ (Regeln in src/lib/interessenten/), Schalter „Interessenten“:
// - „interessent-angaben“: Über einen Link sind Angaben oder Nachweise eingegangen, die noch niemand geprüft hat. Je Interessent und
//   Prüfstand ein Hinweis: Speichert die Person mehrmals, bleibt es bei einem; nach dem Prüfen meldet sich der nächste Eingang neu.
// - „interessent-loeschen“: Eine Frist zum Löschen ist erreicht (Absage, Vertragsschluss) oder ein offener Vorgang liegt seit sechs
//   Monaten. Der Hinweis bleibt und wiederholt sich täglich (`TAEGLICH_WIEDERHOLT`), bis gelöscht oder die Frist geändert ist.
// - „interessent-link-gesperrt“: Ein persönlicher Link ist nach zu vielen falschen PINs gesperrt; bis entsperrt, mit neuer PIN oder ungültig.
// - „interessent-link-ablauf“: Ein Link läuft in höchstens zwei Tagen ab, ohne dass etwas eingegangen ist; einmal je Link.
// In den Daten stehen nie Namen oder Texte der Interessenten.

import type { Prisma } from "@/generated/prisma/client";
import { heute as tagVon, TAG_MS } from "@/lib/datum";
import { LINK_BALD_TAGE } from "@/lib/interessenten/arten";
import { loeschVormerkung } from "@/lib/interessenten/regeln";
import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { anWohnungBedingung, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import { gueltigerLink } from "@/server/dienste/interessenten-filter";
import type { AnlassDefinition, Fund } from "../typen";

export const interessentenAnlass: AnlassDefinition = {
  anlaesse: ["interessent-angaben", "interessent-loeschen", "interessent-link-gesperrt", "interessent-link-ablauf"],
  async finde(k) {
    const liste = await db.interessent.findMany({
      where: undBereich<Prisma.InteressentWhereInput>({ ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(k.sicht)),
      select: { id: true, stand: true, standSeit: true, angabenNeuAm: true, geprueftAm: true, loeschenAb: true, pruefdatenLoeschenAb: true, pruefdatenGeloeschtAm: true },
    });
    const links = await db.interessentLink.findMany({
      where: undBereich<Prisma.InteressentLinkWhereInput>(
        { AND: [BESTAND_AN_WOHNUNG, gueltigerLink(k.jetzt), { OR: [{ pinGesperrtAm: { not: null } }, { laeuftAbAm: { lte: new Date(k.jetzt.getTime() + LINK_BALD_TAGE * TAG_MS) }, angabenAm: null, interessenten: { none: {} }, unterlagen: { none: {} } }] }] },
        anWohnungBedingung(k.sicht),
      ),
      select: { id: true, laeuftAbAm: true, pinGesperrtAm: true },
    });
    const linkFunde = links.map((l): Fund =>
      l.pinGesperrtAm
        ? { anlass: "interessent-link-gesperrt", schluessel: `interessent-link-gesperrt:${l.id}:${l.pinGesperrtAm.getTime()}`, bezugId: l.id, datum: tagVon(l.pinGesperrtAm) }
        : { anlass: "interessent-link-ablauf", schluessel: `interessent-link-ablauf:${l.id}`, bezugId: l.id, datum: tagVon(l.laeuftAbAm) },
    );
    return {
      funde: linkFunde.concat(liste.flatMap((i): Fund[] => {
        const funde: Fund[] = [];
        if (i.angabenNeuAm && (!i.geprueftAm || i.geprueftAm.getTime() < i.angabenNeuAm.getTime())) {
          funde.push({ anlass: "interessent-angaben", schluessel: `interessent-angaben:${i.id}:${i.geprueftAm?.getTime() ?? 0}`, bezugId: i.id, datum: tagVon(i.angabenNeuAm) });
        }
        const l = loeschVormerkung(i);
        if (l && l.ab.getTime() <= k.heute.getTime()) {
          funde.push({ anlass: "interessent-loeschen", schluessel: `interessent-loeschen:${i.id}:${l.grund}:${l.ab.toISOString().slice(0, 10)}`, kette: `interessent-loeschen:${i.id}`, bezugId: i.id, datum: l.ab, wiederholen: true, daten: { pruefdaten: l.grund === "pruefdaten" ? 1 : 0 } });
        }
        return funde;
      })),
    };
  },
};
