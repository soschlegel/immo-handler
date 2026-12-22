// Hilfen für Datenbank-Tests rund um Gmail: Schein-Server starten, Umlenkung setzen, Verbindung herstellen.
// Nur in *.test.ts verwenden.

import { afterAll, beforeAll, beforeEach } from "vitest";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { schliesseGmailVerbindungAb, starteGmailVerbindung } from "@/server/dienste/gmail-verbindung";
import { setzeTaktZurueck } from "./takt";
import { starteScheinGoogle } from "./test-google";
import { UMLENKUNG_API, UMLENKUNG_OAUTH } from "./ziele";

export const APP = "http://localhost:3999";

export type Schein = Awaited<ReturnType<typeof starteScheinGoogle>>;

/** Startet den Schein-Server vor allen Tests, setzt Umlenkung und Client-Daten; setzt den Zustand je Test zurück. */
export function mitScheinGoogle(): { s: Schein } {
  const halter = {} as { s: Schein };
  const vorher = { ...process.env };
  beforeAll(async () => {
    halter.s = await starteScheinGoogle();
    process.env[UMLENKUNG_OAUTH] = halter.s.basis;
    process.env[UMLENKUNG_API] = halter.s.basis;
    process.env.AUTH_GOOGLE_ID = "test-client";
    process.env.AUTH_GOOGLE_SECRET = "test-client-secret";
    process.env.AUTH_SECRET ||= "test-auth-secret-für-gmail-tests";
  });
  beforeEach(async () => {
    const z = halter.s.zustand;
    z.nachrichten = [];
    z.suchen = [];
    z.abgerufen = [];
    z.widerrufen = [];
    z.tokenModus = "ok";
    z.widerrufModus = "ok";
    z.codeModus = "ok";
    z.profilModus = "ok";
    z.begrenzt = 0;
    z.begrenzungsArt = "minute";
    z.begrenztNach = 0;
    z.gmailAnfragen = 0;
    z.gewartet = [];
    // Takt mit Schein-Uhr ohne echte Wartezeit; Pausen nach einer Ratenbegrenzung werden notiert.
    let uhr = Date.now();
    setzeTaktZurueck({
      jetzt: () => uhr,
      warte: async (ms, art) => {
        uhr += ms;
        if (art === "pause") z.gewartet.push(ms);
      },
    });
    z.seitenGroesse = 500;
    z.nichtLesbar = new Set();
    z.anhangNichtLesbar = new Set();
    z.ungueltigeSeiten = new Set();
    z.adresse = "ich@gmail.test";
    process.env[UMLENKUNG_API] = halter.s.basis;
    for (const a of [{ id: "nutzer-admin", rolle: "ADMIN" as const }, { id: "nutzer-editor", rolle: "EDITOR" as const }]) {
      await db.user.upsert({ where: { id: a.id }, create: { id: a.id, email: `${a.rolle.toLowerCase()}@example.com`, rolle: a.rolle }, update: {} });
    }
  });
  afterAll(async () => {
    setzeTaktZurueck();
    await halter.s?.schliessen();
    for (const k of [UMLENKUNG_OAUTH, UMLENKUNG_API, "AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET"]) {
      if (vorher[k] === undefined) delete process.env[k];
      else process.env[k] = vorher[k];
    }
  });
  return halter;
}

/** Ganzer Ablauf wie im Browser: Start, Zustimmung beim Schein-Server, Rückweg. Gibt auch Code und Cookie zurück. */
export async function verbinde(s: Schein, akteur: Akteur) {
  const start = starteGmailVerbindung(akteur, APP);
  const url = new URL(start.url);
  const code = s.zustimmen(url.searchParams.get("code_challenge")!);
  const state = url.searchParams.get("state");
  const ergebnis = await schliesseGmailVerbindungAb(akteur, { code, state, fehler: null, cookie: start.cookie, basis: APP });
  const verbindung = await db.gmailVerbindung.findFirstOrThrow({ where: { nutzerId: akteur.nutzer.id } });
  return { ...ergebnis, verbindung, code, state, cookie: start.cookie, url };
}
