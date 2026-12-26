// Umlageschlüssel je Kostenart als Vorgabe am Wohnobjekt (Paket „bedingungen“): vorbelegt in den Vertragsbedingungen und in neuen
// Mietverträgen, dort je Vertrag änderbar. Bestehende Verträge und Abrechnungen ändern sich nicht. Regeln: src/lib/mietvertrag/umlage.ts.
// Lesen, wer das Objekt sieht; ändern ab EDITOR in der Web-Oberfläche.

import { Prisma } from "@/generated/prisma/client";
import { bindendeAbrechnungBedingung } from "@/lib/buchung-sperre";
import { umlageSchema, type Umlage } from "@/lib/mietvertrag/angaben";
import { leseUmlage, umlageVorschlag } from "@/lib/mietvertrag/umlage";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";

/** Grundlage des Vorschlags: Hauskosten des jüngsten Jahres, sonst die jüngsten versendeten oder erledigten Nebenkostenabrechnungen. */
async function vorschlagFuer(wohnobjektId: string, weg: boolean): Promise<{ umlage: Umlage; unklar: number[]; quelle: string | null }> {
  const haus = weg ? null : await db.hauskosten.findFirst({ where: { wohnobjektId, posten: { some: {} } }, select: { jahr: true, posten: { select: { kostenart: true, umlageschluessel: true } } }, orderBy: { jahr: "desc" } });
  if (haus) return { ...umlageVorschlag(weg, haus.posten), quelle: `Hauskosten ${haus.jahr}` };
  const where = { wohnung: { wohnobjektId }, mietverhaeltnisId: { not: null }, posten: { some: { umlagefaehig: true } }, ...bindendeAbrechnungBedingung() } satisfies Prisma.AbrechnungWhereInput;
  const letzte = await db.abrechnung.findFirst({ where, select: { jahr: true }, orderBy: { jahr: "desc" } });
  if (!letzte) return { ...umlageVorschlag(weg, []), quelle: null };
  const posten = await db.abrechnungsposten.findMany({ where: { umlagefaehig: true, abrechnung: { ...where, jahr: letzte.jahr } }, select: { kostenart: true, umlageschluessel: true, grundsteuerId: true } });
  // Aus der Grundsteuer der Einheit übernommene Posten tragen keinen Schlüssel: Sie gelten laut Bescheid nur für diese Einheit. Ohne WEG heißt
  // „direkt“ an anderen Posten meist nur, dass der Beleg allein diese Einheit betraf; als Regel für den Vertrag taugt das nicht.
  const lesbar = posten.map((p) => ({ kostenart: p.kostenart, umlageschluessel: p.grundsteuerId ? "DIREKT" : !weg && p.umlageschluessel === "DIREKT" ? null : p.umlageschluessel }));
  return { ...umlageVorschlag(weg, lesbar), quelle: `Nebenkostenabrechnung ${letzte.jahr}` };
}

export async function holeUmlagevorgabe(akteur: Akteur, wohnobjektId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnobjektId }, "lesen", UNBEKANNT);
  const o = await db.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { id: true, name: true, version: true, weg: true, umlageVorgabe: true } });
  if (!o) throw new NichtGefundenFehler(UNBEKANNT);
  return { id: o.id, name: o.name, version: o.version, weg: o.weg, vorgabe: leseUmlage(o.umlageVorgabe), vorschlag: await vorschlagFuer(o.id, o.weg) };
}
export type Umlagevorgabe = Awaited<ReturnType<typeof holeUmlagevorgabe>>;

/** `eingabe` null = Vorgabe entfernen, sonst Grundregel und Ausnahmen. */
export async function setzeUmlagevorgabe(akteur: Akteur, wohnobjektId: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const version = pruefeVersion(baseVersion);
  await verlangeOrt(akteur, { wohnobjektId }, "aendern", UNBEKANNT);
  const umlage = eingabe === null ? null : umlageSchema.parse(eingabe);
  if (umlage && new Set(umlage.jeKostenart.map((x) => x.nr)).size < umlage.jeKostenart.length) throw new EingabeFehler({}, "Jede Kostenart kann nur einen Umlageschlüssel haben.");
  await db.$transaction(async (tx) => {
    const { count } = await tx.wohnobjekt.updateMany({ where: { id: wohnobjektId, version }, data: { umlageVorgabe: umlage ?? Prisma.DbNull, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { id: true } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Wohnobjekt", wohnobjektId, { felder: ["umlageVorgabe"] });
  });
}
