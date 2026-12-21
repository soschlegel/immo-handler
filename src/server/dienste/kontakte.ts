// Kontakte: Ansprechpartner mit Rolle am Wohnobjekt (WEG-Verwaltung, Hausmeister …) oder am Mietverhältnis
// (Bürge, Betreuer …). Genau ein Ort je Kontakt; der Ort wird beim Anlegen festgelegt und ändert sich nicht.

import {
  KONTAKT_ROLLE_BEZEICHNUNG,
  rolleErlaubt,
  sortiereKontakte,
  type KontaktOrt,
  type KontaktRolle,
} from "@/lib/kontakt-rolle";
import { kontaktFreigabeErlaubt, MELDUNG_FREIGABE_KONTAKT } from "@/lib/mieter-freigabe";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeHuellenOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { markiereEmailHerkunft } from "@/server/gmail/adress-herkunft";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { kontaktSchema } from "./kontakt-schemata";

const UNBEKANNT = "Diesen Kontakt gibt es nicht.";
export const MELDUNG_ORT = "Bitte genau einen Ort angeben: Wohnobjekt oder Mietverhältnis.";

export interface KontaktOrtAngabe {
  art: KontaktOrt;
  id: string;
}

const ORT_NAME: Record<KontaktOrt, string> = { wohnobjekt: "am Wohnobjekt", mietverhaeltnis: "am Mietverhältnis" };

/** Bereich (Paket „zugang“): Kontakte am Wohnobjekt gehören zur Hülle, die am Mietverhältnis folgen seiner Einheit. */
function verlangeKontaktOrt(akteur: Akteur, ort: KontaktOrtAngabe, recht: "lesen" | "aendern", meldung404: string) {
  return verlangeHuellenOrt(akteur, ortFelder(ort), recht, meldung404);
}

function ortFelder(ort: KontaktOrtAngabe) {
  return ort.art === "wohnobjekt" ? { wohnobjektId: ort.id } : { mietverhaeltnisId: ort.id };
}

function ortVon(k: { wohnobjektId: string | null; mietverhaeltnisId: string | null }): KontaktOrtAngabe {
  if (k.wohnobjektId) return { art: "wohnobjekt", id: k.wohnobjektId };
  return { art: "mietverhaeltnis", id: k.mietverhaeltnisId as string };
}

function gueltigeId(wert: unknown): string | null {
  return typeof wert === "string" && /^[A-Za-z0-9_-]{1,50}$/.test(wert.trim()) ? wert.trim() : null;
}

/** Ort aus `wohnobjektId` / `mietverhaeltnisId` der Eingabe; genau eines muss gesetzt sein. */
export function leseKontaktOrt(eingabe: unknown): KontaktOrtAngabe {
  const e = typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>) : {};
  const gesetzt = (w: unknown) => w !== undefined && w !== null && w !== "";
  const kandidaten: [KontaktOrt, unknown][] = [
    ["wohnobjekt", e.wohnobjektId],
    ["mietverhaeltnis", e.mietverhaeltnisId],
  ];
  const angegeben = kandidaten.filter(([, w]) => gesetzt(w));
  const id = angegeben.length === 1 ? gueltigeId(angegeben[0][1]) : null;
  if (!id) throw new EingabeFehler({ ort: MELDUNG_ORT }, MELDUNG_ORT);
  return { art: angegeben[0][0], id };
}

/** Prüft, dass der Ort existiert; wirft NichtGefundenFehler. */
async function pruefeOrt(tx: Tx | typeof db, ort: KontaktOrtAngabe) {
  const gefunden =
    ort.art === "wohnobjekt"
      ? await tx.wohnobjekt.findUnique({ where: { id: ort.id }, select: { id: true } })
      : await tx.mietverhaeltnis.findUnique({ where: { id: ort.id }, select: { id: true } });
  if (!gefunden) {
    throw new NichtGefundenFehler(
      ort.art === "wohnobjekt" ? "Dieses Wohnobjekt gibt es nicht." : "Dieses Mietverhältnis gibt es nicht.",
    );
  }
}

