// Verkleinerte Vorschau eines Fotos für Kacheln (Exposé-Galerie, Übergabe, Besichtigung, Bereinigung): längste Kante
// 480 px als JPEG, das Original erst beim Öffnen. Die Datei-Routen hängen sie mit `?klein=1` an, nachdem sie die Datei
// über ihren Dienst geladen haben – es gelten also genau deren Rechteprüfungen (auch Mieter-Freigabe und Protokollfotos).
//
// Verkleinert wird über `bildFuerPdf` (src/server/pdf/bilder.ts: Maße vor dem Umwandeln prüfen, sharp nur dort) und
// je Prozess begrenzt über `plaetze.vorschau` (Kacheln warten kurz auf einen freien Platz). Ohne sharp (oder wenn
// die Vorschau nicht kleiner wird) kommt das Original; ist das Bild zu groß oder sind die Maße unlesbar, gibt es keine Vorschau (404, das Original bleibt über
// den Link erreichbar). Antwort `private, no-cache` mit ETag über den Inhalts-Hash: Der Browser fragt jedes Mal nach
// (Rechte gelten sofort), bekommt aber ohne Änderung nur 304 – ohne erneutes Verkleinern.
// Nicht vom Worker importieren (zieht über bilder.ts sharp nach).

import { createHash } from "node:crypto";
import { NichtGefundenFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { dateiAntwort } from "@/server/dokument-antwort";
import { plaetze } from "@/server/last/plaetze";
import { bildFuerPdf } from "@/server/pdf/bilder";

export const VORSCHAU_KANTE = 480;
const VERKLEINERBAR = new Set(["image/jpeg", "image/png", "image/webp"]);

interface Datei {
  inhalt: Uint8Array;
  mimeTyp: string;
  dateiname: string;
}

/** Will die Anfrage die verkleinerte Fassung (`?klein=1`)? */
export function willVorschau(request: Request): boolean {
  return new URL(request.url).searchParams.get("klein") === "1";
}

function etagVon(inhalt: Uint8Array): string {
  return `"k${VORSCHAU_KANTE}-${createHash("sha256").update(inhalt).digest("hex").slice(0, 40)}"`;
}

function mitCache(antwort: Response, etag: string): Response {
  antwort.headers.set("Cache-Control", "private, no-cache");
  antwort.headers.set("ETag", etag);
  return antwort;
}

/**
 * Eine Galerie fragt viele Kacheln auf einmal an; `plaetze.vorschau` lässt nur wenige gleichzeitig zu und antwortet
 * sonst sofort mit 429. Für Kacheln kurz und begrenzt auf einen freien Platz warten (höchstens WARTEN_MS), danach 429.
 */
const WARTEN_MS = 8000;
const TAKT_MS = 50;

async function mitPlatz<T>(arbeit: () => Promise<T>): Promise<T> {
  const ende = Date.now() + WARTEN_MS;
  for (;;) {
    try {
      return await plaetze.vorschau.mit(arbeit);
    } catch (fehler) {
      if (!(fehler instanceof ZuVieleAnfragenFehler) || Date.now() >= ende) throw fehler;
      await new Promise((r) => setTimeout(r, TAKT_MS));
    }
  }
}

/** Ergebnis ohne HTTP (für Tests): verkleinertes JPEG, das Original oder keine Vorschau. */
export async function verkleinere(datei: Datei): Promise<{ art: "klein"; inhalt: Uint8Array } | { art: "original" } | { art: "keine" }> {
  if (!VERKLEINERBAR.has(datei.mimeTyp)) return { art: "original" };
  const b = await mitPlatz(() => bildFuerPdf(datei.inhalt, datei.mimeTyp, { kante: VORSCHAU_KANTE, qualitaet: 75 }));
  if (b.zuGross) return { art: "keine" };
  if (b.bearbeitet && b.daten) return { art: "klein", inhalt: b.daten };
  return { art: "original" };
}

/** Antwort mit der Vorschau (bzw. dem Original als Rückfall); 304 bei passendem If-None-Match. */
export async function vorschauAntwort(request: Request, datei: Datei): Promise<Response> {
  const etag = etagVon(datei.inhalt);
  if (request.headers.get("if-none-match") === etag) return mitCache(new Response(null, { status: 304 }), etag);
  const v = await verkleinere(datei);
  if (v.art === "keine") throw new NichtGefundenFehler("Für dieses Bild gibt es keine Vorschau (zu groß). Bitte das Original öffnen.");
  if (v.art === "original") return mitCache(dateiAntwort(datei, false), etag);
  const basis = datei.dateiname.replace(/\.[^.]*$/, "") || "bild";
  return mitCache(dateiAntwort({ inhalt: v.inhalt, mimeTyp: "image/jpeg", dateiname: `${basis} (Vorschau).jpg` }, false), etag);
}
