import type { MetadataRoute } from "next";

/**
 * Web-App-Manifest (/manifest.webmanifest): App installierbar machen und „Teilen an Immobilienverwaltung“
 * (Web Share Target, nur installierte App unter Android/Chromium). Ohne Anmeldung erreichbar (proxy.ts lässt
 * Pfade mit Dateiendung durch); der Browser lädt es ohne Cookies. Start „/“ führt Mieter über die vorhandene
 * Umleitung nach /mein.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Immobilienverwaltung",
    short_name: "Immobilien",
    description: "Verwaltung eigener Wohnobjekte, Einheiten, Mietverhältnisse und Abrechnungen.",
    lang: "de",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#fafbfc",
    theme_color: "#fafbfc",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Teilen-Menü des Systems → POST /api/teilen → Eingang (/eingang). Nur Dateien der erlaubten Typen.
    share_target: {
      action: "/api/teilen",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        files: [
          {
            name: "dateien",
            accept: ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/tiff", "text/plain", ".pdf", ".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".txt"],
          },
        ],
      },
    },
  };
}