function pruefeFreigabe(fuerMieter: boolean | undefined, ort: KontaktOrt) {
  if (fuerMieter && !kontaktFreigabeErlaubt(ort)) throw new EingabeFehler({ fuerMieter: MELDUNG_FREIGABE_KONTAKT });
}

function pruefeRolle(rolle: KontaktRolle, ort: KontaktOrt) {
  if (!rolleErlaubt(rolle, ort)) {
    throw new EingabeFehler({
      rolle: `Die Rolle „${KONTAKT_ROLLE_BEZEICHNUNG[rolle]}“ ist ${ORT_NAME[ort]} nicht vorgesehen.`,
    });
  }
}

/** Kontakte eines Orts, nach Rolle (feste Reihenfolge) und Name sortiert. */
export async function listeKontakte(akteur: Akteur, ort: KontaktOrtAngabe) {
  verlangeLesen(akteur);
  await pruefeOrt(db, ort);
  await verlangeKontaktOrt(akteur, ort, "lesen", ort.art === "wohnobjekt" ? "Dieses Wohnobjekt gibt es nicht." : "Dieses Mietverhältnis gibt es nicht.");
  return sortiereKontakte(await db.kontakt.findMany({ where: ortFelder(ort) }));
}

export async function holeKontakt(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const k = await db.kontakt.findUnique({ where: { id } });
  if (!k) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeKontaktOrt(akteur, ortVon(k), "lesen", UNBEKANNT);
  return k;
}

/** `eingabe` enthält die Felder und genau einen Ort (`wohnobjektId` oder `mietverhaeltnisId`). */
export async function legeKontaktAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const ort = leseKontaktOrt(eingabe);
  const daten = pruefe(kontaktSchema, eingabe);
  pruefeRolle(daten.rolle, ort.art);
  pruefeFreigabe(daten.fuerMieter, ort.art);
  await verlangeKontaktOrt(akteur, ort, "aendern", ort.art === "wohnobjekt" ? "Dieses Wohnobjekt gibt es nicht." : "Dieses Mietverhältnis gibt es nicht.");
  return db.$transaction(async (tx) => {
    await pruefeOrt(tx, ort);
    const k = await tx.kontakt.create({
      data: { ...daten, fuerMieter: daten.fuerMieter ?? false, ...ortFelder(ort), ...markiereEmailHerkunft(akteur, undefined, daten.email) },
    });
    await auditEintrag(tx, akteur, "anlegen", "Kontakt", k.id, { ...ortFelder(ort), rolle: k.rolle, name: k.name || k.firma });
    return k;
  });
}

/** Ändert alle Felder außer dem Ort (Ortsangaben in der Eingabe werden nicht beachtet). */
export async function aendereKontakt(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(kontaktSchema, eingabe);
  return db.$transaction(async (tx) => {
    const alt = await tx.kontakt.findUnique({ where: { id }, select: { wohnobjektId: true, mietverhaeltnisId: true, email: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeKontaktOrt(akteur, ortVon(alt), "aendern", UNBEKANNT);
    pruefeRolle(daten.rolle, ortVon(alt).art);
    pruefeFreigabe(daten.fuerMieter, ortVon(alt).art);
    const { count } = await tx.kontakt.updateMany({
      where: { id, version },
      data: { ...daten, ...markiereEmailHerkunft(akteur, alt.email, daten.email), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.kontakt.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Kontakt", id, { felder: Object.keys(daten), rolle: daten.rolle });
    return tx.kontakt.findUniqueOrThrow({ where: { id } });
  });
}

/** Löschen ab EDITOR über die Web-Sitzung (ein Kontakt ist eine Unterangabe wie ein Mieter); nie über Keys. */
export async function loescheKontakt(akteur: Akteur, id: string): Promise<KontaktOrtAngabe> {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const k = await tx.kontakt.findUnique({ where: { id } });
    if (!k) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeKontaktOrt(akteur, ortVon(k), "aendern", UNBEKANNT);
    await tx.kontakt.delete({ where: { id } });
    const ort = ortVon(k);
    await auditEintrag(tx, akteur, "loeschen", "Kontakt", id, { ...ortFelder(ort), rolle: k.rolle, name: k.name || k.firma });
    return ort;
  });
}
