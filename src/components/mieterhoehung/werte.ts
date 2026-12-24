// Einfache Werte für die Formulare der Mieterhöhung (Server → Client) und zurück in die Eingaben der reinen Regeln.

import { datumZuEingabe, leseDatum } from "@/lib/datum";
import type { Begruendung } from "@/lib/mieterhoehung/arten";
import type { IndexStand } from "@/lib/mieterhoehung/indexmiete";
import type { Gebiet, StufeMitGrund } from "@/lib/mieterhoehung/regeln";
import type { Spanne } from "@/lib/mietrecht/vergleichsmiete";

export interface ErhoehungsWerte {
  mietverhaeltnisId: string;
  beginn: string;
  ende: string | null;
  stufen: { ab: string; kaltmieteCent: number; nebenkostenVorauszahlungCent: number | null; grund: string }[];
  flaecheHundertstelQm: number | null;
  spanne: Spanne | null;
  quelle: string | null;
  begruendung: Begruendung | null;
  gebiet: { abgesenkt: boolean; quelle: string | null; bis: string | null };
  index: { monat: string; wertZehntel: number; basisjahr: number } | null;
  daempfungAb: string | null;
}

export function alsWerte(g: {
  mietverhaeltnisId: string;
  beginn: Date;
  ende: Date | null;
  stufen: StufeMitGrund[];
  flaecheHundertstelQm: number | null;
  spanne: Spanne | null;
  quelle: string | null;
  begruendung: Begruendung | null;
  gebiet: Gebiet;
  index: IndexStand | null;
  daempfungAb: Date | null;
}): ErhoehungsWerte {
  return {
    mietverhaeltnisId: g.mietverhaeltnisId,
    beginn: datumZuEingabe(g.beginn),
    ende: g.ende ? datumZuEingabe(g.ende) : null,
    stufen: g.stufen.map((x) => ({ ab: datumZuEingabe(x.gueltigAb), kaltmieteCent: x.kaltmieteCent, nebenkostenVorauszahlungCent: x.nebenkostenVorauszahlungCent, grund: x.grund })),
    flaecheHundertstelQm: g.flaecheHundertstelQm,
    spanne: g.spanne,
    quelle: g.quelle,
    begruendung: g.begruendung,
    gebiet: { abgesenkt: g.gebiet.abgesenkt, quelle: g.gebiet.quelle, bis: g.gebiet.bis ? datumZuEingabe(g.gebiet.bis) : null },
    index: g.index ? { monat: datumZuEingabe(g.index.monat), wertZehntel: g.index.wertZehntel, basisjahr: g.index.basisjahr } : null,
    daempfungAb: g.daempfungAb ? datumZuEingabe(g.daempfungAb) : null,
  };
}

const tag = (s: string | null) => (s ? leseDatum(s) : null);

export const stufenAus = (w: ErhoehungsWerte): StufeMitGrund[] =>
  w.stufen.map((x) => ({ gueltigAb: leseDatum(x.ab)!, kaltmieteCent: x.kaltmieteCent, nebenkostenVorauszahlungCent: x.nebenkostenVorauszahlungCent, grund: x.grund }));
export const gebietAus = (w: ErhoehungsWerte): Gebiet => ({ ...w.gebiet, bis: tag(w.gebiet.bis) });
export const indexStandAus = (w: ErhoehungsWerte): IndexStand | null => (w.index ? { ...w.index, monat: leseDatum(w.index.monat)! } : null);
export const laufzeitAus = (w: ErhoehungsWerte) => ({ beginn: leseDatum(w.beginn)!, ende: tag(w.ende) });
export const daempfungAus = (w: ErhoehungsWerte) => ({ ab: tag(w.daempfungAb), gebiet: w.gebiet.abgesenkt });
