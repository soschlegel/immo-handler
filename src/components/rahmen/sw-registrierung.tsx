"use client";

import { useEffect } from "react";

/**
 * Meldet den Service Worker an (nur im Produktivbetrieb; im Entwicklungsbetrieb stört er beim Neuladen).
 * Der Worker speichert nur statische Dateien, siehe src/lib/pwa/service-worker.ts.
 */
export function SwRegistrierung() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Ohne Worker (z. B. ohne HTTPS) läuft die App unverändert weiter.
    });
  }, []);
  return null;
}
