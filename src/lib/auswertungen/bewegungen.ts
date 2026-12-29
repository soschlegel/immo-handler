// Buchungen zählen (Paket „auswertungen“): vom vollen Betrag über die Selbstnutzung zum Anteil des Eigentümers – je Buchung in ganzen
// Cent und in derselben Reihenfolge wie Steuer-Report und Report je Eigentümer. Reine Funktion.
//
// Regeln:
// 1. Jahr = Jahr der Zahlung (Datum der Buchung), alle Buchungen, auch nicht steuerrelevante – dieselbe Sicht wie die Buchungsliste.
// 2. Ausgaben zählen bei Selbstnutzung nur anteilig (`selbstAnteile`, Regeln 4 und 6 des Steuer-Reports), Einnahmen voll. Der Rest
//    steht als `entfallenCent` daneben: gezählt + entfallen = Summe der Buchungsliste.
// 3. Danach der Anteil des gewählten Eigentümers (`centFuer`), ebenfalls je Buchung.
// 4. Buchungen am Wohnobjekt mit genau einer Einheit gehören zu dieser Einheit; bei mehreren stehen sie als eigener Ort „am Objekt“.
//    Ist eine einzelne Einheit gewählt, fehlen sie dort (sie werden nie aufgeteilt).

import { selbstAnteile } from "@/lib/steuer/selbst-anteile";
import type { Bewegung, Rahmen } from "./typen";

export interface Gezaehlt extends Bewegung {
  /** Einheit bzw. Wohnobjekt, dem der Betrag zugerechnet ist (Regel 4) */
  ortArt: "wohnung" | "wohnobjekt";
  ortId: string;
  /** je Buchung gezählt */
  jeBuchungCent: number;
  /** jeBuchungCent × anzahl */
  cent: number;
  entfallenCent: number;
}

export function zaehleBewegungen(bewegungen: readonly Bewegung[], r: Rahmen, o: { selbstnutzung: "abziehen" | "mitzaehlen" }): Gezaehlt[] {
  const jeJahr = new Map<number, ReturnType<typeof selbstAnteile>>();
  const anteile = (jahr: number) => {
    let a = jeJahr.get(jahr);
    if (!a) jeJahr.set(jahr, (a = selbstAnteile(r.einheiten, r.objekte, jahr)));
    return a;
  };
  const ergebnis: Gezaehlt[] = [];
  for (const b of bewegungen) {
    const a = anteile(b.jahr);
    const einheit = a.einheitVon(b);
    if (einheit ? !r.gewaehlteEinheiten.has(einheit) : !r.gewaehlteObjekte.has(b.wohnobjektId as string)) continue;
    const gezaehlt = b.art === "AUSGABE" && o.selbstnutzung === "abziehen" ? a.anteilig(b.betragCent, b).cent : b.betragCent;
    const jeBuchungCent = r.teil(gezaehlt, b);
    ergebnis.push({
      ...b,
      ortArt: einheit ? "wohnung" : "wohnobjekt",
      ortId: einheit ?? (b.wohnobjektId as string),
      jeBuchungCent,
      cent: jeBuchungCent * b.anzahl,
      entfallenCent: (r.teil(b.betragCent, b) - jeBuchungCent) * b.anzahl,
    });
  }
  return ergebnis;
}

export const summe = <T,>(liste: readonly T[], wert: (x: T) => number) => liste.reduce((s, x) => s + wert(x), 0);
