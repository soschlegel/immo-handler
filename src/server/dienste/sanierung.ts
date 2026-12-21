// Zustand und Sanierung (Paket „kauf3“): Zustand je Bauteil am Wohnobjekt (Kandidat oder Bestand), Schätzung als
// Spanne aus den Richtwerten (`src/lib/sanierung/`), möglicherweise greifende Pflichten beim Eigentümerwechsel.
//
// Rechte wie Einträge am Objekt (`amObjektBedingung`/`verlangeOrt` mit `wohnobjektId`): lesen ab VIEWER, setzen ab
// EDITOR (auch per Schreib-Key über REST/MCP). Ein Bauteil hat höchstens eine Zeile je Objekt; `baseVersion` 0 heißt
// „noch nicht gespeichert“ (Anlegen), sonst die gelesene Version (409 bei Konflikt). Ergebnisse werden nie gespeichert.

import { z } from "zod";
import { heute } from "@/lib/datum";
import { BAUTEIL_KENNUNGEN, RICHTWERTE_STAND } from "@/lib/sanierung/bauteile";
import { HINWEIS_PFLICHTEN, HINWEIS_WEG, moeglichePflichten, PFLICHTEN_STAND } from "@/lib/sanierung/pflichten";
import { rechneSchaetzung, ZUSTAENDE, type ZustandAngabe } from "@/lib/sanierung/schaetzung";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { amObjektBedingung, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { istDoppelt, pruefe, pruefeAktualisiert } from "./gemeinsam";
import { ladeRichtwerte } from "@/server/sanierung/richtwerte";

const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";
const UNBEKANNT = "Diese Angabe gibt es nicht.";

const jahr = z.number({ error: "Bitte ein Jahr angeben." }).int().min(1800, "Bitte ein Jahr ab 1800 angeben.").max(2200, "Bitte ein gültiges Jahr angeben.").nullable();

export const zustandEingabeSchema = z
  .object({
    zustand: z.enum(ZUSTAENDE, { error: `Bitte einen Zustand angeben: ${ZUSTAENDE.join(", ")}.` }),
    erneuertJahr: jahr,
    mengeHundertstel: z.number({ error: "Bitte eine Menge angeben." }).int().min(1, "Die Menge muss größer als 0 sein.").max(100_000_000).nullable(),
    eigenerBetragCent: z.number({ error: "Bitte einen Betrag in Cent angeben." }).int().min(0).max(10_000_000_000).nullable(),
    gemeinschaft: z.boolean().nullable(),
    notiz: z.string().trim().max(2000, "Höchstens 2000 Zeichen.").nullable().transform((s) => s || null),
  })
  .partial()
  .strict();

const bauteilSchema = z.enum(BAUTEIL_KENNUNGEN, { error: "Dieses Bauteil gibt es nicht." });

/** Stand je Bauteil (gespeicherte Zeilen) für Oberfläche und Schnittstellen. */
function zeileAus(z: Awaited<ReturnType<typeof db.bauteilZustand.findMany>>[number]) {
  return {
    id: z.id,
    bauteil: z.bauteil,
    version: z.version,
    zustand: z.zustand,
    erneuertJahr: z.erneuertJahr,
    mengeHundertstel: z.mengeHundertstel,
    eigenerBetragCent: z.eigenerBetragCent,
    gemeinschaft: z.gemeinschaft,
    notiz: z.notiz,
    geaendertAm: z.geaendertAm.toISOString(),
  };
}
export type ZustandZeile = ReturnType<typeof zeileAus>;

/** Objektdaten für Schätzung und Pflichten (ohne Rechteprüfung, nur aus geprüften Diensten). */
export async function ladeSanierungsRahmen(c: Tx | typeof db, wohnobjektId: string) {
  const o = await c.wohnobjekt.findUnique({
    where: { id: wohnobjektId },
    select: { id: true, name: true, status: true, baujahr: true, weg: true, wohnungen: { select: { art: true, wohnflaecheQm: true } } },
  });
  if (!o) throw new NichtGefundenFehler(OBJEKT_UNBEKANNT);
  const flaechen = o.wohnungen.map((w) => (w.wohnflaecheQm === null ? null : Math.round(w.wohnflaecheQm.toNumber() * 100)));
  const wohnflaeche = flaechen.some((f) => f !== null) ? flaechen.reduce<number>((a, f) => a + (f ?? 0), 0) : null;
  const haus = !o.weg && o.wohnungen.some((w) => w.art === "HAUS");
  return { objekt: { id: o.id, name: o.name, status: o.status, baujahr: o.baujahr, weg: o.weg }, wohnflaecheHundertstel: wohnflaeche, haus };
}

function angabenAus(zeilen: readonly ZustandZeile[]): ZustandAngabe[] {
  return zeilen.map((z) => ({
    bauteil: z.bauteil,
    zustand: z.zustand,
    erneuertJahr: z.erneuertJahr,
    mengeHundertstel: z.mengeHundertstel,
    eigenerBetragCent: z.eigenerBetragCent,
    gemeinschaft: z.gemeinschaft,
  }));
}

/** Zustände, Schätzung und Pflichten eines Objekts (Ergebnisse berechnet, nicht gespeichert). */
export async function holeSanierung(akteur: Akteur, wohnobjektId: string, stichtag: Date = heute()) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnobjektId }, "lesen", OBJEKT_UNBEKANNT);
  const r = await ladeSanierungsRahmen(db, wohnobjektId);
  const [zeilen, richtwerte] = await Promise.all([
    db.bauteilZustand.findMany({ where: { wohnobjektId }, orderBy: { bauteil: "asc" } }),
    ladeRichtwerte(),
  ]);
  const zustaende = zeilen.map(zeileAus);
  const stichjahr = stichtag.getFullYear();
  const schaetzung = rechneSchaetzung(angabenAus(zustaende), { baujahr: r.objekt.baujahr, wohnflaecheHundertstel: r.wohnflaecheHundertstel, weg: r.objekt.weg, stichjahr }, richtwerte);
  const pflichten = moeglichePflichten({
    haus: r.haus,
    baujahr: r.objekt.baujahr,
    stichjahr,
    zustaende: new Map(zustaende.map((z) => [z.bauteil, { zustand: z.zustand, erneuertJahr: z.erneuertJahr }])),
  });
  return {
    wohnobjekt: r.objekt,
    haus: r.haus,
    wohnflaecheHundertstel: r.wohnflaecheHundertstel,
    zustaende,
    schaetzung,
    pflichten,
    pflichtenHinweis: r.haus ? HINWEIS_PFLICHTEN : r.objekt.weg ? HINWEIS_WEG : null,
    stand: { richtwerte: RICHTWERTE_STAND, pflichten: PFLICHTEN_STAND },
    /** Version für Konflikte über alle Bauteile: Anzahl und Summe der Versionen */
    version: zustaende.reduce((a, z) => a + z.version, 0),
  };
}
export type SanierungAnsicht = Awaited<ReturnType<typeof holeSanierung>>;

