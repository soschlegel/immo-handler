// Wächter für die Rechtstexte (ohne Datenbank): Liest den Quelltext unter src/ und vergleicht die Stellen, an denen
// Cookies gesetzt werden, der Browser-Speicher beschrieben wird und Abrufe nach außen passieren (fetch, SDKs,
// Anmelde-Anbieter), mit einer festen Liste. Kommt eine Stelle dazu oder fällt eine weg, schlägt der Test fehl:
// Dann Datenschutzerklärung und Nutzungsbedingungen (src/lib/rechtliches/) prüfen, die Liste unten anpassen und
// RECHTLICHES_FASSUNG erhöhen (AGENTS.md).

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const MUSTER: Record<string, RegExp> = {
  cookie: /\bcookies\(\)\)\s*\.\s*set\s*\(|\.cookies\s*\.\s*set\s*\(|set-cookie/gi,
  speicher: /\b(?:localStorage|sessionStorage)\s*\.\s*setItem\s*\(/g,
  // Paket „kauf2“: auch direkte HTTP(S)-Anfragen über `node:http`/`node:https` (Abruf einer Anzeige).
  abruf: /(?<![\w.$])fetch\s*\)?\s*\(|\bnew\s+(?:Anthropic|OpenAI)\s*\(|\b(?:GitHub|Google)\s*\(\s*\{|\bfrom\s+["'](?:node:https?|nodemailer(?:\/[^"']*)?)["']/g,
};

/** Bekannte Stellen: „art datei“ → Anzahl. Jede Zeile mit Grund. */
const BEKANNT: Record<string, number> = {
  // Sitzungs-Cookie der Test- und Passwort-Anmeldung (wie Auth.js).
  // Paket „mieteradresse“ (Fassung 32): dazu das Cookie der Ansicht der Verwaltung im Mieter-Image (15 Minuten).
  "cookie src/server/anmeldung/cookie.ts": 2,
  // `immo-gmail-oauth` (10 min) beim Verbinden mit Gmail, beim Rückruf gelöscht.
  "cookie src/app/api/gmail/verbinden/route.ts": 1,
  "cookie src/app/api/gmail/callback/route.ts": 1,
  // Paket „interessenten“: Freigabe nach richtiger PIN eines Einladungslinks (30 min, nur unter der Adresse dieses Links).
  "cookie src/server/interessenten/pin-cookie.ts": 1,
  // Farbschema „thema“ und „Ausblenden“ des Installationshinweises.
  "speicher src/components/rahmen/thema-umschalter.tsx": 1,
  "speicher src/components/pwa/install-hinweis.tsx": 1,
  // „Ausblenden“ des Hinweises zur eingeschränkten Sicht auf der Übersicht (Paket „schnell“).
  "speicher src/components/rahmen/sicht-hinweis.tsx": 1,
  // Service Worker: nur Abrufe zum eigenen Ursprung (Navigation, Build-Dateien).
  "abruf src/lib/pwa/service-worker.ts": 2,
  // Bild eines Eintrags im Mieter-Image vom eigenen Server laden, um es im Browser zuzuschneiden (Paket „nacharbeit8“).
  "abruf src/components/eingang/eingangs-blatt.tsx": 1,
  // „Teilen“ in der Dateiansicht: Datei vom eigenen Server laden und dem Teilen-Menü des Geräts geben (Paket „dateiansicht“).
  "abruf src/components/datei/teilen-knopf.tsx": 1,
  // Vorschläge der Suche beim Tippen: Eingabe an den eigenen Server, dort weder gespeichert noch protokolliert (Paket „suche“).
  "abruf src/components/suche/vorschlaege.ts": 1,
  // Gmail-API und Google-OAuth (nur wenn verbunden); Paket „mailversand“: darüber auch das Senden (Fassung 27).
  "abruf src/server/gmail/http.ts": 1,
  // Paket „mailversand“: SMTP-Versand über den eingetragenen Server, nur nach Vorschau und Klick (Fassung 27); mime.ts baut nur die Nachricht.
  "abruf src/server/mail/smtp.ts": 1,
  "abruf src/server/mail/mime.ts": 1,
  // KI-Endpunkt OpenAI-kompatibel bzw. Anthropic (nur wenn eingerichtet und angestoßen).
  "abruf src/server/ki/http.ts": 1,
  "abruf src/server/ki/anthropic.ts": 2,
  // Anmeldung über GitHub und Google (Auth.js).
  "abruf src/server/auth.ts": 2,
  // Abruf einer Anzeige über den vom Nutzer hinterlegten Link (Paket „kauf2“, nur auf Knopfdruck, nur öffentliche
  // https-Adressen, robots.txt beachtet; Schutzregeln in src/server/abruf/abrufer.ts).
  // Paket „erinnerungen“: derselbe Transport sendet Mitteilungen an die Push-Dienste der Browser-Hersteller (nur
  // zugelassene Hosts, src/server/abruf/push.ts; Fassung 13 der Rechtstexte; an Mieter seit Fassung 24).
  "abruf src/server/abruf/transport.ts": 2, // node:https (Anfrage) und node:http (nur Typen)
};

function dateien(ordner: string): string[] {
  return readdirSync(ordner, { withFileTypes: true }).flatMap((e) => {
    const pfad = join(ordner, e.name);
    if (e.isDirectory()) return e.name === "generated" ? [] : dateien(pfad);
    return /\.(ts|tsx|js|mjs)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && !/test-/.test(e.name) ? [pfad] : [];
  });
}

function gefunden(): Record<string, number> {
  const wurzel = process.cwd();
  const ergebnis: Record<string, number> = {};
  for (const datei of dateien(join(wurzel, "src"))) {
    const text = readFileSync(datei, "utf8");
    const name = relative(wurzel, datei).replaceAll("\\", "/");
    for (const [art, muster] of Object.entries(MUSTER)) {
      const anzahl = text.match(muster)?.length ?? 0;
      if (anzahl > 0) ergebnis[`${art} ${name}`] = anzahl;
    }
  }
  return ergebnis;
}

describe("Wächter: Cookies, Browser-Speicher und Abrufe nach außen", () => {
  it("entsprechen der bekannten Liste – sonst Rechtstexte prüfen, Liste und RECHTLICHES_FASSUNG anpassen", () => {
    const ist = gefunden();
    const neu = Object.keys(ist).filter((k) => ist[k] !== BEKANNT[k]).map((k) => `${k}: ${ist[k]} (bekannt: ${BEKANNT[k] ?? 0})`);
    const weg = Object.keys(BEKANNT).filter((k) => !(k in ist)).map((k) => `${k}: entfallen`);
    expect(
      [...neu, ...weg],
      "Geänderte Datenflüsse: Datenschutzerklärung und Nutzungsbedingungen (src/lib/rechtliches/) prüfen, " +
        "die Liste BEKANNT in diesem Test anpassen und RECHTLICHES_FASSUNG erhöhen.",
    ).toEqual([]);
  });

  it("erkennt die Muster unabhängig von der Formatierung", () => {
    const zaehle = (art: string, text: string) => text.match(MUSTER[art])?.length ?? 0;
    expect(zaehle("cookie", "(await cookies()) .set(name, w)")).toBe(1);
    expect(zaehle("cookie", "antwort.cookies\n  .set(X, '')")).toBe(1);
    expect(zaehle("speicher", "window.localStorage .setItem('a', 'b'); localStorage.getItem('a')")).toBe(1);
    expect(zaehle("abruf", "await fetch (url); (ersatz ?? fetch)(url); handler.fetch(req); prefetch(x)")).toBe(2);
    expect(zaehle("abruf", "new  Anthropic({ apiKey })")).toBe(1);
    expect(zaehle("abruf", 'import { request } from "node:https";\nimport { createServer } from \'node:http\';')).toBe(2);
  });
});
