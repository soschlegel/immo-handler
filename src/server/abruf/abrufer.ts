// Abruf einer Anzeige über einen vom Nutzer hinterlegten Link (Paket „kauf2“, „Abruf des Links versuchen“). Die eine
// Stelle mit allen Schutzregeln; Netz nur über den eingespeisten Transport (`transport.ts`), Namensauflösung über den
// eingespeisten Auflöser. Tests prüfen alles gegen nachgestellte Gegenstellen.
//
// Regeln:
// - Adresse: `pruefeAdresse` (nur https, Port 443, keine Zugangsdaten, kein localhost/.local/.internal …).
// - Namensauflösung je Host genau einmal je Abruf; JEDE gelieferte Adresse muss öffentlich sein (`ipErlaubt`), sonst
//   kein Abruf. Verbunden wird nur mit dieser geprüften Adresse (kein zweites Auflösen → kein DNS-Rebinding).
// - Weiterleitungen (301, 302, 303, 307, 308) von Hand, höchstens 3; jede Station neu geprüft (Adresse, Auflösung,
//   robots.txt ihres Hosts), nur https.
// - Keine Umgehung von Sperren: fester, ehrlicher User-Agent mit dem Namen der Software (ohne Betreiberdaten); vor dem
//   Abruf `robots.txt` des Hosts (404/410 = erlaubt; 401/403 oder Verbot für den Pfad = kein Abruf; andere Fehler =
//   abbrechen). Antworten 401/403/429/503 und Seiten mit Bot-Schutz bzw. ohne verwertbaren Text → keine Wiederholung,
//   klare Meldung mit dem Rat, die Seite als PDF zu speichern und hochzuladen.
// - Grenzen: 10 s für den ganzen Abruf, 3 MB je Antwort (robots.txt 512 KB), nur `text/html` und `application/pdf`.
// - Ergebnis: HTML als reiner Text (`htmlZuText`, nichts wird ausgeführt oder nachgeladen), PDF als Bytes.
// Die Ratenbegrenzung (je Kandidat und insgesamt) und das Speichern macht der Dienst (`anzeige-abruf.ts`).

import { lookup } from "node:dns/promises";
import { ipErlaubt, pruefeAdresse } from "@/server/netz/adressen";
import { htmlZuText, wirktGesperrt } from "./html-text";
import { robotsErlaubt } from "./robots";
import { TransportFehler, type Antwort, type Transport } from "./transport";

export const AGENT_TOKEN = "Immobilienverwaltung-Anzeigenabruf";
export const USER_AGENT = `${AGENT_TOKEN}/1.0 (einzelner Abruf auf Knopfdruck eines Nutzers; beachtet robots.txt)`;
export const ZEITLIMIT_MS = 10_000;
export const MAX_BYTES = 3 * 1024 * 1024;
export const MAX_ROBOTS_BYTES = 512 * 1024;
export const MAX_WEITERLEITUNGEN = 3;

export const RAT = "Bitte die Anzeige im Browser als PDF speichern und hochladen oder vom Handy teilen.";

export type AbrufGrund = "adresse" | "privat" | "aufloesung" | "robots" | "gesperrt" | "weiterleitung" | "zeit" | "gross" | "typ" | "status" | "netz" | "kein-text";

export const ABRUF_MELDUNG: Record<AbrufGrund, string> = {
  adresse: "Die Adresse ist nicht erlaubt (nur https ohne Zugangsdaten und ohne eigenen Port).",
  privat: "Die Adresse zeigt auf ein internes oder reserviertes Netz; dorthin ruft die App nichts ab.",
  aufloesung: "Der Name der Seite ließ sich nicht auflösen.",
  robots: "Die Seite erlaubt keinen automatischen Abruf.",
  gesperrt: "Die Seite lehnt den automatischen Abruf ab (Zugriffsschutz).",
  weiterleitung: "Die Seite leitet zu oft oder auf eine nicht erlaubte Adresse weiter.",
  zeit: "Die Seite hat nicht innerhalb von 10 Sekunden geantwortet.",
  gross: "Die Antwort ist größer als 3 MB.",
  typ: "Die Seite liefert weder HTML noch PDF.",
  status: "Die Seite war nicht abrufbar.",
  netz: "Die Seite war nicht erreichbar.",
  "kein-text": "Die Seite enthält keinen verwertbaren Text (vermutlich Bot-Schutz oder nur per JavaScript).",
};

export class AbrufFehler extends Error {
  constructor(readonly grund: AbrufGrund) {
    super(`${ABRUF_MELDUNG[grund]} ${RAT}`);
  }
}

export type Aufloeser = (host: string) => Promise<{ address: string; family: number }[]>;

export const dnsAufloeser: Aufloeser = (host) => lookup(host, { all: true, verbatim: true });

export type AbrufErgebnis =
  | { art: "html"; host: string; url: string; text: string }
  | { art: "pdf"; host: string; url: string; inhalt: Buffer };

const WEITERLEITUNG = [301, 302, 303, 307, 308];
const GESPERRT = [401, 403, 429, 503];

