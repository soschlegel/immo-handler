// Anlässe aus Vorgängen und Fristen (Paket „erinnerungen“): Aufgaben, Kündigungstermine von Verträgen, Ende der
// Zinsbindung, Ablauf des Energieausweises, Ende befristeter Mietverhältnisse. Regeln und Fenster im Kopf von
// src/lib/erinnerungen/regeln.ts. Je Anlass und Person eine Abfrage, gefiltert über die Sicht (`sicht.ts`) und den
// Bestand (`bestand.ts`: Kaufkandidaten und verworfene Objekte nie).

import { imFenster } from "@/lib/erinnerungen/regeln";
import { plusTage } from "@/lib/datum";
import { vertragsStand } from "@/lib/vertraege";
import { BESTAND_AN_WOHNUNG, BESTAND_OBJEKT, BESTAND_OBJEKT_ODER_WOHNUNG, BESTAND_WOHNUNG } from "@/server/access/bestand";
import { anWohnungBedingung, energieausweisBedingung, objektOderWohnungBedingung, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import type { AnlassDefinition, Fund } from "../typen";

const iso = (d: Date) => d.toISOString().slice(0, 10);

export const ZINSBINDUNG_VORLAUF = 365;
export const ENERGIEAUSWEIS_VORLAUF = 90;
export const BEFRISTUNG_VORLAUF = 90;

export const aufgabenAnlass: AnlassDefinition = {
  anlaesse: ["aufgabe"],
  async finde({ sicht, heute }) {
    const liste = await db.aufgabe.findMany({
      where: undBereich({ ...BESTAND_OBJEKT_ODER_WOHNUNG, status: { not: "ERLEDIGT" as const }, faelligAm: { lte: heute } }, objektOderWohnungBedingung(sicht)),
      select: { id: true, faelligAm: true, einzugSchritt: true, auszugSchritt: true },
    });
    return {
      funde: liste.map((a): Fund => ({ anlass: "aufgabe", schluessel: `aufgabe:${a.id}:${iso(a.faelligAm!)}`, kette: `aufgabe:${a.id}`, bezugId: a.id, datum: a.faelligAm!, wiederbeleben: a.einzugSchritt !== null || a.auszugSchritt !== null })),
    };
  },
};

export const vertraegeAnlass: AnlassDefinition = {
  anlaesse: ["vertrag"],
  async finde({ sicht, heute, einstellungen }) {
    // Verträge ohne Ort (übergreifend) nur für uneingeschränkte Personen (die Sicht schließt sie sonst aus).
    const liste = await db.vertrag.findMany({
      where: undBereich({ ende: { not: null }, OR: [BESTAND_OBJEKT_ODER_WOHNUNG, { wohnobjektId: null, wohnungId: null }] }, objektOderWohnungBedingung(sicht)),
      select: { id: true, ende: true, kuendigungsfristMonate: true, verlaengerungMonate: true, sollWeiterlaufen: true, nichtKuendigenTermin: true },
    });
    // `handeln` berücksichtigt „Soll weiterlaufen“ und „Diesmal nicht kündigen“; aufgehoben kommt derselbe Hinweis zurück (`wiederbeleben`).
    const funde: Fund[] = [];
    for (const v of liste) {
      const { kuendigungBis: termin, handeln } = vertragsStand(v, heute);
      if (termin && handeln && imFenster(termin, heute, einstellungen.vertragVorlaufTage)) {
        funde.push({ anlass: "vertrag", schluessel: `vertrag:${v.id}:${iso(termin)}`, bezugId: v.id, datum: termin, wiederbeleben: true });
      }
    }
    return { funde };
  },
};

export const zinsbindungAnlass: AnlassDefinition = {
  anlaesse: ["zinsbindung"],
  async finde({ sicht, heute }) {
    const liste = await db.darlehen.findMany({
      where: undBereich({ ...BESTAND_OBJEKT_ODER_WOHNUNG, zinsbindungBis: { gte: heute, lte: plusTage(heute, ZINSBINDUNG_VORLAUF) } }, objektOderWohnungBedingung(sicht)),
      select: { id: true, zinsbindungBis: true },
    });
    return {
      funde: liste.map((d): Fund => ({ anlass: "zinsbindung", schluessel: `zinsbindung:${d.id}:${iso(d.zinsbindungBis!)}`, bezugId: d.id, datum: d.zinsbindungBis! })),
    };
  },
};

export const energieausweisAnlass: AnlassDefinition = {
  anlaesse: ["energieausweis"],
  async finde({ sicht, heute }) {
    const liste = await db.energieausweis.findMany({
      where: undBereich(
        {
          liegtVor: true,
          // ohne untere Grenze: ein abgelaufener Ausweis wird gemeldet, bis ein gültiger eingetragen ist (Entscheidung des Eigentümers)
          gueltigBis: { lte: plusTage(heute, ENERGIEAUSWEIS_VORLAUF) },
          OR: [{ wohnobjekt: BESTAND_OBJEKT }, { wohnung: BESTAND_WOHNUNG }],
        },
        energieausweisBedingung(sicht),
      ),
      select: { id: true, gueltigBis: true },
    });
    return {
      funde: liste.map((e): Fund => ({ anlass: "energieausweis", schluessel: `energieausweis:${e.id}:${iso(e.gueltigBis!)}`, bezugId: e.id, datum: e.gueltigBis! })),
    };
  },
};

export const befristungAnlass: AnlassDefinition = {
  anlaesse: ["befristung"],
  async finde({ sicht, heute }) {
    const liste = await db.mietverhaeltnis.findMany({
      where: undBereich({ ...BESTAND_AN_WOHNUNG, ende: { gte: heute, lte: plusTage(heute, BEFRISTUNG_VORLAUF) } }, anWohnungBedingung(sicht)),
      select: { id: true, ende: true },
    });
    return {
      funde: liste.map((m): Fund => ({ anlass: "befristung", schluessel: `befristung:${m.id}:${iso(m.ende!)}`, bezugId: m.id, datum: m.ende! })),
    };
  },
};