/** Objekte mit erfassten Zuständen (für REST/MCP), mit Summen der Schätzung. Seite. */
export async function listeSanierungen(akteur: Akteur, filter: { wohnobjektId?: string; offset?: number; anzahl?: number } = {}) {
  verlangeLesen(akteur);
  if (filter.wohnobjektId) await verlangeOrt(akteur, { wohnobjektId: filter.wohnobjektId }, "lesen", OBJEKT_UNBEKANNT);
  const where = undBereich(filter.wohnobjektId ? { wohnobjektId: filter.wohnobjektId } : {}, amObjektBedingung(await ladeSicht(akteur)));
  const gruppen = await db.bauteilZustand.groupBy({ by: ["wohnobjektId"], where, orderBy: { wohnobjektId: "asc" } });
  const seite = gruppen.slice(filter.offset ?? 0, (filter.offset ?? 0) + (filter.anzahl ?? 100));
  const eintraege = [];
  for (const g of seite) {
    const s = await holeSanierung(akteur, g.wohnobjektId);
    eintraege.push({
      id: s.wohnobjekt.id,
      wohnobjekt: s.wohnobjekt.name,
      status: s.wohnobjekt.status,
      erfasst: s.zustaende.length,
      sofort: s.schaetzung.sofort,
      mittelfristig: s.schaetzung.mittelfristig,
      pflichten: s.pflichten.length,
    });
  }
  return { eintraege, gesamt: gruppen.length };
}

/** Speichert die Angaben eines Bauteils in der Transaktion des Aufrufers (auch für Besichtigung und Vorschläge). */
export async function setzeZustandInTx(
  tx: Tx,
  akteur: Akteur,
  wohnobjektId: string,
  bauteil: string,
  baseVersion: number,
  d: z.output<typeof zustandEingabeSchema>,
  herkunft?: Record<string, string>,
) {
  if (baseVersion === 0) {
    const vorhanden = await tx.bauteilZustand.findUnique({ where: { wohnobjektId_bauteil: { wohnobjektId, bauteil } }, select: { id: true } });
    if (vorhanden) throw new KonfliktFehler();
    const z = await tx.bauteilZustand.create({ data: { wohnobjektId, bauteil, zustand: d.zustand ?? "UNBEKANNT", ...ohneZustand(d) } });
    await auditEintrag(tx, akteur, "anlegen", "BauteilZustand", z.id, { wohnobjektId, bauteil, zustand: z.zustand, ...herkunft });
    return z;
  }
  const alt = await tx.bauteilZustand.findUnique({ where: { wohnobjektId_bauteil: { wohnobjektId, bauteil } }, select: { id: true } });
  if (!alt) throw new KonfliktFehler();
  const { count } = await tx.bauteilZustand.updateMany({ where: { id: alt.id, version: baseVersion }, data: { ...d, version: { increment: 1 } } });
  await pruefeAktualisiert(count, () => tx.bauteilZustand.findUnique({ where: { id: alt.id } }), UNBEKANNT);
  const z = await tx.bauteilZustand.findUniqueOrThrow({ where: { id: alt.id } });
  await auditEintrag(tx, akteur, "aendern", "BauteilZustand", z.id, { wohnobjektId, bauteil, felder: Object.keys(d).join(","), ...herkunft });
  return z;
}

function ohneZustand(d: z.output<typeof zustandEingabeSchema>) {
  const { zustand: _z, ...rest } = d;
  void _z;
  return rest;
}

/**
 * Setzt Zustand und Angaben eines Bauteils (nur übergebene Felder). `baseVersion` 0 = noch keine Angabe zu diesem
 * Bauteil (dann wird angelegt), sonst die gelesene Version.
 */
export async function setzeBauteilZustand(akteur: Akteur, wohnobjektId: string, bauteil: unknown, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const kennung = pruefe(bauteilSchema, bauteil);
  const version = typeof baseVersion === "string" ? Number(baseVersion) : baseVersion;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0) {
    throw new EingabeFehler({ baseVersion: "Die Version fehlt (0 für ein Bauteil ohne Angabe). Bitte die Seite neu laden." });
  }
  const d = pruefe(zustandEingabeSchema, eingabe ?? {});
  await verlangeOrt(akteur, { wohnobjektId }, "aendern", OBJEKT_UNBEKANNT);
  try {
    const z = await db.$transaction((tx) => setzeZustandInTx(tx, akteur, wohnobjektId, kennung, version, d));
    return zeileAus(z);
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new KonfliktFehler();
    throw fehler;
  }
}
