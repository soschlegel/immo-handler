// Schon gebucht? (Pakete „konto2“, „abgleich“): lädt die vorhandenen Buchungen zu einem Vorschlag mit ihrem Rest und
// ergänzt den Vorschlag um den Befund. Fachregeln in `src/lib/kontoabgleich/vorhanden.ts`.
//
// Wo gesucht wird:
// 1. Am fachlichen Ort des Vorschlags in seinen Kategorien (Kalenderjahr ±3 Tage; Miete zusätzlich der Folgemonat).
// 2. Paket „abgleich“ – ohne Treffer dort (bzw. ohne genauen Betrag): am selben Ort in allen Kategorien nach genau diesem
//    Betrag. So fällt auf, was anders gebucht ist, als der Umsatz erkannt wurde (Sonderumlage als Instandhaltung,
//    Rechnung als Sonstiges).
// 3. Paket „abgleich“ – Vorschlag ohne Ziel (Darlehensnummer, Vertragsnummer oder Kassenzeichen unbekannt, Umsatz nicht
//    erkannt): über alle Orte, die die Person ändern darf, erst nach genau diesem Betrag, dann nach einer Sammelbuchung der
//    Kategorie. Bis 0.2.141 wurde ohne Ziel gar nicht geprüft; daher fehlten die Hinweise bei Raten, Hausgeld, Grundsteuer
//    und Rechnungen. Der Befund trägt `ortUnsicher`: Der Mensch wählt die Buchung.
// Nicht geprüft werden Kautionen (keine Buchungen) und ihre Weiterleitung.
//
// Rechte: Buchungen außerhalb der Orte, die die Person ändern darf (z. B. am Wohnobjekt einer einzelnen freigegebenen
// Einheit), halten das Buchen weiter auf, erscheinen aber weder als Kandidat noch mit Betrag in der Begründung.

