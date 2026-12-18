// Reine Auswertung der AuditLog-Filter aus der Adresse (Suchparameter). Ungültige Werte werden ignoriert.

import { datumZuEingabe, leseDatum, plusTage } from "@/lib/datum";
import { endeDesTagesBerlin } from "@/server/schnittstellen/key-format";

export const AUDIT_SEITENGROESSE = 50;

export type Kanal = "WEB" | "KEY";

export interface AuditFilter {
  seite: number;
  /** Erster Tag (Kalendertag in Deutschland), „JJJJ-MM-TT“. */
  von?: string;
  /** Letzter Tag (einschließlich), „JJJJ-MM-TT“. */
  bis?: string;
  nutzerId?: string;
  kanal?: Kanal;
  objektArt?: string;
  aktion?: string;
}

export type Suchparameter = Record<string, string | string[] | undefined>;

function erster(wert: string | string[] | undefined): string {
  const w = Array.isArray(wert) ? wert[0] : wert;
  return (w ?? "").trim();
}

/** Bezeichner wie „Wohnobjekt“, „rolle-aendern“ oder eine cuid: kurz und ohne Sonderzeichen. */
function bezeichner(wert: string): string | undefined {
  return /^[A-Za-z0-9_-]{1,64}$/.test(wert) ? wert : undefined;
}

function datum(wert: string): string | undefined {
  const d = leseDatum(wert);
  return d ? datumZuEingabe(d) : undefined;
}

/** Liest die Filter aus den Suchparametern einer Seite (oder eines Formulars). */
export function leseAuditFilter(p: Suchparameter): AuditFilter {
  const seite = Number(erster(p.seite));
  const kanal = erster(p.kanal);
  let von = datum(erster(p.von));
  let bis = datum(erster(p.bis));
  // Vertauschte Grenzen freundlich behandeln.
  if (von && bis && von > bis) [von, bis] = [bis, von];
  const filter: AuditFilter = {
    seite: Number.isInteger(seite) && seite >= 1 && seite <= 100_000 ? seite : 1,
    von,
    bis,
    nutzerId: bezeichner(erster(p.person)),
    kanal: kanal === "WEB" || kanal === "KEY" ? kanal : undefined,
    objektArt: bezeichner(erster(p.objektArt)),
    aktion: bezeichner(erster(p.aktion)),
  };
  for (const k of Object.keys(filter) as (keyof AuditFilter)[]) if (filter[k] === undefined) delete filter[k];
  return filter;
}

/** Bedingung für `auditLog.findMany`. Zeitraum in deutscher Zeit, „bis“ einschließlich. */
export function auditBedingung(f: AuditFilter) {
  const zeitpunkt: { gte?: Date; lt?: Date } = {};
  if (f.von) zeitpunkt.gte = endeDesTagesBerlin(plusTage(leseDatum(f.von)!, -1));
  if (f.bis) zeitpunkt.lt = endeDesTagesBerlin(leseDatum(f.bis)!);
  return {
    ...(f.von || f.bis ? { zeitpunkt } : {}),
    ...(f.nutzerId ? { nutzerId: f.nutzerId } : {}),
    ...(f.kanal ? { kanal: f.kanal } : {}),
    ...(f.objektArt ? { objektArt: f.objektArt } : {}),
    ...(f.aktion ? { aktion: f.aktion } : {}),
  };
}

/** Suchparameter für einen Link mit denselben Filtern (z. B. Blättern). Seite 1 entfällt. */
export function auditAdresse(f: AuditFilter, seite = f.seite): string {
  const p = new URLSearchParams();
  if (f.von) p.set("von", f.von);
  if (f.bis) p.set("bis", f.bis);
  if (f.nutzerId) p.set("person", f.nutzerId);
  if (f.kanal) p.set("kanal", f.kanal);
  if (f.objektArt) p.set("objektArt", f.objektArt);
  if (f.aktion) p.set("aktion", f.aktion);
  if (seite > 1) p.set("seite", String(seite));
  const text = p.toString();
  return text ? `?${text}` : "";
}

/** Schlüssel in Details, deren Wert nie angezeigt wird (Schutz, falls ein Dienst so etwas einträgt). */
const GEHEIM = /(^|_)(key|token|hash|secret|geheim|passwor[dt]|refresh|access|cookie|session)/i;
const SCHLUESSEL_ERLAUBT = new Set(["praefix", "keyPraefix"]);

export type DetailZeile = { schluessel: string; wert: string };

function alsText(wert: unknown): string {
  if (wert === null || wert === undefined) return "–";
  if (typeof wert === "string") return wert;
  if (typeof wert === "number" || typeof wert === "boolean") return String(wert);
  if (Array.isArray(wert) && wert.every((w) => typeof w !== "object" || w === null)) {
    return wert.map((w) => alsText(w)).join(", ");
  }
  return JSON.stringify(wert);
}

/** Details eines Eintrags als lesbare Zeilen; Werte unter geheimen Schlüsseln und Keys im Klartext werden verdeckt. */
export function detailZeilen(details: unknown): DetailZeile[] {
  if (details === null || details === undefined) return [];
  if (typeof details !== "object" || Array.isArray(details)) return [{ schluessel: "Wert", wert: verdecke(alsText(details)) }];
  return Object.entries(details as Record<string, unknown>).map(([schluessel, wert]) => ({
    schluessel,
    wert: GEHEIM.test(schluessel) && !SCHLUESSEL_ERLAUBT.has(schluessel) ? "(verdeckt)" : verdecke(alsText(wert)),
  }));
}

/** Vollständige API-Keys (immo_ + mehr als das Präfix) im Text verdecken. */
function verdecke(text: string): string {
  return text.replace(/immo_[A-Za-z0-9_-]{20,}/g, (k) => `${k.slice(0, 13)}…`);
}
