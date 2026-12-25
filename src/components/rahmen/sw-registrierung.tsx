"use client";

import { useEffect } from "react";
import { merkeInstallAngebot } from "@/components/pwa/install-zustand";

/**
 * Merkt das Installationsangebot des Browsers (`beforeinstallprompt`, für den Knopf „Als App installieren“) und
 * meldet den Service Worker an (nur im Produktivbetrieb; im Entwicklungsbetrieb stört er beim Neuladen).
 * Der Worker speichert nur statische Dateien, siehe src/lib/pwa/service-worker.ts.
 */
export function SwRegistrierung() {
  useEffect(() => {
    const aufraeumen = merkeInstallAngebot();
    // Paket „interessenten“: Auf den öffentlichen Formularen bleibt im Browser fremder Personen nichts zurück.
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator && !location.pathname.startsWith("/angaben/")) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Ohne Worker (z. B. ohne HTTPS) läuft die App unverändert weiter.
      });
    }
    return aufraeumen;
  }, []);
  return null;
}
