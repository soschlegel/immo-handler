// Eigentumsanteile an einem Ort (Wohnobjekt oder Einheit; Paket „eigentuemer“). Lesen ab VIEWER, Setzen nur ADMIN
// über die Web-Sitzung: alle Anteile eines Ortes in einem Zug, Summe genau 100 % (oder leer). Statt einer Version
// am Ort prüft `stand` (Fingerabdruck der gelesenen Anteile), dass niemand inzwischen geändert hat.

import { z } from "zod";
import { ortGibtEsNicht } from "@/lib/dokument-ort";
import { anteilsStand, basispunkteAus, leseProzent, pruefeAnteile, prozentText, type Anteil } from "@/lib/eigentum";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { eigentuemerBedingung, ladeSicht, undBereich, verlangeOrt, verlangeWohnobjekt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { anteileDerObjekte, eigentumDerEinheit, eigentumDesObjekts, orteDesEigentuemers, type WirksamerAnteil } from "@/server/eigentum/wirksam";

export type EigentumsOrt = { wohnobjektId: string; wohnungId?: undefined } | { wohnungId: string; wohnobjektId?: undefined };

/** Liest den Ort aus einer Eingabe: genau eines von `wohnobjektId` oder `wohnungId`. */
function leseOrt(ort: unknown): EigentumsOrt {
  const o = typeof ort === "object" && ort !== null ? (ort as Record<string, unknown>) : {};
  const objekt = typeof o.wohnobjektId === "string" && o.wohnobjektId ? o.wohnobjektId : null;
  const einheit = typeof o.wohnungId === "string" && o.wohnungId ? o.wohnungId : null;
  if (!!objekt === !!einheit) throw new EingabeFehler({ ort: "Bitte genau ein Wohnobjekt oder eine Einheit angeben." });
  return objekt ? { wohnobjektId: objekt } : { wohnungId: einheit as string };
}

const anteileSchema = z
  .array(z.object({ eigentuemerId: z.string().trim().min(1, "Bitte einen Eigentümer wählen."), anteil: z.union([z.string(), z.number()]) }), {
    error: "Die Anteile fehlen.",
  })
  .max(50, "Höchstens 50 Eigentümer je Ort.");

export interface AnteilAnsicht {
  eigentuemerId: string;
  name: string;
  basispunkte: number;
}

export interface EigentumAmOrt {
  /** eigene Anteile des Ortes (am Objekt: seine; an der Einheit: ihre eigenen) */
  eigene: AnteilAnsicht[];
  /** nur an einer Einheit: die Anteile des Wohnobjekts, die ohne eigene gelten */
  objekt: AnteilAnsicht[] | null;
  /** wirksam: eigene, sonst die des Wohnobjekts */
  herkunft: "einheit" | "objekt" | "keine";
  wirksam: AnteilAnsicht[];
  /** Stand der eigenen Anteile für `setzeEigentumsanteile` */
  stand: string;
}

const ansicht = (a: WirksamerAnteil): AnteilAnsicht => ({ eigentuemerId: a.eigentuemerId, name: a.eigentuemer.name, basispunkte: a.basispunkte });

/** Eigentum an einem Ort für Karte und Dialog. */
export async function holeEigentumAmOrt(akteur: Akteur, ort: unknown): Promise<EigentumAmOrt> {
  verlangeLesen(akteur);
  const o = leseOrt(ort);
  // Eingeschränkte Sicht (Paket „zugang“): Anteile am Objekt nur, wenn die Einträge am Objekt im Bereich liegen
  // (bei einer Hülle bleiben sie leer), Anteile einer Einheit nur für Einheiten im Bereich.
  const b = (await ladeSicht(akteur)).bereich;
  const objektSichtbar = (id: string) => !b || b.objekte.lesen.has(id);
  if (o.wohnobjektId) {
    if (!(await db.wohnobjekt.findUnique({ where: { id: o.wohnobjektId }, select: { id: true } }))) {
      throw new NichtGefundenFehler("Dieses Wohnobjekt gibt es nicht.");
    }
    await verlangeWohnobjekt(akteur, o.wohnobjektId, "lesen");
    if (!objektSichtbar(o.wohnobjektId)) return { eigene: [], objekt: null, herkunft: "keine", wirksam: [], stand: anteilsStand([]) };
    const e = await eigentumDesObjekts(db, o.wohnobjektId);
    const eigene = e.anteile.map(ansicht);
    return { eigene, objekt: null, herkunft: e.herkunft, wirksam: eigene, stand: anteilsStand(e.anteile) };
  }
  const w = await db.wohnung.findUnique({ where: { id: o.wohnungId }, select: { wohnobjektId: true } });
  if (!w) throw new NichtGefundenFehler("Diese Einheit gibt es nicht.");
  await verlangeOrt(akteur, { wohnungId: o.wohnungId }, "lesen", "Diese Einheit gibt es nicht.");
  const [wirksam, objekt, eigeneRoh] = await Promise.all([
    eigentumDerEinheit(db, o.wohnungId as string),
    anteileDerObjekte(db, [w.wohnobjektId]).then((m) => m.get(w.wohnobjektId) ?? []),
    db.eigentumsanteil.count({ where: { wohnungId: o.wohnungId } }),
  ]);
  const eigene = eigeneRoh > 0 ? wirksam.anteile.map(ansicht) : [];
  return {
    eigene,
    objekt: objektSichtbar(w.wohnobjektId) ? objekt.map(ansicht) : [],
    herkunft: wirksam.herkunft,
    wirksam: wirksam.anteile.map(ansicht),
    stand: anteilsStand(eigeneRoh > 0 ? wirksam.anteile : []),
  };
}

async function sperreOrt(tx: Tx, o: EigentumsOrt) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`eigentum:${o.wohnobjektId ?? o.wohnungId}`}))`;
}

/**
 * Ersetzt alle Anteile eines Ortes. Leere Liste: am Objekt keine Eigentümer (Rückfall auf den Betreiber), an der
 * Einheit „auf Objekt zurücksetzen“. `stand` ist der beim Lesen gelieferte Stand (409, wenn inzwischen geändert).
 */
export async function setzeEigentumsanteile(akteur: Akteur, ort: unknown, stand: unknown, anteile: unknown): Promise<EigentumAmOrt> {
  verlangeVerwalten(akteur);
  const o = leseOrt(ort);
  if (typeof stand !== "string") throw new EingabeFehler({ stand: "Der Stand fehlt. Bitte die Seite neu laden." });
  const roh = anteileSchema.safeParse(anteile);
  if (!roh.success) throw new EingabeFehler({ anteile: roh.error.issues[0]?.message ?? "Ungültige Anteile." });
  const neu: Anteil[] = [];
  for (const [i, a] of roh.data.entries()) {
    const bp = leseProzent(a.anteil);
    if (bp === null) throw new EingabeFehler({ [`anteile.${i}.anteil`]: "Bitte einen Anteil größer 0 und höchstens 100 % angeben (z. B. 33,33)." });
    neu.push({ eigentuemerId: a.eigentuemerId, basispunkte: bp });
  }
  const pruefung = pruefeAnteile(neu);
  if (!pruefung.ok) throw new RegelFehler(pruefung.meldung, "anteile");

  await db.$transaction(async (tx) => {
    await sperreOrt(tx, o);
    const ortDa = o.wohnobjektId
      ? await tx.wohnobjekt.findUnique({ where: { id: o.wohnobjektId }, select: { id: true } })
      : await tx.wohnung.findUnique({ where: { id: o.wohnungId }, select: { id: true } });
    if (!ortDa) throw new NichtGefundenFehler(ortGibtEsNicht(o.wohnobjektId ? "wohnobjekt" : "wohnung"));
    const bisher = await tx.eigentumsanteil.findMany({ where: o.wohnobjektId ? { wohnobjektId: o.wohnobjektId } : { wohnungId: o.wohnungId }, select: { eigentuemerId: true, anteilProzent: true } });
    const bisherStand = anteilsStand(bisher.map((b) => ({ eigentuemerId: b.eigentuemerId, basispunkte: basispunkteAus(b.anteilProzent) })));
    if (bisherStand !== stand) throw new KonfliktFehler();
    const eigentuemer = await tx.eigentuemer.findMany({ where: { id: { in: neu.map((a) => a.eigentuemerId) } }, select: { id: true, name: true } });
    if (eigentuemer.length !== neu.length) throw new NichtGefundenFehler("Einen der gewählten Eigentümer gibt es nicht.");
    await tx.eigentumsanteil.deleteMany({ where: o.wohnobjektId ? { wohnobjektId: o.wohnobjektId } : { wohnungId: o.wohnungId } });
    if (neu.length > 0) {
      await tx.eigentumsanteil.createMany({
        data: neu.map((a) => ({ eigentuemerId: a.eigentuemerId, anteilProzent: prozentText(a.basispunkte), wohnobjektId: o.wohnobjektId ?? null, wohnungId: o.wohnungId ?? null })),
      });
    }
    const namen = new Map(eigentuemer.map((e) => [e.id, e.name]));
    await auditEintrag(tx, akteur, "anteile-setzen", o.wohnobjektId ? "Wohnobjekt" : "Wohnung", (o.wohnobjektId ?? o.wohnungId) as string, {
      anteile: neu.map((a) => ({ eigentuemerId: a.eigentuemerId, name: namen.get(a.eigentuemerId), prozent: prozentText(a.basispunkte) })),
    });
  });
  return holeEigentumAmOrt(akteur, o);
}

export interface EigentuemerFilter {
  eigentuemer: { id: string; name: string };
  /** Wohnobjekte, an denen er irgendwo beteiligt ist */
  wohnobjektIds: Set<string>;
  /** Wohnobjekte, deren Einträge am Objekt ihm zuzurechnen sind */
  objektEintraegeIds: Set<string>;
  /** Einheiten mit wirksamem Anteil > 0 */
  wohnungIds: Set<string>;
}

/** Filter „Eigentümer“ der Listen: null ohne Wahl oder bei unbekannter Id (dann wie „alle“). */
export async function eigentuemerFilter(akteur: Akteur, eigentuemerId: string): Promise<EigentuemerFilter | null> {
  verlangeLesen(akteur);
  if (!eigentuemerId) return null;
  const sichtbar = eigentuemerBedingung(await ladeSicht(akteur));
  const e = await db.eigentuemer.findFirst({ where: undBereich({ id: eigentuemerId }, sichtbar), select: { id: true, name: true } });
  if (!e) return null;
  return { eigentuemer: e, ...(await orteDesEigentuemers(db, e.id)) };
}
