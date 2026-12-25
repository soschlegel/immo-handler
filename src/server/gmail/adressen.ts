// Aus der Datenbank: die Adressen, nach denen gesucht wird, und die Daten für die Zuordnung.
//
// Bestätigung von Adressen (Paket „sicher“, Entwurf Abschnitt 8). Eine Adresse an einem Mieter, Kontakt oder einer
// Hausverwaltung bestimmt, welche Post aus einem Postfach geholt wird und wohin sie kommt. Eine Person mit
// eingeschränkter Sicht darf solche Adressen an eigenen Orten frei setzen; ohne weitere Regel könnte sie damit Post
// aus dem Postfach eines anderen (z. B. des Administrators) an ihren Ort ziehen. Regel:
// - Setzt oder ändert eine eingeschränkte Person eine Adresse, hält der Datensatz das fest (`emailUnbestaetigtVon` =
//   ihre Nutzer-Id, `markiereEmailHerkunft`). Setzt oder ändert eine uneingeschränkte Person die Adresse oder
//   bestätigt ein Administrator sie („E-Mail-Zuordnung bestätigen“), ist das Feld leer. Bestehende Datensätze gelten
//   als bestätigt. Andere Felder zu ändern, lässt den Zustand der Adresse, wie er ist.
// - Eine unbestätigte Adresse wirkt nur für die eigene Verbindung der Person, die sie gesetzt hat: Verbindungen
//   uneingeschränkter und anderer eingeschränkter Personen suchen nicht nach ihr und ordnen nicht nach ihr zu
//   (`adressFilter`). So gelangt Post aus einem fremden Postfach nie über eine selbst gesetzte Adresse in den Bereich
//   einer eingeschränkten Person – für alle drei Quellen und auch nach späteren Änderungen der Adresse.
// - Gegenrichtung: Die Verbindung einer eingeschränkten Person sucht und ordnet nur mit Adressen und Zielen ihres
//   Bereichs mit Änderungsrecht (`bereichsFilter`); ihre Post landet nie an Orten, die sie nicht ändern darf.
// - Erwogen und verworfen: automatische Zuordnung nur bei eindeutiger Adresse. Sie änderte das bisherige Verhalten
//   (derselbe Mieter an mehreren Mietverhältnissen) und schützt nicht mehr als die Bestätigung; die Liste zum
//   Bestätigen zeigt deshalb, ob die Adresse schon an anderer Stelle hinterlegt ist.

