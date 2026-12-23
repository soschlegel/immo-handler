// Registry der Erkenner (Paket „konto“). Reine Funktionen, keine KI. Die Erkenner laufen in fester Reihenfolge;
// der erste, der etwas erkennt, liefert den Vorschlag. Was keiner erkennt, ist „unbekannt“.
//
// Reihenfolge (spezifisch vor allgemein): Kaution (Stichwort) → Nebenkostenabrechnung (Stichwort + Jahr, ohne
// „Miete“) → Darlehensrate → gemerkte Aufteilung (Paket „aufteilen“: Gegenkonto, ggf. Schlüssel) → Sonderumlage → Abrechnungsergebnis der Hausverwaltung → Hausgeld → Grundsteuer →
// Mietzahlung (IBAN bzw. Name/Warmmiete; auch kombinierte Zahlung) → Bankzinsen → unbekannt.
// Paket „konto3“: vor der Grundsteuer die gemeinsame Grundsteuer-Lastschrift (`./gemeinsam.ts`); ist sie mehrdeutig,
// bekommt der Vorschlag des nächsten Erkenners den Hinweis „mehrere Aufteilungen möglich“.

import type { ErkennUmsatz, Grund, Kontext, Vorschlag, VorschlagArt } from "../typen";
import { erkenneAufteilung } from "./aufteilung";
import { pruefeGemeinsameLastschrift } from "./gemeinsam";
import { erkenneMiete, erkenneNkAbrechnung } from "./miete";
import { erkenneBankzins, erkenneDarlehen, erkenneGrundsteuer, erkenneKaution } from "./sonstige";
import { erkenneHausgeld, erkenneSonderumlage, erkenneWegErgebnis } from "./weg";

export interface Erkenner {
  art: VorschlagArt;
  erkenne: (u: ErkennUmsatz, ctx: Kontext) => Vorschlag | null;
  /** Paket „konto3“: Platz der gemeinsamen Grundsteuer-Lastschrift */
  gemeinsam?: true;
}

export const ERKENNER: readonly Erkenner[] = [
  { art: "KAUTION", erkenne: erkenneKaution },
  { art: "NK_ABRECHNUNG", erkenne: erkenneNkAbrechnung },
  { art: "DARLEHEN", erkenne: erkenneDarlehen },
  { art: "AUFTEILUNG", erkenne: erkenneAufteilung },
  { art: "SONDERUMLAGE", erkenne: erkenneSonderumlage },
  { art: "WEG_ERGEBNIS", erkenne: erkenneWegErgebnis },
  { art: "HAUSGELD", erkenne: erkenneHausgeld },
  { art: "AUFTEILUNG", erkenne: () => null, gemeinsam: true },
  { art: "GRUNDSTEUER", erkenne: erkenneGrundsteuer },
  { art: "MIETE", erkenne: erkenneMiete },
  { art: "OHNE_BEZUG", erkenne: (u) => erkenneBankzins(u) },
];

/** Vorschlag für einen Umsatz (siehe Dateikopf). */
export function erkenne(u: ErkennUmsatz, ctx: Kontext): Vorschlag {
  let hinweis: Grund | null = null;
  const mit = (v: Vorschlag): Vorschlag => (hinweis ? { ...v, gruende: [...v.gruende, hinweis] } : v);
  for (const e of ERKENNER) {
    if (e.gemeinsam) {
      const g = pruefeGemeinsameLastschrift(u, ctx);
      if (g && "vorschlag" in g) return g.vorschlag;
      if (g) hinweis = g.mehrdeutig;
      continue;
    }
    const v = e.erkenne(u, ctx);
    if (v) return mit(v);
  }
  return mit({ art: "UNBEKANNT", sicher: false, ziel: {}, gruende: [{ code: "kein_treffer" }] });
}
