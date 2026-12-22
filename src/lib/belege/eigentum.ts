// Jahresmappe je Eigentümer (Paket „eigentuemer“). Reine Funktionen um `baueJahresmappe`, damit Jahreszuordnung
// (src/lib/belege/jahr.ts), Sichten und Filter unverändert gelten.
//
// Regeln (wie beim Steuer-Report je Eigentümer, src/lib/steuer-report-eigentum.ts):
// 1. Es bleiben nur Einträge an Orten, an denen der Eigentümer einen wirksamen Anteil > 0 hat: an einer Einheit deren
//    wirksame Anteile, am Wohnobjekt mit genau einer Einheit deren Anteile, sonst die Anteile des Wohnobjekts.
// 2. Einzelne Belege und Buchungen bleiben mit vollem Betrag stehen; der Anteil steht je Eintrag dabei.
// 3. Die Summen rechnen jeden Betrag mit seinem Anteil (`centFuer`, ganze Cent, Restcent nach festem Verfahren) –
//    die Summen aller Eigentümer eines Ortes ergeben centgenau die Gesamtmappe. Orte ohne Eigentümer zählen bei
//    niemandem und werden genannt.

import { anteilVon, centFuer, type Anteil } from "../eigentum";
import { baueJahresmappe } from "./mappe";
import type { Jahresmappe, MappenDaten, MappenEintrag, MappenOrt, MappenWahl } from "./typen";

export interface MappenAnteile {
  /** wirksame Anteile je Einheit */
  einheit: Map<string, Anteil[]>;
  /** Anteile für Einträge am Wohnobjekt (bei genau einer Einheit deren Anteile) */
  objekt: Map<string, Anteil[]>;
}

export function baueEigentuemerMappe(
  daten: MappenDaten,
  wahl: Omit<MappenWahl, "jahr" | "bereich">,
  eigentuemer: { id: string; name: string },
  anteile: MappenAnteile,
): Jahresmappe {
  const anteileAm = (ort: MappenOrt): Anteil[] =>
    (ort.wohnungId ? anteile.einheit.get(ort.wohnungId) : anteile.objekt.get(ort.wohnobjektId)) ?? [];
  const bp = (ort: MappenOrt) => anteilVon(anteileAm(ort), eigentuemer.id);
  const seine = <T extends { ort: MappenOrt }>(liste: T[]) => liste.filter((x) => bp(x.ort) > 0);
  const ohneEigentuemer = new Set(
    [...daten.buchungen, ...daten.abrechnungen, ...daten.dokumente].filter((x) => anteileAm(x.ort).length === 0).map((x) => x.ort.titel),
  );

  const mappe = baueJahresmappe(
    {
      ...daten,
      buchungen: seine(daten.buchungen),
      abrechnungen: seine(daten.abrechnungen),
      dokumente: seine(daten.dokumente),
      // Paket „steuer“: gerechnete Zeilen nur an Orten mit seinem Anteil (Betrag voll wie alle Einträge)
      reihen: seine(daten.reihen ?? []),
      verteilte: seine(daten.verteilte ?? []),
    },
    wahl,
    (e, cent) => centFuer(cent, anteileAm(e.ort), eigentuemer.id),
  );
  const markiere = (e: MappenEintrag): MappenEintrag =>
    e.typ === "abrechnung"
      ? { ...e, anteilBasispunkte: bp(e.ort), dokumente: e.dokumente.map((d) => ({ ...d, anteilBasispunkte: bp(d.ort) })) }
      : { ...e, anteilBasispunkte: bp(e.ort) };
  return {
    ...mappe,
    gruppen: mappe.gruppen.map((g) => ({ ...g, eintraege: g.eintraege.map(markiere) })),
    dateien: mappe.dateien.map((d) => ({ ...d, anteilBasispunkte: bp(d.ort) })),
    eigentuemer,
    ohneEigentuemer: [...ohneEigentuemer].sort((a, b) => a.localeCompare(b, "de")),
  };
}
