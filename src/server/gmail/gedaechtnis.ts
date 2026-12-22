// Gedächtnis des Gmail-Abrufs je Verbindung (Feld `abrufGedaechtnis`, Paket „pflege3“). Reine Funktionen.
//
// - uebersprungen: Nachrichten, die Google nicht lesbar ausliefert (404, 403 ohne bekannte Ursache, zu groß, ungültige
//   Id). Sie werden bis zum Ablauf nicht erneut versucht; danach ein neuer Versuch (vorübergehende Fehler heilen).
// - nichtPassend: Treffer der Suche, die beim Lesen auf keine hinterlegte Adresse passen (z. B. Subdomains bei
//   „@domain“). Sie werden bis zum Ablauf ohne Abruf und ohne Budget übergangen. Ändert sich die Adressliste, gilt
//   die Menge nicht mehr (`liste`), weil eine neue Adresse die Nachricht passend machen kann.
// - fortsetzung: je Suche (Adressteil ohne Zeitraum) die Seite, an der ein Lauf aufgehört hat, samt der genauen Suche
//   (die Seitenmarke gilt nur zu ihr) und dem Beginn der Kette (`seit`): Ist die Kette fertig, sucht der nächste
//   vollständige Lauf ab diesem Beginn, damit oben neu eingetroffene Mails nicht fehlen.
//
// Mengen sind begrenzt (älteste fallen zuerst weg); alles Fremde oder Kaputte im gespeicherten Wert wird verworfen.

import { createHash } from "node:crypto";

export const UEBERSPRUNGEN_TAGE = 7;
export const NICHT_PASSEND_TAGE = 30;
export const FORTSETZUNG_TAGE = 7;
export const MAX_UEBERSPRUNGEN = 1000;
export const MAX_NICHT_PASSEND = 3000;
const TAG_MS = 24 * 60 * 60 * 1000;

export interface Fortsetzung {
  /** genaue Suche, zu der die Seitenmarke gehört */
  suche: string;
  seite: string;
  /** Beginn der Kette (ms seit 1970) */
  seit: number;
  /** gemerkt am (ms seit 1970), für den Ablauf */
  am: number;
}

export interface Gedaechtnis {
  /** Id → Ablauf (ms seit 1970) */
  uebersprungen: Record<string, number>;
  /** Id → Ablauf (ms seit 1970) */
  nichtPassend: Record<string, number>;
  /** Fingerabdruck der Adressliste, zu der `nichtPassend` gehört */
  liste: string | null;
  /** Adressteil der Suche → Fortsetzung */
  fortsetzung: Record<string, Fortsetzung>;
}

export function leeresGedaechtnis(): Gedaechtnis {
  return { uebersprungen: {}, nichtPassend: {}, liste: null, fortsetzung: {} };
}

const ID = /^[A-Za-z0-9_-]{1,100}$/;

function istObjekt(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function leseIdListe(roh: unknown, jetzt: number): Record<string, number> {
  const r: Record<string, number> = {};
  if (!istObjekt(roh)) return r;
  for (const [id, bis] of Object.entries(roh)) {
    if (ID.test(id) && typeof bis === "number" && Number.isFinite(bis) && bis > jetzt) r[id] = bis;
  }
  return r;
}

/** Liest den gespeicherten Wert; Abgelaufenes und Ungültiges fällt weg. */
export function leseGedaechtnis(roh: unknown, jetzt: number): Gedaechtnis {
  const g = leeresGedaechtnis();
  if (!istObjekt(roh)) return g;
  g.uebersprungen = leseIdListe(roh.uebersprungen, jetzt);
  g.nichtPassend = leseIdListe(roh.nichtPassend, jetzt);
  g.liste = typeof roh.liste === "string" ? roh.liste : null;
  if (istObjekt(roh.fortsetzung)) {
    for (const [basis, f] of Object.entries(roh.fortsetzung)) {
      if (!istObjekt(f)) continue;
      const { suche, seite, seit, am } = f;
      if (typeof suche !== "string" || typeof seite !== "string" || !seite || typeof seit !== "number" || typeof am !== "number") continue;
      if (am + FORTSETZUNG_TAGE * TAG_MS <= jetzt) continue;
      g.fortsetzung[basis] = { suche, seite, seit, am };
    }
  }
  return g;
}

/** Fingerabdruck einer Adressliste (Reihenfolge egal). */
export function listenAbdruck(adressen: Iterable<string>): string {
  return createHash("sha256").update([...new Set(adressen)].sort().join("\n")).digest("hex").slice(0, 32);
}

/** Setzt die Adressliste; hat sie sich geändert, wird `nichtPassend` geleert. */
export function setzeListe(g: Gedaechtnis, abdruck: string): void {
  if (g.liste !== abdruck) g.nichtPassend = {};
  g.liste = abdruck;
}

/** Adressteil einer Suche ohne den Zeitraum (`after:`): Schlüssel der Fortsetzung. */
export function suchBasis(suche: string): string {
  return suche.replace(/\s*after:\d+\s*$/, "");
}

function begrenze(liste: Record<string, number>, max: number): void {
  const eintraege = Object.entries(liste);
  if (eintraege.length <= max) return;
  eintraege.sort((a, b) => a[1] - b[1]);
  for (const [id] of eintraege.slice(0, eintraege.length - max)) delete liste[id];
}

export function merkeUebersprungen(g: Gedaechtnis, id: string, jetzt: number): void {
  g.uebersprungen[id] = jetzt + UEBERSPRUNGEN_TAGE * TAG_MS;
  begrenze(g.uebersprungen, MAX_UEBERSPRUNGEN);
}

export function merkeNichtPassend(g: Gedaechtnis, id: string, jetzt: number): void {
  g.nichtPassend[id] = jetzt + NICHT_PASSEND_TAGE * TAG_MS;
  begrenze(g.nichtPassend, MAX_NICHT_PASSEND);
}

/** Für den gespeicherten Wert (JSON). */
export function gedaechtnisAlsJson(g: Gedaechtnis): Gedaechtnis {
  return { uebersprungen: g.uebersprungen, nichtPassend: g.nichtPassend, liste: g.liste, fortsetzung: g.fortsetzung };
}
