// Verträge (Versicherungen, Versorger, Wartung …) am Wohnobjekt, an einer Wohnung oder übergreifend (ohne Ort).
// Der Ort ist nach dem Anlegen fest. Beleg: bei einem Ort ein Dokument dieses Orts (wie bei Buchungen), ohne Ort
// ein beliebiges Dokument. Kündigungstermin und „handeln bis“ rechnet src/lib/vertraege.ts. Lesen ab VIEWER,
// Anlegen und Ändern ab EDITOR, Löschen als Unterangabe (Web-Sitzung ab EDITOR, nie über Keys).

import type { Prisma } from "@/generated/prisma/client";
import { heute as heuteBerechnen } from "@/lib/datum";
import { istVertragsKategorie, terminFehler, vertragsStand, VERTRAGS_KATEGORIEN, type VertragsKategorie } from "@/lib/vertraege";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { istEingeschraenkt, ladeSicht, objektOderWohnungBedingung, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { fuehreVertragsHinweisNachInTx } from "@/server/erinnerungen/vertrag-entscheidung";
import { vertragSchema, type VertragDaten } from "./aufgaben-schemata";
import { finanzOrtFelder, leseFinanzOrt, pruefeBeleg, pruefeFinanzOrt, type FinanzOrt, verlangeFinanzOrt } from "./finanz-ort";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { seitenLage } from "./blatt";

const UNBEKANNT = "Diesen Vertrag gibt es nicht.";
export const PRO_SEITE = 50;

const MIT_BEZUG = {
  wohnobjekt: { select: { id: true, name: true } },
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
  dokument: { select: { id: true, titel: true } },
} satisfies Prisma.VertragInclude;

export interface VertragsFilter {
  kategorie?: VertragsKategorie;
  /** genau dieser Ort (bei einem Wohnobjekt nur die Verträge am Objekt) */
  ort?: FinanzOrt;
  /** nur Verträge ohne Ort */
  uebergreifend?: boolean;
  /** nur Verträge mit Kündigungstermin heute bis heute + 90 Tage und ohne Entscheidung dagegen (`stand.handeln`) */
  handeln?: boolean;
  seite?: number;
  proSeite?: number;
  /** statt `seite`: ab diesem Eintrag (REST/MCP, Paket „pflege3“) */
  offset?: number;
}

const gesetzt = (w: unknown) => w !== undefined && w !== null && w !== "";

/** Ort aus `ort` bzw. `wohnobjektId`/`wohnungId`; keine Angabe = übergreifend (null). */
export function leseVertragsOrt(eingabe: unknown): FinanzOrt | null {
  const e = typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>) : {};
  if (!gesetzt(e.ort) && !gesetzt(e.wohnobjektId) && !gesetzt(e.wohnungId)) return null;
  return leseFinanzOrt(e);
}

function ortFelder(ort: FinanzOrt | null) {
  return ort ? finanzOrtFelder(ort) : { wohnobjektId: null, wohnungId: null };
}

/** Ort eines gespeicherten Vertrags (null = übergreifend). */
export function vertragsOrtVon(v: { wohnobjektId: string | null; wohnungId: string | null }): FinanzOrt | null {
  if (v.wohnobjektId) return { art: "wohnobjekt", id: v.wohnobjektId };
  if (v.wohnungId) return { art: "wohnung", id: v.wohnungId };
  return null;
}

/**
 * Verträge nach Filter mit Stand am heutigen Tag (nächstes Ende, Kündigung bis, handeln), seitenweise, und Summe
 * der Jahreskosten über alle Treffer. Gerechnet wird im Speicher (wenige Verträge je Bestand). Sortierung: mit
 * `handeln` nach Kündigungstermin, sonst nach Kategorie und Name.
 */
export async function listeVertraege(akteur: Akteur, f: VertragsFilter = {}) {
  verlangeLesen(akteur);
  if (f.ort) {
    await verlangeFinanzOrt(akteur, f.ort, "lesen");
  }
  const heute = heuteBerechnen();
  // Eingeschränkte Sicht (Paket „zugang“): nur Verträge an Orten des Bereichs; übergreifende Verträge gehören zu keinem.
  const where: Prisma.VertragWhereInput = undBereich<Prisma.VertragWhereInput>(
    {
      ...(f.kategorie ? { kategorie: f.kategorie } : {}),
      ...(f.ort ? finanzOrtFelder(f.ort) : {}),
      ...(f.uebergreifend ? { wohnobjektId: null, wohnungId: null } : {}),
    },
    objektOderWohnungBedingung(await ladeSicht(akteur)),
  );
  const alle = (await db.vertrag.findMany({ where, include: MIT_BEZUG, orderBy: [{ kategorie: "asc" }, { name: "asc" }, { erstelltAm: "asc" }, { id: "asc" }] }))
    .map((v) => ({ ...v, stand: vertragsStand(v, heute) }))
    .filter((v) => !f.handeln || v.stand.handeln);
  if (f.handeln) alle.sort((a, b) => a.stand.kuendigungBis!.getTime() - b.stand.kuendigungBis!.getTime());
  const proSeite = Math.min(Math.max(f.proSeite ?? PRO_SEITE, 1), 200);
  const gesamt = alle.length;
  const seiten = Math.max(1, Math.ceil(gesamt / proSeite));
  const { seite, ab } = seitenLage(f, proSeite, seiten);
  const summeJahreskostenCent = alle.reduce((s, v) => s + (v.jahreskostenCent ?? 0), 0);
  return { eintraege: alle.slice(ab, ab + proSeite), gesamt, seite, seiten, ab, proSeite, summeJahreskostenCent };
}

