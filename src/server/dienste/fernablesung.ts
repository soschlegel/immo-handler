// Prüfpunkt „Verbrauchserfassung fernablesbar?“ am Wohnobjekt (Paket „stichtage“, Rechtsstand und Hinweise in
// src/lib/nebenkosten/fernablesung.ts). Lesen ab VIEWER am Objekt, Setzen ab EDITOR; über REST/MCP als Felder des Wohnobjekts.

import { z } from "zod";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt, verlangeWohnobjekt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { fernablesungFelder } from "./schemata";

const UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";
const schema = z.object(fernablesungFelder());

export async function holeFernablesung(akteur: Akteur, wohnobjektId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnobjektId }, "lesen", UNBEKANNT);
  const o = await db.wohnobjekt.findUnique({
    where: { id: wohnobjektId },
    select: { id: true, version: true, weg: true, fernablesbar: true, fernablesbarAm: true, fernablesbarQuelle: true, fernablesbarNotiz: true, verbrauchsinfo: true, verbrauchsinfoVon: true },
  });
  if (!o) throw new NichtGefundenFehler(UNBEKANNT);
  return o;
}

/** Setzt den Prüfpunkt; nicht übergebene Felder bleiben, leere werden gelöscht. */
export async function setzeFernablesung(akteur: Akteur, wohnobjektId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(schema, eingabe);
  await verlangeWohnobjekt(akteur, wohnobjektId, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const { count } = await tx.wohnobjekt.updateMany({ where: { id: wohnobjektId, version }, data: { ...d, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.wohnobjekt.findUnique({ where: { id: wohnobjektId } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Wohnobjekt", wohnobjektId, { felder: Object.entries(d).flatMap(([k, w]) => (w === undefined ? [] : [k])) });
    return tx.wohnobjekt.findUniqueOrThrow({ where: { id: wohnobjektId } });
  });
}
