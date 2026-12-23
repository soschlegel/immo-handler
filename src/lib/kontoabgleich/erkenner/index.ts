// Registry der Erkenner (Paket „konto“). Reine Funktionen, keine KI. Die Erkenner laufen in fester Reihenfolge;
// der erste, der etwas erkennt, liefert den Vorschlag. Was keiner erkennt, ist „unbekannt“.
//
// Reihenfolge (spezifisch vor allgemein): Kaution (Stichwort) → Nebenkostenabrechnung (Stichwort + Jahr, ohne
// „Miete“) → Darlehensrate → gemerkte Aufteilung (Paket „aufteilen“: Gegenkonto, ggf. Schlüssel) → Sonderumlage → Abrechnungsergebnis der Hausverwaltung → Hausgeld → Grundsteuer →
// Mietzahlung (IBAN bzw. Name/Warmmiete; auch kombinierte Zahlung) → Bankzinsen → unbekannt.

import type { ErkennUmsatz, Kontext, Vorschlag, VorschlagArt } from "../typen";
import { erkenneAufteilung } from "./aufteilung";
import { erkenneMiete, erkenneNkAbrechnung } from "./miete";
import { erkenneBankzins, erkenneDarlehen, erkenneGrundsteuer, erkenneKaution } from "./sonstige";
import { erkenneHausgeld, erkenneSonderumlage, erkenneWegErgebnis } from "./weg";

export interface Erkenner {
  art: VorschlagArt;
  erkenne: (u: ErkennUmsatz, ctx: Kontext) => Vorschlag | null;
}

export const ERKENNER: readonly Erkenner[] = [
  { art: "KAUTION", erkenne: erkenneKaution },
  { art: "NK_ABRECHNUNG", erkenne: erkenneNkAbrechnung },
  { art: "DARLEHEN", erkenne: erkenneDarlehen },
  { art: "AUFTEILUNG", erkenne: erkenneAufteilung },
  { art: "SONDERUMLAGE", erkenne: erkenneSonderumlage },
  { art: "WEG_ERGEBNIS", erkenne: erkenneWegErgebnis },
  { art: "HAUSGELD", erkenne: erkenneHausgeld },
  { art: "GRUNDSTEUER", erkenne: erkenneGrundsteuer },
  { art: "MIETE", erkenne: erkenneMiete },
  { art: "OHNE_BEZUG", erkenne: (u) => erkenneBankzins(u) },
];

/** Vorschlag für einen Umsatz (siehe Dateikopf). */
export function erkenne(u: ErkennUmsatz, ctx: Kontext): Vorschlag {
  for (const e of ERKENNER) {
    const v = e.erkenne(u, ctx);
    if (v) return v;
  }
  return { art: "UNBEKANNT", sicher: false, ziel: {}, gruende: [{ code: "kein_treffer" }] };
}