export async function holeVertrag(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const v = await db.vertrag.findUnique({ where: { id }, include: MIT_BEZUG });
  if (!v) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, v, "lesen", UNBEKANNT);
  return { ...v, stand: vertragsStand(v, heuteBerechnen()) };
}

/** „Diesmal nicht kündigen“ gilt nur für den geltenden Termin; ein schon gespeicherter Tag hält andere Änderungen nicht auf. */
function pruefeTermin(daten: VertragDaten, gespeichert: Date | null = null): void {
  if (daten.nichtKuendigenTermin?.getTime() === gespeichert?.getTime()) return;
  const falsch = terminFehler(daten, daten.nichtKuendigenTermin, heuteBerechnen());
  if (falsch) throw new EingabeFehler({ nichtKuendigenTermin: falsch });
}

/** `eingabe` enthält die Felder und höchstens einen Ort (`ort`, `wohnobjektId` oder `wohnungId`). */
export async function legeVertragAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const ort = leseVertragsOrt(eingabe);
  const daten = pruefe(vertragSchema, eingabe);
  pruefeTermin(daten);
  if (ort) {
    await verlangeFinanzOrt(akteur, ort, "aendern");
  } else if (istEingeschraenkt(akteur)) {
    throw new EingabeFehler({ ort: "Bitte ein Wohnobjekt oder eine Einheit wählen." });
  }
  return db.$transaction(async (tx) => {
    if (ort) await pruefeFinanzOrt(tx, ort);
    await pruefeBeleg(tx, ort, daten.dokumentId);
    const v = await tx.vertrag.create({ data: { ...daten, ...ortFelder(ort) } });
    await auditEintrag(tx, akteur, "anlegen", "Vertrag", v.id, { ...ortFelder(ort), kategorie: v.kategorie, name: v.name });
    return v;
  });
}

/** Ersetzt alle Felder außer dem Ort; ein gewechselter Beleg wird gegen den gespeicherten Ort geprüft. */
export async function aendereVertrag(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(vertragSchema, eingabe);
  return db.$transaction(async (tx) => {
    const alt = await tx.vertrag.findUnique({ where: { id }, select: { wohnobjektId: true, wohnungId: true, dokumentId: true, ende: true, kuendigungsfristMonate: true, verlaengerungMonate: true, sollWeiterlaufen: true, nichtKuendigenTermin: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, alt, "aendern", UNBEKANNT);
    await pruefeBeleg(tx, vertragsOrtVon(alt), daten.dokumentId, alt.dokumentId);
    pruefeTermin(daten, alt.nichtKuendigenTermin);
    const { count } = await tx.vertrag.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.vertrag.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Vertrag", id, { felder: Object.keys(daten) });
    const neu = await tx.vertrag.findUniqueOrThrow({ where: { id } });
    await fuehreVertragsHinweisNachInTx(tx, id, alt, neu);
    return neu;
  });
}

export async function loescheVertrag(akteur: Akteur, id: string): Promise<FinanzOrt | null> {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const v = await tx.vertrag.findUnique({ where: { id } });
    if (!v) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, v, "aendern", UNBEKANNT);
    await tx.vertrag.delete({ where: { id } });
    const ort = vertragsOrtVon(v);
    await auditEintrag(tx, akteur, "loeschen", "Vertrag", id, { ...ortFelder(ort), name: v.name });
    return ort;
  });
}

/**
 * Liest Filter aus Texten (`kategorie`, `ort` als „wohnung:id“ oder „ohne“, `wohnobjekt`/`wohnung` als Id,
 * `handeln` als true/ja, `seite`). Leere Werte gelten als nicht gesetzt; Ungültiges → EingabeFehler.
 */
export function leseVertragsFilter(roh: Record<string, unknown>): VertragsFilter {
  const text = (k: string) => (typeof roh[k] === "string" ? (roh[k] as string).trim() : typeof roh[k] === "boolean" ? String(roh[k]) : "");
  const fehler: Record<string, string> = {};
  const f: VertragsFilter = {};
  const kategorie = text("kategorie");
  if (kategorie) {
    if (istVertragsKategorie(kategorie)) f.kategorie = kategorie;
    else fehler.kategorie = `Bitte eine Kategorie angeben: ${VERTRAGS_KATEGORIEN.join(", ")}.`;
  }
  if (text("ort") === "ohne") f.uebergreifend = true;
  else {
    const ortAngaben = { ort: text("ort"), wohnobjektId: text("wohnobjekt"), wohnungId: text("wohnung") };
    if (ortAngaben.ort || ortAngaben.wohnobjektId || ortAngaben.wohnungId) {
      try {
        f.ort = leseFinanzOrt(ortAngaben);
      } catch {
        fehler.ort = "Höchstens ein Ort: wohnobjekt oder wohnung (Id).";
      }
    }
  }
  const handeln = text("handeln").toLowerCase();
  if (handeln) {
    if (handeln === "true" || handeln === "ja") f.handeln = true;
    else if (handeln !== "false" && handeln !== "nein") fehler.handeln = "Bitte true oder false angeben.";
  }
  const seite = text("seite");
  if (seite && /^\d{1,6}$/.test(seite)) f.seite = Number(seite);
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler, Object.values(fehler)[0]);
  return f;
}
