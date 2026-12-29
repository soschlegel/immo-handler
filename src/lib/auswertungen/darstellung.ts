// Darstellung einer Auswertung (Paket „auswertungen“): aus den Daten eine Folge von Bausteinen – Kennzahlen, Grafik mit Tabelle, Tabelle,
// Text. Seite und PDF setzen genau diese Bausteine; so stehen in beiden dieselben Zahlen und Sätze. Reine Funktionen.

import { fehltText, type Darstellung } from "./darstellung-bausteine";
import { ausgaben, ueberschuss } from "./darstellung-geld";
import { darlehen, steuer } from "./darstellung-steuer";
import type { Auswertung } from "./typen";
import { THEMA_TITEL } from "./wahl";

export * from "./darstellung-bausteine";

export function stelleDar(a: Auswertung): Darstellung {
  const d = a.daten;
  const teil = d.thema === "ueberschuss" ? ueberschuss(d, a) : d.thema === "ausgaben" ? ausgaben(d, a) : d.thema === "steuer" ? steuer(d, a) : darlehen(d, a);
  return { titel: THEMA_TITEL[d.thema], ...teil };
}

/** Fehlendes aller Kennzahlkarten für die Seite und das PDF, je Grund einmal */
export function fehlendes(d: Darstellung): string[] {
  const karten = d.bausteine.flatMap((b) => (b.art === "kennzahlen" ? b.eintraege : []));
  return karten.flatMap((k) => (k.fehlt?.length ? [`${k.titel}: ${fehltText(k.fehlt)}`] : []));
}
