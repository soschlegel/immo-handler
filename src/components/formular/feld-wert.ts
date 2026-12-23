"use client";

// Aktueller Wert eines anderen Felds im selben Formular (für Zusatz-Felder, die von einem Feld abhängen, z. B. die
// Rückfrage „Mietkonto führen ab“ vom Beginn). Der Ref kommt an ein Element innerhalb des Formulars; gelesen wird
// beim Einhängen und bei jedem „input“/„change“ im Formular.

import { useEffect, useRef, useState } from "react";

export function useFeldWert<T extends HTMLElement = HTMLDivElement>(name: string) {
  const ref = useRef<T>(null);
  const [wert, setWert] = useState("");
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const lies = () => {
      const feld = form.elements.namedItem(name);
      setWert(feld && "value" in feld ? String(feld.value ?? "") : "");
    };
    lies();
    const beiAenderung = (e: Event) => {
      if ((e.target as HTMLInputElement | null)?.name === name) lies();
    };
    form.addEventListener("input", beiAenderung);
    form.addEventListener("change", beiAenderung);
    return () => {
      form.removeEventListener("input", beiAenderung);
      form.removeEventListener("change", beiAenderung);
    };
  }, [name]);
  return [ref, wert] as const;
}
