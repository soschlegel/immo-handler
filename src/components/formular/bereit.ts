// Absenden erst, wenn React die Seite übernommen hat (Paket „formpost“): Vorher schickt der Browser ein Formular selbst ab, und die
// Eingaben sind weg. Formulare mit Passwort, PIN oder Code sperren ihren Absende-Knopf so lange; die Eingabetaste ist damit auch gesperrt.
// Alle anderen tragen `method="post"` und landen nach einem frühen Absenden wieder auf derselben Seite (src/proxy.ts).

import { useSyncExternalStore } from "react";
import type { FeldDefinition } from "./typen";

const ohneAbo = () => () => {};

/** Falsch im HTML vom Server, wahr, sobald die Komponente bedienbar ist (in Dialogen von Anfang an). */
export function useBereit(): boolean {
  return useSyncExternalStore(
    ohneAbo,
    () => true,
    () => false,
  );
}

/** Fragt das Formular nach einem Passwort oder einem Einmal-Code? */
export const fragtGeheimnis = (felder: readonly Pick<FeldDefinition, "typ" | "autoVervollstaendigen">[]): boolean =>
  felder.some((f) => f.typ === "passwort" || f.autoVervollstaendigen === "one-time-code");