function medienTyp(a: Antwort): string {
  const ct = a.kopf["content-type"];
  return (Array.isArray(ct) ? ct[0] : (ct ?? "")).split(";")[0].trim().toLowerCase();
}

/** Ein Abruf mit allen Schutzregeln. Wirft `AbrufFehler` mit festem Grund. */
export async function holeAnzeige(adresse: string, deps: { transport: Transport; aufloeser: Aufloeser; jetzt?: () => number }): Promise<AbrufErgebnis> {
  const jetzt = deps.jetzt ?? Date.now;
  const frist = jetzt() + ZEITLIMIT_MS;
  const aufgeloest = new Map<string, { ip: string; familie: 4 | 6 }>();
  const robots = new Map<string, string>();

  async function zielFuer(host: string) {
    const bekannt = aufgeloest.get(host);
    if (bekannt) return bekannt;
    let liste: { address: string; family: number }[];
    if (ipErlaubt(host)) liste = [{ address: host.replace(/^\[|\]$/g, ""), family: host.includes(":") ? 6 : 4 }];
    else {
      try {
        liste = await deps.aufloeser(host);
      } catch {
        throw new AbrufFehler("aufloesung");
      }
    }
    if (liste.length === 0) throw new AbrufFehler("aufloesung");
    if (liste.some((a) => !ipErlaubt(a.address))) throw new AbrufFehler("privat");
    const ziel = { ip: liste[0].address, familie: (liste[0].family === 6 ? 6 : 4) as 4 | 6 };
    aufgeloest.set(host, ziel);
    return ziel;
  }

  async function anfrage(url: URL, host: string, accept: string, maxBytes: number): Promise<Antwort> {
    const rest = frist - jetzt();
    if (rest <= 0) throw new AbrufFehler("zeit");
    const ziel = await zielFuer(host);
    try {
      return await deps.transport(
        { ...ziel, host, port: 443, pfad: `${url.pathname}${url.search}` },
        { zeitlimitMs: rest, maxBytes, kopf: { "user-agent": USER_AGENT, accept } },
      );
    } catch (fehler) {
      if (fehler instanceof TransportFehler) throw new AbrufFehler(fehler.grund === "zeit" ? "zeit" : fehler.grund === "gross" ? "gross" : "netz");
      throw new AbrufFehler("netz");
    }
  }

  /** Folgt Weiterleitungen von Hand; jede Station geprüft (und mit robots.txt, wenn `mitRobots`). */
  async function hole(start: string, accept: string, maxBytes: number, mitRobots: boolean): Promise<{ antwort: Antwort; url: URL; host: string }> {
    let adresseJetzt = start;
    for (let station = 0; station <= MAX_WEITERLEITUNGEN; station++) {
      const p = pruefeAdresse(adresseJetzt);
      if (!p.ok) throw new AbrufFehler(station === 0 ? (p.grund === "host" ? "privat" : "adresse") : "weiterleitung");
      if (mitRobots) await pruefeRobots(p.url, p.host);
      const antwort = await anfrage(p.url, p.host, accept, maxBytes);
      if (!WEITERLEITUNG.includes(antwort.status)) return { antwort, url: p.url, host: p.host };
      const ziel = antwort.kopf.location;
      if (!ziel || Array.isArray(ziel)) throw new AbrufFehler("weiterleitung");
      try {
        adresseJetzt = new URL(ziel, p.url).toString();
      } catch {
        throw new AbrufFehler("weiterleitung");
      }
    }
    throw new AbrufFehler("weiterleitung");
  }

  async function pruefeRobots(url: URL, host: string) {
    if (!robots.has(host)) {
      const { antwort } = await hole(`https://${url.host}/robots.txt`, "text/plain", MAX_ROBOTS_BYTES, false);
      if (antwort.status === 200) robots.set(host, antwort.inhalt.toString("utf8"));
      else if (antwort.status === 404 || antwort.status === 410) robots.set(host, "");
      else if (antwort.status === 401 || antwort.status === 403) throw new AbrufFehler("robots");
      else throw new AbrufFehler(GESPERRT.includes(antwort.status) ? "gesperrt" : "status");
    }
    if (!robotsErlaubt(robots.get(host)!, AGENT_TOKEN, `${url.pathname}${url.search}`)) throw new AbrufFehler("robots");
  }

  const { antwort, url, host } = await hole(adresse, "text/html,application/pdf;q=0.9", MAX_BYTES, true);
  if (GESPERRT.includes(antwort.status)) throw new AbrufFehler("gesperrt");
  if (antwort.status !== 200) throw new AbrufFehler("status");
  const typ = medienTyp(antwort);
  if (typ === "application/pdf") {
    if (antwort.inhalt.subarray(0, 5).toString("latin1") !== "%PDF-") throw new AbrufFehler("typ");
    return { art: "pdf", host, url: url.toString(), inhalt: antwort.inhalt };
  }
  if (typ !== "text/html") throw new AbrufFehler("typ");
  const html = antwort.inhalt.toString("utf8");
  const text = htmlZuText(html);
  if (wirktGesperrt(html, text)) throw new AbrufFehler("kein-text");
  return { art: "html", host, url: url.toString(), text };
}
