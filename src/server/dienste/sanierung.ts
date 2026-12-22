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
import { rechneSchaetzung, type ZustandAngabe } from "@/lib/sanierung/schaetzung";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { amObjektBedingung, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { db } from "@/server/db";
import { ladeSanierungsRahmen, ladeSanierungsRahmenFuer, setzeZustandInTx, zustandEingabeSchema } from "@/server/sanierung/zustand";
import { pruefe } from "./gemeinsam";
import { ladeRichtwerte } from "@/server/sanierung/richtwerte";

const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";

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

type Rahmen = Awaited<ReturnType<typeof ladeSanierungsRahmen>>;
type Zeile = Awaited<ReturnType<typeof db.bauteilZustand.findMany>>[number];

/** Schätzung und Pflichten aus Rahmen, gespeicherten Zeilen und Richtwerten (rein, für Einzelabruf und Liste). */
function ansichtAus(r: Rahmen, zeilen: readonly Zeile[], richtwerte: Awaited<ReturnType<typeof ladeRichtwerte>>, stichtag: Date) {
  const zustaende = zeilen.map(zeileAus);
  const stichjahr = stichtag.getUTCFullYear(); // Kalendertag um 00:00 UTC (heute())
  const schaetzung = rechneSchaetzung(angabenAus(zustaende), { baujahr: r.objekt.baujahr, wohnflaecheHundertstel: r.wohnflaecheHundertstel, weg: r.objekt.weg, stichjahr }, richtwerte);
  const pflichten = moeglichePflichten({
    haus: r.haus,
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

/** Zustände, Schätzung und Pflichten eines Objekts (Ergebnisse berechnet, nicht gespeichert). */
export async function holeSanierung(akteur: Akteur, wohnobjektId: string, stichtag: Date = heute()) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnobjektId }, "lesen", OBJEKT_UNBEKANNT);
  const r = await ladeSanierungsRahmen(db, wohnobjektId);
  const [zeilen, richtwerte] = await Promise.all([
    db.bauteilZustand.findMany({ where: { wohnobjektId }, orderBy: { bauteil: "asc" } }),
    ladeRichtwerte(),
  ]);
  return ansichtAus(r, zeilen, richtwerte, stichtag);
}
export type SanierungAnsicht = Awaited<ReturnType<typeof holeSanierung>>;

/**
 * Objekte mit erfassten Zuständen (für REST/MCP), mit Summen der Schätzung. Seite. Die Objekte kommen nur aus dem
 * Bereich (`amObjektBedingung`); Rahmen, Zustände und Richtwerte für die ganze Seite in je einer Abfrage.
 */
export async function listeSanierungen(akteur: Akteur, filter: { wohnobjektId?: string; offset?: number; anzahl?: number } = {}) {
  verlangeLesen(akteur);
  if (filter.wohnobjektId) await verlangeOrt(akteur, { wohnobjektId: filter.wohnobjektId }, "lesen", OBJEKT_UNBEKANNT);
  const where = undBereich(filter.wohnobjektId ? { wohnobjektId: filter.wohnobjektId } : {}, amObjektBedingung(await ladeSicht(akteur)));
  const gruppen = await db.bauteilZustand.groupBy({ by: ["wohnobjektId"], where, orderBy: { wohnobjektId: "asc" } });
  const ids = gruppen.slice(filter.offset ?? 0, (filter.offset ?? 0) + (filter.anzahl ?? 100)).map((g) => g.wohnobjektId);
  const stichtag = heute();
  const [rahmen, zeilen, richtwerte] = await Promise.all([
    ladeSanierungsRahmenFuer(db, ids),
    db.bauteilZustand.findMany({ where: { wohnobjektId: { in: ids } }, orderBy: { bauteil: "asc" } }),
    ladeRichtwerte(),
  ]);
  const eintraege = [];
  for (const id of ids) {
    const r = rahmen.get(id);
    if (!r) throw new NichtGefundenFehler(OBJEKT_UNBEKANNT); // wie im Einzelabruf (gerade gelöscht)
    const s = ansichtAus(r, zeilen.filter((z) => z.wohnobjektId === id), richtwerte, stichtag);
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
  // Gleichzeitiges Anlegen meldet setzeZustandInTx als Konflikt.
  const z = await db.$transaction((tx) => setzeZustandInTx(tx, akteur, wohnobjektId, kennung, version, d));
  return zeileAus(z);
}
