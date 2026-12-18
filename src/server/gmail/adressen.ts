// Aus der Datenbank: die Adressen, nach denen gesucht wird, und die Daten für die Zuordnung.

import { db } from "@/server/db";
import { normalisiereAdresse } from "./suche";
import type { ZuordnungsDaten } from "./zuordnung";

export type AdressQuelle = "Hausverwaltung" | "Kontakt" | "Mieter" | "Regel";

export interface SuchAdresse {
  adresse: string;
  quellen: AdressQuelle[];
}

/**
 * Alle Adressen, nach denen gesucht wird: E-Mail der Hausverwaltungen, der Kontakte, der Mieter und die Muster der
 * Regeln (Adresse oder @domain). Eigene Adressen (verbundene Postfächer) fallen weg – sonst käme jede Mail.
 */
export async function suchAdressen(eigene: string[] = []): Promise<SuchAdresse[]> {
  const [hv, kontakte, mieter, regeln] = await Promise.all([
    db.hausverwaltung.findMany({ where: { email: { not: null } }, select: { email: true } }),
    db.kontakt.findMany({ where: { email: { not: null } }, select: { email: true } }),
    db.mieter.findMany({ where: { email: { not: null } }, select: { email: true } }),
    db.emailRegel.findMany({ select: { muster: true } }),
  ]);
  const ohne = new Set(eigene.map((a) => a.toLowerCase()));
  const karte = new Map<string, Set<AdressQuelle>>();
  const dazu = (roh: string | null, quelle: AdressQuelle) => {
    const a = normalisiereAdresse(roh);
    if (!a || ohne.has(a)) return;
    if (!karte.has(a)) karte.set(a, new Set());
    karte.get(a)!.add(quelle);
  };
  hv.forEach((x) => dazu(x.email, "Hausverwaltung"));
  kontakte.forEach((x) => dazu(x.email, "Kontakt"));
  mieter.forEach((x) => dazu(x.email, "Mieter"));
  regeln.forEach((x) => dazu(x.muster, "Regel"));
  return [...karte.entries()]
    .map(([adresse, quellen]) => ({ adresse, quellen: [...quellen] }))
    .sort((a, b) => a.adresse.localeCompare(b.adresse));
}

/** Alles, was `ordneZu` braucht, in einem Zug. */
export async function ladeZuordnungsDaten(): Promise<ZuordnungsDaten> {
  const [verbindungen, regeln, mieter, kontakte, hv] = await Promise.all([
    db.gmailVerbindung.findMany({ select: { adresse: true } }),
    db.emailRegel.findMany({
      select: { muster: true, hausverwaltungId: true, wohnobjektId: true, wohnungId: true, mietverhaeltnisId: true },
      orderBy: { erstelltAm: "asc" },
    }),
    db.mieter.findMany({
      where: { email: { not: null } },
      select: { email: true, mietverhaeltnis: { select: { id: true, beginn: true, ende: true } } },
    }),
    db.kontakt.findMany({
      where: { email: { not: null } },
      select: { id: true, email: true, wohnobjektId: true, mietverhaeltnisId: true },
      orderBy: { erstelltAm: "asc" },
    }),
    db.hausverwaltung.findMany({
      where: { email: { not: null } },
      select: { id: true, email: true, wohnobjekte: { select: { id: true } } },
      orderBy: { erstelltAm: "asc" },
    }),
  ]);
  const norm = (e: string | null) => normalisiereAdresse(e) ?? (e ?? "").trim().toLowerCase();
  return {
    eigeneAdressen: verbindungen.map((v) => v.adresse.toLowerCase()),
    regeln: regeln.map((r) => ({ ...r, muster: r.muster.toLowerCase() })),
    mieter: mieter.map((m) => ({
      email: norm(m.email),
      mietverhaeltnisId: m.mietverhaeltnis.id,
      beginn: m.mietverhaeltnis.beginn,
      ende: m.mietverhaeltnis.ende,
    })),
    kontakte: kontakte.map((k) => ({ ...k, email: norm(k.email) })),
    hausverwaltungen: hv.map((h) => ({ id: h.id, email: norm(h.email), wohnobjektIds: h.wohnobjekte.map((w) => w.id) })),
  };
}
