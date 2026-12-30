"use client";

import { useEffect } from "react";
import { oeffneFuerDruck } from "@/lib/druck";

/** Klappt vor dem Druck alles auf und danach wieder zu (src/lib/druck.ts); was sonst für den Druck gilt, steht in globals.css („Druck“). */
export function DruckVorbereitung() {
  useEffect(() => {
    let zurueck: (() => void) | null = null;
    // Manche Browser melden `beforeprint` mehrfach (neue Vorschau): Der Stand von vor dem ersten Mal zählt.
    const vorher = () => {
      zurueck ??= oeffneFuerDruck(document);
    };
    const nachher = () => {
      zurueck?.();
      zurueck = null;
    };
    window.addEventListener("beforeprint", vorher);
    window.addEventListener("afterprint", nachher);
    return () => {
      window.removeEventListener("beforeprint", vorher);
      window.removeEventListener("afterprint", nachher);
      nachher();
    };
  }, []);
  return null;
}
