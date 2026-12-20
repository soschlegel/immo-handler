"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { zielFuerAnker } from "@/lib/einstellungen/bereiche";

/**
 * Alte Lesezeichen der früher einen Einstellungsseite (/einstellungen#gmail …): Den Anker kennt nur der Browser,
 * deshalb lenkt diese Weiche auf der Allgemein-Seite zum neuen Bereich um – beim Laden und wenn sich nur der Anker
 * ändert. Unbekannte oder für die Rolle nicht erreichbare Anker bleiben, wo sie sind. Zeigt nichts an.
 */
export function AnkerWeiche({ verwalten }: { verwalten: boolean }) {
  const router = useRouter();
  useEffect(() => {
    const pruefen = () => {
      const ziel = zielFuerAnker(window.location.hash, verwalten, window.location.search);
      if (ziel) router.replace(ziel);
    };
    pruefen();
    window.addEventListener("hashchange", pruefen);
    return () => window.removeEventListener("hashchange", pruefen);
  }, [router, verwalten]);
  return null;
}
