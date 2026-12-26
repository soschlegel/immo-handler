// Artikel des Bereichs „Wissen“. Je Artikel eine Datei in diesem Ordner und eine Zeile in dieser Liste; innerhalb eines Themas gilt
// die Reihenfolge hier. Regeln für Inhalt und Quellen: ../typ.ts, geprüft in ../wissen.test.ts.

import type { WissenArtikel } from "../typ";
import { co2Kosten } from "./co2-kosten";
import { eigentuemerwechsel } from "./eigentuemerwechsel";
import { heizkosten } from "./heizkosten";
import { indexUndStaffelmiete } from "./index-und-staffelmiete";
import { jobcenterAngemesseneMiete } from "./jobcenter-angemessene-miete";
import { jobcenterDirektzahlung } from "./jobcenter-direktzahlung";
import { jobcenterVorDemVertrag } from "./jobcenter-vor-dem-vertrag";
import { kabelUndGlasfaser } from "./kabel-und-glasfaser";
import { kaution } from "./kaution";
import { kuendigung } from "./kuendigung";
import { mieterhoehungVergleichsmiete } from "./mieterhoehung-vergleichsmiete";
import { mietpreisbremse } from "./mietpreisbremse";
import { nebenkostenAbrechnung } from "./nebenkosten-abrechnung";
import { schriftformUndLaufzeit } from "./schriftform-und-laufzeit";
import { schoenheitsreparaturen } from "./schoenheitsreparaturen";
import { sozialamt } from "./sozialamt";
import { stromAusAnlageImHaus } from "./strom-aus-anlage-im-haus";
import { umlagefaehigeKosten } from "./umlagefaehige-kosten";
import { wohngeld } from "./wohngeld";
import { zeitmietvertragUndBedingungen } from "./zeitmietvertrag-und-bedingungen";

export const WISSEN_ARTIKEL: readonly WissenArtikel[] = [
  jobcenterVorDemVertrag,
  jobcenterAngemesseneMiete,
  jobcenterDirektzahlung,
  sozialamt,
  wohngeld,
  eigentuemerwechsel,
  schriftformUndLaufzeit,
  zeitmietvertragUndBedingungen,
  schoenheitsreparaturen,
  kuendigung,
  mieterhoehungVergleichsmiete,
  indexUndStaffelmiete,
  mietpreisbremse,
  nebenkostenAbrechnung,
  umlagefaehigeKosten,
  stromAusAnlageImHaus,
  kabelUndGlasfaser,
  heizkosten,
  co2Kosten,
  kaution,
];
