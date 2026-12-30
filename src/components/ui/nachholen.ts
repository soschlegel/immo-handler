"use client";

// Kennzeichen für Knöpfe, deren früher Klick (vor der Hydrierung) nachgeholt wird. Regeln: src/lib/klick-nachholen.ts.
// Nur für Knöpfe, die etwas öffnen oder aufklappen – nie für Knöpfe, die etwas schreiben, eine Datei wählen oder ein Fenster öffnen.

import { useCallback, type RefObject } from "react";
import { meldeKnopfBereit } from "@/lib/klick-nachholen";

// Das Skript setzt vor der Hydrierung `aria-busy` und `data-klick-wartet` am Knopf; der Unterschied zum Server-HTML ist gewollt.
const KENNZEICHEN = { "data-nachholen": "", suppressHydrationWarning: true } as const;

/** Für einen Knopf ohne eigene `ref`: `<button {...NACHHOLEN} …>` */
export const NACHHOLEN = { ...KENNZEICHEN, ref: meldeKnopfBereit };

/** Dasselbe für einen Knopf mit eigener `ref`. */
export function useNachholen<T extends HTMLElement>(ref: RefObject<T | null>) {
  const setze = useCallback(
    (el: T | null) => {
      ref.current = el;
      meldeKnopfBereit(el);
    },
    [ref],
  );
  return { ...KENNZEICHEN, ref: setze };
}