import type { BuchungsKategorie } from "@/lib/finanzen";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { formatiereDatum, plusTage } from "@/lib/datum";
import { restVon } from "@/lib/kontoabgleich/anteile";
import type { Grund, Vorschlag } from "@/lib/kontoabgleich/typen";
import { findeGleichenBetrag, grenzMonat, MAX_FENSTER_TAGE, pruefeVorhanden, sammelbuchungen, type Teil, type VorhBuchung, type VorhErgebnis } from "@/lib/kontoabgleich/vorhanden";
import { monatText } from "@/lib/mietkonto/stufen";
import { BESTAND_OBJEKT_ODER_WOHNUNG } from "@/server/access/bestand";
import type { Akteur } from "@/server/access/regeln";
import { istEingeschraenkt, ladeSicht, objektOderWohnungBedingung, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import { aufteilungFuerMietzahlung } from "@/server/dienste/mietkonto-schreiben";
import type { Prisma } from "@/generated/prisma/client";
import { verknuepftJe } from "./anteile";
import type { UmsatzKern } from "./buchen";

/** Höchstens so viele Kandidaten bei einer Suche über alle Orte. */
const MAX_KANDIDATEN = 20;

const richtung = (betragCent: number) => (betragCent > 0 ? ("EINNAHME" as const) : ("AUSGABE" as const));

/**
 * Einheit samt ihrem Wohnobjekt (Entscheidung des Eigentümers vom 23.12.2026): Buchungen, die am Objekt selbst stehen
 * (ohne Einheit), zählen für jede Einheit des Objekts mit – z. B. Jahreszinsen am Objekt, Rate an der Einheit.
 */
async function einheitMitObjekt(wohnungId: string): Promise<Prisma.BuchungWhereInput> {
  const w = await db.wohnung.findUnique({ where: { id: wohnungId }, select: { wohnobjektId: true } });
  return w ? { OR: [{ wohnungId }, { wohnungId: null, wohnobjektId: w.wohnobjektId }] } : { wohnungId };
}

/** Ort einer Handbuchung, die zum Vorschlag passen würde (Paket „konto2“: fachlicher Ort, siehe vorhanden.ts). */
async function suchOrt(v: Vorschlag): Promise<Prisma.BuchungWhereInput | null> {
  const z = v.ziel;
  switch (v.art) {
    case "MIETE":
    case "MIETE_MIT_NACHZAHLUNG":
    case "NK_ABRECHNUNG": {
      if (!z.mietverhaeltnisId) return null;
      const wohnungId = z.wohnungId ?? (await db.mietverhaeltnis.findUnique({ where: { id: z.mietverhaeltnisId }, select: { wohnungId: true } }))?.wohnungId;
      if (!wohnungId) return null;
      // dasselbe Mietverhältnis bzw. Handbuchungen an der Einheit ohne Mietverhältnis
      return { wohnungId, OR: [{ mietverhaeltnisId: z.mietverhaeltnisId }, { mietverhaeltnisId: null }] };
    }
    case "DARLEHEN": {
      if (!z.darlehenId) return null;
      const d = await db.darlehen.findUnique({ where: { id: z.darlehenId }, select: { wohnobjektId: true, wohnungId: true } });
      if (!d) return null;
      return d.wohnungId ? einheitMitObjekt(d.wohnungId) : { wohnobjektId: d.wohnobjektId };
    }
    case "HAUSGELD":
    case "SONDERUMLAGE":
    case "WEG_ERGEBNIS":
    case "GRUNDSTEUER":
      return z.wohnungId ? einheitMitObjekt(z.wohnungId) : null;
    default:
      return z.wohnungId ? einheitMitObjekt(z.wohnungId) : z.wohnobjektId ? { wohnobjektId: z.wohnobjektId } : null;
  }
}

/** Teile des Umsatzes je Kategorie (vorhanden.ts). */
export function teileVon(u: UmsatzKern, v: Vorschlag): Teil[] {
  const z = v.ziel;
  const betrag = Math.abs(u.betragCent);
  switch (v.art) {
    case "MIETE":
      return [{ kategorie: "MIETE", betragCent: betrag }, { kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betragCent: 0 }];
    case "MIETE_MIT_NACHZAHLUNG":
      return [
        { kategorie: "MIETE", betragCent: z.mieteCent ?? betrag },
        { kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betragCent: 0 },
        { kategorie: "NEBENKOSTEN_ABRECHNUNG", betragCent: z.nachzahlungCent ?? 0 },
      ];
    case "NK_ABRECHNUNG":
      return [{ kategorie: "NEBENKOSTEN_ABRECHNUNG", betragCent: betrag }];
    case "DARLEHEN":
      return z.zinsCent !== undefined && z.tilgungCent !== undefined
        ? [{ kategorie: "DARLEHENSZINSEN", betragCent: z.zinsCent }, { kategorie: "TILGUNG", betragCent: z.tilgungCent }]
        : [{ kategorie: "DARLEHENSZINSEN", betragCent: betrag }, { kategorie: "TILGUNG", betragCent: betrag }];
    case "HAUSGELD":
    case "WEG_ERGEBNIS":
      return [{ kategorie: "HAUSGELD", betragCent: betrag }];
    case "SONDERUMLAGE":
      return [{ kategorie: z.kategorie === "HAUSGELD" ? "HAUSGELD" : "INSTANDHALTUNG", betragCent: betrag }];
    case "GRUNDSTEUER":
      return [{ kategorie: "GRUNDSTEUER", betragCent: betrag }];
    case "BUCHUNG":
      return z.kategorie ? [{ kategorie: z.kategorie, betragCent: betrag }] : [];
    default:
      return [];
  }
}

/** Buchungen mit Rest laden; `akteur` (eingeschränkt) markiert, was die Person nicht ändern darf. */
async function lade(where: Prisma.BuchungWhereInput, akteur: Akteur | undefined): Promise<VorhBuchung[]> {
  const roh = await db.buchung.findMany({
    where,
    select: { id: true, betragCent: true, datum: true, kategorie: true, beschreibung: true, wohnungId: true, wohnobjektId: true, mietverhaeltnisId: true },
    orderBy: [{ datum: "asc" }, { id: "asc" }],
  });
  if (roh.length === 0) return [];
  const ids = roh.map((b) => b.id);
  const verknuepft = await verknuepftJe(db, ids);
  let erlaubt: Set<string> | null = null;
  if (akteur && istEingeschraenkt(akteur)) {
    const s = await ladeSicht(akteur);
    erlaubt = new Set((await db.buchung.findMany({ where: undBereich({ id: { in: ids } }, objektOderWohnungBedingung(s, "aendern")), select: { id: true } })).map((b) => b.id));
  }
  return roh.map(({ wohnungId, wohnobjektId, ...b }) => ({
    ...b,
    restCent: restVon(b.betragCent, verknuepft.get(b.id) ?? 0),
    ort: wohnungId ? `wohnung:${wohnungId}` : `wohnobjekt:${wohnobjektId}`,
    ...(erlaubt && !erlaubt.has(b.id) ? { verdeckt: true } : {}),
  }));
}

const fenster = (d: Date, tage: number) => ({ gte: plusTage(d, -tage), lte: plusTage(d, tage) });

function mitGleichemBetrag(r: VorhErgebnis | null, m: VorhBuchung[]): VorhErgebnis {
  const basis: VorhErgebnis = r ?? { befund: null, kandidaten: [], monat: null, jahresbetrag: null, doppelzahlung: null };
  return { ...basis, befund: basis.befund ?? "gleicher_betrag", kandidaten: m.map((b) => b.id), gleicherBetrag: m[0], exakt: true, ausgeschoepft: null };
}

const LEER: VorhErgebnis = { befund: null, kandidaten: [], monat: null, jahresbetrag: null, doppelzahlung: null };

export interface PruefOptionen {
  /** Zeile einer Grundsteuer-Aufteilung: erfasste Jahres-Grundsteuer der Einheit */
  jahresCent?: number;
  /** für die Suche ohne Ziel und das Verdecken fremder Buchungen (fehlt = nur am Ort des Vorschlags) */
  akteur?: Akteur;
}

/** Schon gebucht? (siehe Dateikopf). Null, wenn nichts zu prüfen ist (Kaution bzw. ohne Ziel und ohne Akteur). */
export async function pruefeSchonGebucht(u: UmsatzKern, v: Vorschlag, p: PruefOptionen = {}): Promise<VorhErgebnis | null> {
  if (v.art === "KAUTION" || v.art === "KAUTION_WEITERLEITUNG") return null;
  const ort = await suchOrt(v);
  const jahr = u.datum.getUTCFullYear();
  // Regel 3 mit der Viertelrate des Jahresbetrags: Paket „konto3“ für eine Zeile einer Grundsteuer-Aufteilung
  // (`p.jahresCent`), Paket „sperre“ auch für einen nicht aufgeteilten Grundsteuer-Umsatz an einer Einheit mit erfasster
  // Jahres-Grundsteuer des Umsatzjahres. Ohne erfassten Jahresbetrag und für andere Kategorien bleibt die Regel.
  let jahresCent = p.jahresCent;
  const ohneJahr = teileVon(u, v);
  if (jahresCent === undefined && v.ziel.wohnungId && ohneJahr.some((t) => t.kategorie === "GRUNDSTEUER")) {
    const g = await db.grundsteuer.findUnique({ where: { wohnungId_jahr: { wohnungId: v.ziel.wohnungId, jahr } }, select: { betragCent: true } });
    if (g && g.betragCent > 0) jahresCent = g.betragCent;
  }
  const teile = ohneJahr.map((t) => (jahresCent !== undefined && t.kategorie === "GRUNDSTEUER" ? { ...t, jahresCent } : t));
  if (!ort) return p.akteur ? ueberAlleOrte(u, teile, p.akteur) : null;

  let r: VorhErgebnis | null = null;
  let geladen: VorhBuchung[] = [];
  if (teile.length > 0) {
    const kategorien = teile.map((t) => t.kategorie);
    // Darlehensrate: das Entgelt der Bank steht oft als „Sonstiges“ daneben
    if (v.art === "DARLEHEN") kategorien.push("SONSTIGE");
    const miete = v.art === "MIETE" || v.art === "MIETE_MIT_NACHZAHLUNG";
    geladen = await lade(
      {
        ...ort,
        kategorie: { in: kategorien as BuchungsKategorie[] },
        art: richtung(u.betragCent),
        // Kalenderjahr plus ±3 Tage über den Jahreswechsel; bei Miete den ganzen Folgemonat (Zahlung Ende Dezember)
        datum: { gte: plusTage(new Date(Date.UTC(jahr, 0, 1)), -3), lte: plusTage(new Date(Date.UTC(jahr, 11, 31)), miete ? 31 : 3) },
      },
      p.akteur,
    );
    r = pruefeVorhanden(u, teile, geladen, miete && u.betragCent > 0 ? await mietMonate(u, v) : undefined);
  }
  if (!r?.befund || (r.befund !== "jahresbetrag" && !r.exakt)) {
    const nah = await lade({ ...ort, art: richtung(u.betragCent), datum: fenster(u.datum, MAX_FENSTER_TAGE) }, p.akteur);
    geladen = [...geladen, ...nah];
    const gleich = findeGleichenBetrag(u, nah);
    if (gleich.length > 0) r = mitGleichemBetrag(r, gleich);
  }
  if (!r) return LEER;
  const verdeckt = new Set(geladen.filter((b) => b.verdeckt).map((b) => b.id));
  return verdeckt.size === 0 ? r : { ...r, kandidaten: r.kandidaten.filter((id) => !verdeckt.has(id)) };
}

/** Miete: Monat, auf den die Zahlung nach dem Mietkonto fiele, und Monat, für den sie gilt. */
async function mietMonate(u: UmsatzKern, v: Vorschlag): Promise<{ ersterMonat: string | null; zielMonat: string } | undefined> {
  const mvId = v.ziel.mietverhaeltnisId!;
  const zielMonat = await zielMonatVon(mvId, u.datum);
  try {
    const t = await aufteilungFuerMietzahlung(mvId, v.art === "MIETE" ? u.betragCent : (v.ziel.mieteCent ?? u.betragCent));
    return { ersterMonat: t.monate.find((m) => m.schluessel !== "anfang")?.schluessel ?? null, zielMonat };
  } catch {
    return { ersterMonat: null, zielMonat };
  }
}

/** In den letzten fünf Tagen gilt eine Zahlung für den Folgemonat – nur, wenn das Mietverhältnis dann noch läuft. */
export async function zielMonatVon(mietverhaeltnisId: string, datum: Date): Promise<string> {
  const eigener = datum.toISOString().slice(0, 7);
  const grenze = grenzMonat(datum);
  if (grenze === eigener) return eigener;
  const mv = await db.mietverhaeltnis.findUnique({ where: { id: mietverhaeltnisId }, select: { ende: true } });
  return mv?.ende && mv.ende.getTime() < new Date(`${grenze}-01T00:00:00Z`).getTime() ? eigener : grenze;
}

/** Schritt 3 (siehe Dateikopf): ohne Ziel über alle Orte mit Änderungsrecht (nur Bestand). */
async function ueberAlleOrte(u: UmsatzKern, teile: readonly Teil[], akteur: Akteur): Promise<VorhErgebnis> {
  const bereich = objektOderWohnungBedingung(await ladeSicht(akteur), "aendern");
  const nah = await lade(undBereich({ art: richtung(u.betragCent), datum: fenster(u.datum, MAX_FENSTER_TAGE), AND: [BESTAND_OBJEKT_ODER_WOHNUNG] }, bereich), undefined);
  const gleich = findeGleichenBetrag(u, nah);
  if (gleich.length > 0) return { ...mitGleichemBetrag(null, gleich), ortUnsicher: true };
  // Sammelbuchungen nur bei Arten mit laufenden Zahlungen an einem Ort (eine Miete braucht ihr Mietverhältnis)
  const kategorien = teile.map((t) => t.kategorie).filter((k) => k === "DARLEHENSZINSEN" || k === "TILGUNG" || k === "HAUSGELD" || k === "GRUNDSTEUER");
  if (kategorien.length === 0) return LEER;
  const jahr = u.datum.getUTCFullYear();
  const alle = await lade(
    undBereich({ art: richtung(u.betragCent), kategorie: { in: kategorien as BuchungsKategorie[] }, datum: { gte: new Date(Date.UTC(jahr, 0, 1)), lte: new Date(Date.UTC(jahr, 11, 31)) }, AND: [BESTAND_OBJEKT_ODER_WOHNUNG] }, bereich),
    undefined,
  );
  // je Ort; Grundsteuer auch über mehrere Einheiten zusammen (eine Lastschrift für mehrere Wohnungen)
  const orte = kategorien.includes("GRUNDSTEUER") ? [alle] : [...new Set(alle.map((b) => b.ort))].map((o) => alle.filter((b) => b.ort === o));
  const suche = (f: (b: VorhBuchung) => boolean) => orte.flatMap((liste) => sammelbuchungen(Math.abs(u.betragCent), teile, liste.filter(f)));
  const sammel = suche((b) => b.restCent! > 0);
  if (sammel.length === 0) return { ...LEER, ausgeschoepft: suche((b) => b.restCent === 0)[0] ?? null };
  return { ...LEER, befund: "jahresbetrag", jahresbetrag: sammel[0], kandidaten: sammel.slice(0, MAX_KANDIDATEN).map((b) => b.id), ortUnsicher: true };
}

const name = (k: string) => KATEGORIE_BEZEICHNUNG[k as BuchungsKategorie] ?? k;

/** Codes, die `mitBefund` bzw. die Prüfung je Zeile setzt (beim Neuberechnen fallen sie zuerst weg). */
export const BEFUND_GRUENDE = new Set<Grund["code"]>(["vorhandene_buchung", "schon_gebucht_monat", "jahresbetrag", "doppelzahlung", "gleicher_betrag", "jahresbetrag_ausgeschoepft", "ort_unsicher"]);

/** Vorschlag um den Befund ergänzen: nie sicher, Begründung vorn, Kandidaten zum Verknüpfen. */
export function mitBefund(v: Vorschlag, r: VorhErgebnis | null, datum: Date): Vorschlag {
  if (!r) return v;
  if (!r.befund && r.kandidaten.length === 0 && !r.ausgeschoepft) return v;
  const gruende: Grund[] = [];
  const cent = (b: VorhBuchung) => (b.verdeckt ? {} : { cent: b.betragCent });
  const mm = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
  const monatName = (k: string) => monatText(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1);
  if (r.doppelzahlung) gruende.push({ code: "doppelzahlung", wert: `${monatName(r.doppelzahlung.grenzMonat)}|${monatName(r.doppelzahlung.ersterMonat)}` });
  if (r.monat) gruende.push({ code: "schon_gebucht_monat", wert: mm(r.monat.datum), ...cent(r.monat) });
  if (r.jahresbetrag && (!r.exakt || r.befund === "jahresbetrag")) gruende.push({ code: "jahresbetrag", jahr: datum.getUTCFullYear(), wert: name(r.jahresbetrag.kategorie), ...cent(r.jahresbetrag) });
  if (r.gleicherBetrag && r.befund === "gleicher_betrag") {
    const b = r.gleicherBetrag;
    gruende.push(b.verdeckt ? { code: "gleicher_betrag" } : { code: "gleicher_betrag", wert: `${name(b.kategorie)} vom ${formatiereDatum(b.datum)}`, cent: r.kandidaten.length > 1 ? undefined : b.restCent });
  }
  if (r.ausgeschoepft && !r.befund) gruende.push({ code: "jahresbetrag_ausgeschoepft", jahr: r.ausgeschoepft.datum.getUTCFullYear(), wert: name(r.ausgeschoepft.kategorie), ...cent(r.ausgeschoepft) });
  if (r.befund && r.ortUnsicher) gruende.push({ code: "ort_unsicher" });
  return {
    ...v,
    // auch bei ausgeschöpfter Jahresbuchung: Eine weitere passende Rate bucht die App nicht von selbst
    sicher: r.befund || r.ausgeschoepft ? false : v.sicher,
    ...(r.befund ? { befund: r.befund } : {}),
    ...(r.befund && r.ortUnsicher ? { ortUnsicher: true } : {}),
    vorhandene: r.kandidaten.length > 0 ? r.kandidaten : v.vorhandene,
    gruende: [...gruende, ...v.gruende],
  };
}
