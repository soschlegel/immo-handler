"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useWaechter } from "@/components/formular/ungespeichert";
import { abschnittZuAnker, objektAbschnittHref } from "@/lib/objekt-reiter";

/**
 * Alte Adressen mit Anker (Paket „objektseite“): Bis 0.2.96 stand alles auf einer Seite, z. B. `#wohnungen-titel`. Den Anker kennt
 * nur der Browser; auf der Übersicht führt er deshalb hier zum neuen Reiter. Ohne Umzug passiert nichts.
 */
export function AlterAnker({ wohnobjektId }: { wohnobjektId: string }) {
  const router = useRouter();
  const waechter = useWaechter();
  useEffect(() => {
    const abschnitt = abschnittZuAnker(window.location.hash);
    if (abschnitt) waechter.frage(() => router.replace(objektAbschnittHref(wohnobjektId, abschnitt)));
    // Nur beim Öffnen der Seite.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
