// Service Worker der installierbaren App (Paket „App-Installation“), ausgeliefert von src/app/sw.js/route.ts.
//
// Bewusst klein und von Hand. Die App ist angemeldet und datenführend, deshalb gilt:
//  - Zwischengespeichert werden NUR unveränderliche Build-Dateien (/_next/static/…, mit Inhalts-Hash im Namen,
//    darunter auch die Schrift), die Icons und die Offline-Seite. Nie Seiten, nie API-Antworten, nie Dokumente,
//    nie Server Actions – also nichts mit Nutzerdaten. Keine Offline-Kopie von Daten.
//  - Seitenaufrufe gehen immer ans Netz; nur wenn das Netz fehlt, kommt die schlichte Offline-Seite.
//  - /api/ (Dateien, Teilen-Ziel, Anmeldung), alles außer GET (Server Actions, Uploads) und Anfragen mit Range
//    fasst der Worker gar nicht an.
//  - Jede Version hat einen eigenen Cache; beim Aktivieren werden alte Caches gelöscht.
//
// Die Regel ist eine reine Funktion (`swEntscheidung`) und wird wörtlich in den Worker eingesetzt, damit Test und
// Worker dieselbe Logik nutzen. Sie darf deshalb nichts außerhalb ihres eigenen Rumpfs verwenden.

/** Was der Worker mit einer Anfrage macht. */
export type SwEntscheidung = "netz" | "seite" | "statisch";

export interface SwAnfrage {
  method: string;
  pfad: string;
  gleicherUrsprung: boolean;
  navigation: boolean;
  range: boolean;
}

/**
 * - "netz": Worker greift nicht ein (Browser lädt wie ohne Worker, nichts wird gespeichert).
 * - "seite": Navigation – immer aus dem Netz, nie speichern; ohne Netz die Offline-Seite.
 * - "statisch": unveränderliche Datei – erst aus dem Cache, sonst aus dem Netz und speichern.
 */
export function swEntscheidung(a: SwAnfrage): SwEntscheidung {
  if (!a.gleicherUrsprung || a.method !== "GET" || a.range) return "netz";
  const p = a.pfad;
  if (p.indexOf("/api/") === 0 || p === "/sw.js" || p === "/manifest.webmanifest") return "netz";
  if (a.navigation) return "seite";
  if (p.indexOf("/_next/static/") === 0 || p.indexOf("/icons/") === 0 || p === "/offline.html") return "statisch";
  return "netz";
}

/** Dateien, die der Worker bei der Installation vorab lädt (ohne Anmeldung erreichbar, ohne Nutzerdaten). */
export const VORAB_DATEIEN = [
  "/offline.html",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-192.png",
  "/icons/maskable-512.png",
] as const;

export const CACHE_PRAEFIX = "immo-statisch-";

/** Fassung des Worker-Quelltexts; erhöhen, wenn sich das Verhalten ändert. */
export const SW_FASSUNG = 1;

/** Cache-Name je Version und Build (nur Zeichen, die gefahrlos in JS-Text passen). */
export function cacheName(version: string, build: string | undefined): string {
  const sauber = (s: string) => s.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 64);
  return `${CACHE_PRAEFIX}${sauber(version) || "0"}-${sauber(build ?? "") || "lokal"}`;
}

export function serviceWorkerQuelltext(version: string, build: string | undefined): string {
  const cache = cacheName(version, build);
  return `// Immobilienverwaltung – Service Worker (src/lib/pwa/service-worker.ts), Fassung ${SW_FASSUNG}
"use strict";
const CACHE = ${JSON.stringify(cache)};
const PRAEFIX = ${JSON.stringify(CACHE_PRAEFIX)};
const VORAB = ${JSON.stringify(VORAB_DATEIEN)};
const OFFLINE = "/offline.html";
const swEntscheidung = ${swEntscheidung.toString()};

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(VORAB.map((u) => new Request(u, { cache: "reload", credentials: "omit" })));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name !== CACHE && name.indexOf(PRAEFIX) === 0) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const art = swEntscheidung({
    method: request.method,
    pfad: url.pathname,
    gleicherUrsprung: url.origin === self.location.origin,
    navigation: request.mode === "navigate",
    range: request.headers.has("range"),
  });
  if (art === "seite") {
    // Netz zuerst, Antwort nie speichern; nur ohne Netz die Offline-Seite.
    event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE, { cacheName: CACHE })) || Response.error()));
    return;
  }
  if (art === "statisch") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const treffer = await cache.match(request);
        if (treffer) return treffer;
        const antwort = await fetch(request);
        // Nur vollständige, eigene Antworten (kein 206, keine Fehlerseite).
        if (antwort.status === 200 && antwort.type === "basic") event.waitUntil(cache.put(request, antwort.clone()));
        return antwort;
      })(),
    );
  }
  // "netz": nicht eingreifen.
});
`;
}
