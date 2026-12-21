// Volltextsuche über Dokumente (auch ausgelesenen Text), E-Mails, Stammdaten, Abrechnungen und Buchungen
// (Entwurf Abschnitt 2 und 9). Lesen ab VIEWER; Mieter werden abgelehnt. Die Quellen stehen als Liste in
// src/server/suche/quellen.ts.

import { datumZuEingabe } from "@/lib/datum";
import { bereiteSuchanfrageAuf, gruppiere, zerlegeAuszug, type Abschnitt } from "@/lib/suche";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, hausverwaltungBedingung, ladeSicht, verlangeOrt, verlangeWohnobjekt } from "@/server/access/sicht";
import { db } from "@/server/db";
import { benenneOrte, ladeBereich, ortSchluessel, SUCH_ORT_ARTEN, type OrtAngabe, type SuchOrt, type SuchSicht } from "@/server/suche/orte";
import { QUELLEN, type RohTreffer } from "@/server/suche/quellen";

/** Treffer je Gruppe ohne Quellen-Filter bzw. mit Quellen-Filter; Höchstwert. */
export const ANZAHL_UEBERSICHT = 5;
export const ANZAHL_QUELLE = 25;
export const MAX_ANZAHL = 50;

export interface SuchEingabe {
  q: unknown;
  /** Name einer Quelle (z. B. „dokumente“); leer = alle. */
  quelle?: unknown;
  ort?: SuchOrt | null;
  /** Treffer je Gruppe (1–50). */
  anzahl?: unknown;
}

export interface SuchTreffer {
  quelle: string;
  id: string;
  titel: string;
  untertitel: string | null;
  /** Textauszug in Abschnitten; `treffer` = hervorheben. Fremder Inhalt: nur als Text ausgeben. */
  auszug: Abschnitt[] | null;
  /** „JJJJ-MM-TT“ */
  datum: string | null;
  rang: number;
  ort: OrtAngabe | null;
  link: string;
}

export interface SuchErgebnis {
  anfrage: string;
  quelle: string | null;
  ort: SuchOrt | null;
  gruppen: { quelle: string; bezeichnung: string; treffer: SuchTreffer[]; mehr: boolean }[];
}

function leseAnzahl(roh: unknown, standard: number): number {
  if (roh === undefined || roh === null || roh === "") return standard;
  const n = typeof roh === "number" ? roh : typeof roh === "string" && /^\d{1,3}$/.test(roh.trim()) ? Number(roh) : NaN;
  if (!Number.isInteger(n) || n < 1 || n > MAX_ANZAHL) {
    throw new EingabeFehler({ anzahl: `Bitte eine Zahl von 1 bis ${MAX_ANZAHL} angeben.` }, `Bitte eine Zahl von 1 bis ${MAX_ANZAHL} angeben.`);
  }
  return n;
}

function pruefeOrt(ort: SuchOrt | null | undefined): SuchOrt | null {
  if (!ort) return null;
  if (!(SUCH_ORT_ARTEN as readonly string[]).includes(ort.art) || typeof ort.id !== "string" || !/^[A-Za-z0-9_-]{1,50}$/.test(ort.id)) {
    throw new EingabeFehler({ ort: "Ort unbekannt." }, "Ort unbekannt.");
  }
  return ort;
}

/** Eingeschränkte Sicht (Paket „zugang“) als Id-Listen für die Abfragen der Quellen; null = uneingeschränkt. */
async function suchSicht(akteur: Akteur): Promise<SuchSicht | null> {
  const s = await ladeSicht(akteur);
  const b = s.bereich;
  if (!b) return null;
  const nurIds = (l: { id: string }[]) => l.map((x) => x.id);
  const [mvs, abrechnungen, hvs] = await Promise.all([
    db.mietverhaeltnis.findMany({ where: anWohnungBedingung(s), select: { id: true } }),
    db.abrechnung.findMany({ where: anWohnungBedingung(s), select: { id: true } }),
    db.hausverwaltung.findMany({ where: hausverwaltungBedingung(s), select: { id: true } }),
  ]);
  return {
    wohnobjekte: [...b.objekte.lesen],
    wohnungen: [...b.wohnungen.lesen],
    mietverhaeltnisse: nurIds(mvs),
    abrechnungen: nurIds(abrechnungen),
    hausverwaltungen: nurIds(hvs),
    huellen: [...b.huellen],
    eigentuemer: b.eigentuemerIds,
    nutzerId: s.nutzerId,
  };
}

