"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useWaechter } from "@/components/formular/ungespeichert";
import { MV_SEITE } from "@/lib/mietverhaeltnis-reiter";
import { OBJEKT_SEITE } from "@/lib/objekt-reiter";

const ZIEL = {
  wohnobjekt: (id: string, anker: string) => {
    const a = OBJEKT_SEITE.abschnittZuAnker(anker);
    return a && OBJEKT_SEITE.abschnittHref(id, a);
  },
  mietverhaeltnis: (id: string, anker: string) => {
    const a = MV_SEITE.abschnittZuAnker(anker);
    return a && MV_SEITE.abschnittHref(id, a);
  },
};

/**
 * Alte Adressen mit Anker (Pakete „objektseite“, „mietreiter“): Früher stand alles auf einer Seite, z. B. `#wohnungen-titel` oder
 * `#mietkonto-titel`. Den Anker kennt nur der Browser; auf der Übersicht führt er deshalb hier zum neuen Reiter. Ohne Umzug passiert nichts.
 */
export function AlterAnker({ seite, id }: { seite: keyof typeof ZIEL; id: string }) {
  const router = useRouter();
  const waechter = useWaechter();
  useEffect(() => {
    const ziel = ZIEL[seite](id, window.location.hash);
    if (ziel) waechter.frage(() => router.replace(ziel));
    // Nur beim Öffnen der Seite.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