import { BESTAND_AN_MIETVERHAELTNIS, BESTAND_HAUSVERWALTUNG, BESTAND_KONTAKT } from "@/server/access/bestand";
import type { Prisma } from "@/generated/prisma/client";
import { anMietverhaeltnisBedingung, hausverwaltungBedingung, kontaktBedingung, undBereich, type Sicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { normalisiereAdresse } from "./suche";
import type { ZuordnungsDaten } from "./zuordnung";

export type AdressQuelle = "Hausverwaltung" | "Kontakt" | "Mieter" | "Regel";

export interface SuchAdresse {
  adresse: string;
  quellen: AdressQuelle[];
}

/**
 * Eingeschränkte Sicht (Paket „zugang“): Verbindungen eingeschränkter Personen suchen und ordnen nur mit Adressen und
 * Zielen ihres Bereichs mit Änderungsrecht; Regeln (sie wirken auf alle Postfächer) gelten für sie nicht. So kommt
 * weder Fremdes in ihren Bereich noch ihre Post an fremde Orte.
 */
function bereichsFilter(sicht: Sicht | null | undefined) {
  if (!sicht?.bereich) return null;
  return {
    hv: hausverwaltungBedingung(sicht) as Prisma.HausverwaltungWhereInput,
    kontakt: kontaktBedingung(sicht, "aendern") as Prisma.KontaktWhereInput,
    mieter: anMietverhaeltnisBedingung(sicht, "aendern") as Prisma.MieterWhereInput,
    objekte: sicht.bereich.objekte.aendern,
  };
}

/**
 * Bestätigte Adressen; für die Verbindung einer eingeschränkten Person zusätzlich die, die sie selbst gesetzt hat.
 * Gilt für Hausverwaltung, Kontakt und Mieter gleich (gleicher Feldname).
 */
export function adressFilter(sicht: Sicht | null | undefined): { OR: { emailUnbestaetigtVon: string | null }[] } {
  const selbst = sicht?.bereich ? [{ emailUnbestaetigtVon: sicht.nutzerId }] : [];
  return { OR: [{ emailUnbestaetigtVon: null }, ...selbst] };
}

/**
 * Bedingung je Quelle: Adresse gesetzt, bestätigt (bzw. selbst gesetzt), im Bereich und im Bestand (Paket
 * „kaufrechner“: Adressen an Kaufkandidaten und verworfenen Objekten – etwa der Makler – holen keine Post).
 */
function quelle<W extends object>(sicht: Sicht | null | undefined, bereich: W | undefined, bestand: W): W {
  return undBereich({ AND: [{ email: { not: null } }, adressFilter(sicht), bestand] } as unknown as W, bereich);
}

/**
 * Alle Adressen, nach denen gesucht wird: E-Mail der Hausverwaltungen, der Kontakte, der Mieter und die Muster der
 * Regeln (Adresse oder @domain). Eigene Adressen (verbundene Postfächer) fallen weg – sonst käme jede Mail.
 */
export async function suchAdressen(eigene: string[] = [], sicht?: Sicht | null): Promise<SuchAdresse[]> {
  const f = bereichsFilter(sicht);
  const [hv, kontakte, mieter, regeln] = await Promise.all([
    db.hausverwaltung.findMany({ where: quelle(sicht, f?.hv, BESTAND_HAUSVERWALTUNG), select: { email: true } }),
    db.kontakt.findMany({ where: quelle(sicht, f?.kontakt, BESTAND_KONTAKT), select: { email: true } }),
    db.mieter.findMany({ where: quelle(sicht, f?.mieter, BESTAND_AN_MIETVERHAELTNIS as Prisma.MieterWhereInput), select: { email: true } }),
    f ? Promise.resolve([]) : db.emailRegel.findMany({ select: { muster: true } }),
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

/** Alles, was `ordneZu` braucht, in einem Zug (mit `sicht` nur Ziele im Bereich, ohne Regeln). */
export async function ladeZuordnungsDaten(sicht?: Sicht | null): Promise<ZuordnungsDaten> {
  const f = bereichsFilter(sicht);
  const [verbindungen, regeln, mieter, kontakte, hv] = await Promise.all([
    db.gmailVerbindung.findMany({ select: { adresse: true } }),
    f
      ? Promise.resolve([])
      : db.emailRegel.findMany({
          select: { muster: true, hausverwaltungId: true, wohnobjektId: true, wohnungId: true, mietverhaeltnisId: true },
          orderBy: { erstelltAm: "asc" },
        }),
    db.mieter.findMany({
      where: quelle(sicht, f?.mieter, BESTAND_AN_MIETVERHAELTNIS as Prisma.MieterWhereInput),
      select: { email: true, mietverhaeltnis: { select: { id: true, beginn: true, ende: true } } },
    }),
    db.kontakt.findMany({
      where: quelle(sicht, f?.kontakt, BESTAND_KONTAKT),
      select: { id: true, email: true, mietverhaeltnisId: true, fuerAlleObjekte: true, objekte: { select: { wohnobjektId: true } } },
      orderBy: { erstelltAm: "asc" },
    }),
    db.hausverwaltung.findMany({
      where: quelle(sicht, f?.hv, BESTAND_HAUSVERWALTUNG),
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
    // Ein Kontakt für alle Objekte legt keinen Ort nahe, auch wenn er zusätzlich an genau einem Objekt steht.
    kontakte: kontakte.map(({ objekte, fuerAlleObjekte, ...k }) => ({ ...k, email: norm(k.email), wohnobjektIds: fuerAlleObjekte ? [] : objekte.map((o) => o.wohnobjektId).filter((id) => !f || f.objekte.has(id)) })),
    // Eingeschränkt: „bei genau einem Wohnobjekt auch dieses“ nur unter Objekten mit Änderungsrecht.
    hausverwaltungen: hv.map((h) => ({
      id: h.id,
      email: norm(h.email),
      wohnobjektIds: h.wohnobjekte.map((w) => w.id).filter((id) => !f || f.objekte.has(id)),
    })),
  };
}
