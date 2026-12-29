// Welche Aktionen im Seitenkopf sichtbar sind und welche hinter „Weitere Aktionen“ stehen (Paket „verdichten“).
//
// Die Regel gilt für alle Seiten. Umgesetzt ist sie in src/app/globals.css („Aktionen im Seitenkopf“), damit schon der erste Aufbau der
// Seite stimmt; diese Funktion beschreibt dieselbe Regel, der Browser-Schritt „Seitenkopf am Handy“ vergleicht beides.
//
// - Handy (unter 40 rem): genau eine Aktion. Zuerst die hervorgehobene (passt zum Stand, src/lib/hervorhebung.ts), sonst die bevorzugte der
//   Seite, sonst „Bearbeiten“, sonst die erste. „Löschen“ steht nie frei, auch wenn es die einzige Aktion ist.
// - Breiter: die ersten vier, dazu jede hervorgehobene und die bevorzugte; „Löschen“ steht abgesetzt und unauffällig am Ende.
//
// Bevorzugt (Paket „feinschliff“): Ist „Bearbeiten“ auf einer Seite nicht das Naheliegende, nennt sie eine andere Aktion – `kopfAktion="bevorzugt"`
// am `FormularDialog`, höchstens eine je Seite. Beispiel: am Interessenten „Stand und Notiz“. Farblich hervorgehoben wird sie dadurch nicht.

export type AktionsArt = "hervorgehoben" | "bevorzugt" | "bearbeiten" | "loeschen" | "sonst";

/** So viele Aktionen (ohne „Löschen“) stehen am Rechner nebeneinander. */
export const SICHTBAR_BREIT = 4;

/** Stellen der sichtbaren Aktionen in der Reihenfolge der Seite. */
export function sichtbareAktionen(arten: readonly AktionsArt[], schmal: boolean): number[] {
  if (schmal) {
    for (const art of ["hervorgehoben", "bevorzugt", "bearbeiten", "sonst"] as const) {
      const i = arten.indexOf(art);
      if (i >= 0) return [i];
    }
    return [];
  }
  let nr = 0;
  return arten.flatMap((art, i) => (art === "loeschen" || nr++ < SICHTBAR_BREIT || art === "hervorgehoben" || art === "bevorzugt" ? [i] : []));
}

/** Reihenfolge im Menü: wie auf der Seite, was löscht zuletzt. */
export function menueReihenfolge<T extends { loeschen: boolean }>(eintraege: readonly T[]): T[] {
  return [...eintraege.filter((e) => !e.loeschen), ...eintraege.filter((e) => e.loeschen)];
}