/** Ein Ort-Filter außerhalb der eingeschränkten Sicht verhält sich wie ein unbekannter Ort (404). */
async function verlangeSuchOrt(akteur: Akteur, ort: SuchOrt) {
  if (ort.art === "wohnobjekt") return verlangeWohnobjekt(akteur, ort.id, "lesen");
  const meldung = ort.art === "wohnung" ? "Diese Wohnung gibt es nicht." : "Dieses Mietverhältnis gibt es nicht.";
  return verlangeOrt(akteur, ort.art === "wohnung" ? { wohnungId: ort.id } : { mietverhaeltnisId: ort.id }, "lesen", meldung);
}

/** Sucht in allen (oder einer) Quelle. Eingabe zu kurz/lang, unbekannte Quelle → EingabeFehler (400). */
export async function suche(akteur: Akteur, eingabe: SuchEingabe): Promise<SuchErgebnis> {
  verlangeLesen(akteur);
  const a = bereiteSuchanfrageAuf(eingabe.q);
  if (!a.ok) throw new EingabeFehler({ q: a.meldung }, a.meldung);
  const quelleName = typeof eingabe.quelle === "string" && eingabe.quelle.trim() ? eingabe.quelle.trim() : null;
  const quellen = quelleName ? QUELLEN.filter((q) => q.name === quelleName) : QUELLEN;
  if (quellen.length === 0) {
    const meldung = `Unbekannte Quelle. Möglich: ${QUELLEN.map((q) => q.name).join(", ")}.`;
    throw new EingabeFehler({ quelle: meldung }, meldung);
  }
  const anzahl = leseAnzahl(eingabe.anzahl, quelleName ? ANZAHL_QUELLE : ANZAHL_UEBERSICHT);
  const ort = pruefeOrt(eingabe.ort);
  const bereich = ort ? await ladeBereich(ort) : null;
  if (ort) await verlangeSuchOrt(akteur, ort);
  const sicht = await suchSicht(akteur);

  const kontext = { text: a.text, woerter: a.woerter, bereich, sicht, zeilen: anzahl + 1 };
  const roh: Record<string, (RohTreffer & { datumIso: string | null })[]> = {};
  // Nacheinander: wenige kleine Abfragen, schont den Verbindungs-Pool.
  for (const q of quellen) {
    roh[q.name] = (await q.suche(kontext)).map((t) => ({ ...t, datumIso: t.datum ? t.datum.toISOString() : null }));
  }
  const gruppen = gruppiere(
    quellen,
    Object.fromEntries(Object.entries(roh).map(([n, l]) => [n, l.map((t) => ({ ...t, datum: t.datumIso }))])),
    anzahl,
  );
  // Eingeschränkte Sicht: erkannte Hausverwaltungen an E-Mails nur nennen, wenn sie sichtbar sind.
  const verweise = gruppen
    .flatMap((g) => g.treffer.flatMap((t) => (t.ort ? [t.ort] : [])))
    .filter((o) => !sicht || o.art !== "hausverwaltung" || sicht.hausverwaltungen.includes(o.id));
  const orte = await benenneOrte(verweise);
  return {
    anfrage: a.text,
    quelle: quelleName,
    ort,
    gruppen: gruppen.map((g) => ({
      quelle: g.quelle,
      bezeichnung: g.bezeichnung,
      mehr: g.mehr,
      treffer: g.treffer.map((t) => ({
        quelle: g.quelle,
        id: t.id,
        titel: t.titel,
        untertitel: t.untertitel,
        auszug: zerlegeAuszug(t.auszug),
        datum: t.datum ? datumZuEingabe(new Date(t.datum)) : null,
        rang: Math.round(t.rang * 10_000) / 10_000,
        ort: t.ort ? (orte.get(ortSchluessel(t.ort)) ?? null) : null,
        link: t.link,
      })),
    })),
  };
}
