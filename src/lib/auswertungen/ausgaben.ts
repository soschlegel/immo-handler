// Thema „Ausgaben nach Kategorie“ (Paket „auswertungen“). Reine Funktionen.
//
// Regeln:
// 1. Gezählte Ausgaben je Kategorie der Buchung und Jahr, größte zuerst; Anteil an der Summe in Basispunkten. Summe der Kategorien =
//    Ausgaben des Themas „Überschuss“. Erstattungen sind Einnahmen und mindern hier nichts.
// 2. Buchungen tragen keine Angabe, ob sie umlagefähig sind. Diese Aufteilung kommt darum aus den Posten der Hausgeldabrechnungen des
//    Jahres (nach Abrechnungsjahr, nicht nach Zahlung) und steht getrennt.
// 3. Größte Posten: nach gezähltem Betrag; ausgewählt über die zusammengefassten Buchungen, geladen werden nur diese.

import { BUCHUNGS_KATEGORIEN } from "@/lib/finanzen";
import { verhaeltnisBp } from "@/lib/kaufrechner/rechnen";
import { summe, type Gezaehlt } from "./bewegungen";
import type { AusgabenDaten, KategorieZeile } from "./typen";

export const GROESSTE_POSTEN = 10;

/** Gruppen gleicher Buchungen, aus denen die größten Posten stammen (genug für `GROESSTE_POSTEN`) */
export function groessteGruppen(gezaehlt: readonly Gezaehlt[]): Gezaehlt[] {
  const sortiert = gezaehlt.filter((b) => b.art === "AUSGABE" && b.jeBuchungCent > 0).sort((a, b) => b.jeBuchungCent - a.jeBuchungCent || b.jahr - a.jahr || (a.wohnungId ?? a.wohnobjektId ?? "").localeCompare(b.wohnungId ?? b.wohnobjektId ?? "") || a.kategorie.localeCompare(b.kategorie));
  const wahl: Gezaehlt[] = [];
  let zahl = 0;
  for (const g of sortiert) {
    if (zahl >= GROESSTE_POSTEN) break;
    wahl.push(g);
    zahl += g.anzahl;
  }
  return wahl;
}

export function rechneAusgaben(jahre: readonly number[], gezaehlt: readonly Gezaehlt[]): Omit<AusgabenDaten, "groesste" | "hausgeld"> {
  const ausgaben = gezaehlt.filter((b) => b.art === "AUSGABE");
  const gesamtCent = summe(ausgaben, (b) => b.cent);
  const kategorien: KategorieZeile[] = BUCHUNGS_KATEGORIEN.map((kategorie) => {
    const eigene = ausgaben.filter((b) => b.kategorie === kategorie);
    const cent = summe(eigene, (b) => b.cent);
    return {
      kategorie,
      cent,
      anteilBp: verhaeltnisBp(cent, gesamtCent),
      jahre: jahre.map((jahr) => ({ jahr, cent: summe(eigene, (b) => (b.jahr === jahr ? b.cent : 0)) })),
    };
  })
    .filter((k) => k.cent !== 0)
    .sort((a, b) => b.cent - a.cent);
  return {
    gesamtCent,
    selbstnutzungCent: summe(ausgaben, (b) => b.entfallenCent),
    jahre: jahre.map((jahr) => ({ jahr, cent: summe(ausgaben, (b) => (b.jahr === jahr ? b.cent : 0)) })),
    kategorien,
  };
}
