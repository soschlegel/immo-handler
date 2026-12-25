"use client";

// Hält beim Öffnen einer Meldung fest, dass das Konto die Neuigkeit gesehen hat (Paket „nacharbeit6“). Im Browser statt beim
// Rendern: Vorausladen einer Seite zählt so nicht als gesehen, und die Übersicht wird danach neu geladen.

import { useEffect } from "react";

export function GesehenMerker({ mietverhaeltnisId, id, bis, aktion }: { mietverhaeltnisId: string; id: string; bis: string; aktion: (mietverhaeltnisId: string, id: string, bis: string) => Promise<void> }) {
  useEffect(() => {
    aktion(mietverhaeltnisId, id, bis).catch(() => {
      // ohne Netz bleibt der Hinweis bis zum nächsten Öffnen
    });
  }, [mietverhaeltnisId, id, bis, aktion]);
  return null;
}
