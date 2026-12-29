// Restschuld eines Darlehens an einem Tag (Paket „auswertungen“). Reine Funktion; gerechnet wird Monat für Monat mit der eingetragenen
// Rate und dem eingetragenen Zinssatz, nominal wie im Kaufrechner (Monatszins = Restschuld × Zinssatz / 12, auf den Cent gerundet).
//
// Regeln:
// 1. Ist eine Restschuld mit Stichtag eingetragen, geht die Rechnung von ihr aus: spätere Monate vorwärts, frühere rückwärts (nie über
//    den Darlehensbetrag). Im Monat des Stichtags gilt der eingetragene Wert.
//    Beispiel: 100.000,00 €, 3 %, Rate 1.000,00 € → ein Monat später 99.250,00 €, einen Monat vorher 100.748,13 €.
// 2. Ohne eingetragene Restschuld ab Beginn mit dem Darlehensbetrag; die erste Rate im Folgemonat.
// 3. Vor dem Beginn und nach dem Ende des Darlehens ist die Restschuld 0.
// 4. Nach dem Ende der Zinsbindung sind Zinssatz und Rate unbekannt: kein Wert, es sei denn, die eingetragene Restschuld ist jünger.
// 5. Fehlen Angaben oder deckt die Rate die Zinsen nicht, gibt es keinen Wert, sondern das Fehlende. Sondertilgungen kennt nur, wer die
//    Restschuld nachträgt.

import { formatiereDatum } from "@/lib/datum";
import { anteil } from "@/lib/kaufrechner/rechnen";
import type { DarlehenStamm, Restschuld } from "./typen";

/** Tausendstel-Prozent im Jahr → Nenner für einen Monat (100 % × 1000 × 12) */
const NENNER = 1_200_000;
const monat = (d: Date) => d.getUTCFullYear() * 12 + d.getUTCMonth();
const fehlt = (text: string): Restschuld => ({ cent: null, art: null, fehlt: text });

type Angaben = Omit<DarlehenStamm, "id" | "bank" | "ortTitel" | "wohnungId" | "wohnobjektId">;

export function restschuldAm(d: Angaben, tag: Date): Restschuld {
  if (d.beginn && tag.getTime() < d.beginn.getTime()) return { cent: 0, art: "vorBeginn", fehlt: null };
  if (d.ende && tag.getTime() > d.ende.getTime()) return { cent: 0, art: "beendet", fehlt: null };
  const mitStand = d.restschuldCent !== null && d.restschuldStand !== null;
  if (mitStand && monat(d.restschuldStand!) === monat(tag)) return { cent: d.restschuldCent, art: "eingetragen", fehlt: null };
  if (!mitStand && !d.beginn) return fehlt("Restschuld mit Stichtag oder Beginn des Darlehens");
  if (d.rateCent === null || d.zinssatzTausendstel === null) return fehlt([d.rateCent === null && "Rate", d.zinssatzTausendstel === null && "Zinssatz"].filter(Boolean).join(" und "));
  const start = mitStand ? { cent: d.restschuldCent!, monat: monat(d.restschuldStand!) } : { cent: d.betragCent, monat: monat(d.beginn!) };
  const schritte = monat(tag) - start.monat;
  const z = d.zinssatzTausendstel;
  let rest = start.cent;
  if (schritte > 0) {
    if (d.zinsbindungBis && monat(tag) > monat(d.zinsbindungBis)) return fehlt(`Restschuld nach dem Ende der Zinsbindung am ${formatiereDatum(d.zinsbindungBis)}`);
    if (rest > 0 && d.rateCent <= anteil(rest, z, NENNER)) return fehlt("Rate, die höher ist als die Zinsen");
    for (let i = 0; i < schritte && rest > 0; i++) rest = Math.max(0, rest + anteil(rest, z, NENNER) - d.rateCent);
  } else {
    for (let i = 0; i > schritte; i--) {
      rest = anteil(rest + d.rateCent, NENNER, NENNER + z);
      if (rest < d.betragCent) continue;
      if (!d.beginn) return fehlt("Beginn des Darlehens");
      rest = d.betragCent;
      break;
    }
  }
  return { cent: rest, art: "gerechnet", fehlt: null };
}
