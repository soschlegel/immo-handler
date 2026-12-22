// Energieausweis-Angaben (Paket „Exposé“): Pflichtangaben für Immobilienanzeigen nach § 87 GEG. Der Ausweis gilt für
// das Gebäude: am Wohnobjekt, bei einer Einheit der Art Haus an der Einheit (genau ein Ort, CHECK in der Datenbank;
// je Ort höchstens ein Datensatz). Lesen ab VIEWER, Anlegen und Ändern ab EDITOR (auch per Schreib-Key), Löschen als
// Unterangabe (ab EDITOR über die Web-Sitzung).

import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { energieausweisBedingung, ladeSicht, undBereich, verlangeHuellenOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { energieausweisSchema } from "./expose-schemata";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { ortExistiert } from "./finanz-ort";

const UNBEKANNT = "Diese Energieausweis-Angaben gibt es nicht.";
const MELDUNG_ORT = "Bitte genau einen Ort angeben: wohnobjektId oder (bei einem Haus) wohnungId.";
export const MELDUNG_NUR_HAUS =
  "An einer Einheit gibt es Energieausweis-Angaben nur bei einem Haus; für Wohnungen gilt der Ausweis des Wohnobjekts (Gebäude).";
const DOPPELT = "Für dieses Gebäude gibt es schon Energieausweis-Angaben. Bitte diese ändern.";

export type EnergieausweisOrt = { art: "wohnobjekt"; id: string } | { art: "wohnung"; id: string };

function leseOrt(eingabe: unknown): EnergieausweisOrt {
  const roh = (typeof eingabe === "object" && eingabe !== null ? eingabe : {}) as Record<string, unknown>;
  const objekt = typeof roh.wohnobjektId === "string" && roh.wohnobjektId.trim() ? roh.wohnobjektId.trim() : null;
  const wohnung = typeof roh.wohnungId === "string" && roh.wohnungId.trim() ? roh.wohnungId.trim() : null;
  if (objekt && !wohnung) return { art: "wohnobjekt", id: objekt };
  if (wohnung && !objekt) return { art: "wohnung", id: wohnung };
  throw new EingabeFehler({ ort: MELDUNG_ORT }, MELDUNG_ORT);
}

/** Prüft den Ort: Wohnobjekt vorhanden bzw. Einheit vorhanden und ein Haus. */
async function pruefeOrt(tx: Tx, ort: EnergieausweisOrt) {
  if (ort.art === "wohnobjekt") {
    if (!(await ortExistiert(tx, "wohnobjekt", ort.id))) {
      throw new NichtGefundenFehler("Dieses Wohnobjekt gibt es nicht.");
    }
    return;
  }
  const w = await tx.wohnung.findUnique({ where: { id: ort.id }, select: { art: true } });
  if (!w) throw new NichtGefundenFehler("Diese Einheit gibt es nicht.");
  if (w.art !== "HAUS") throw new RegelFehler(MELDUNG_NUR_HAUS);
}

export async function listeEnergieausweise(akteur: Akteur, filter: { wohnobjektId?: string; wohnungId?: string } = {}, blatt?: Blatt) {
  verlangeLesen(akteur);
  const where = undBereich(
    { ...(filter.wohnobjektId ? { wohnobjektId: filter.wohnobjektId } : {}), ...(filter.wohnungId ? { wohnungId: filter.wohnungId } : {}) },
    energieausweisBedingung(await ladeSicht(akteur)),
  );
  await zaehleFuerBlatt(blatt, () => db.energieausweis.count({ where }));
  return db.energieausweis.findMany({
    where,
    orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
    ...blattAbfrage(blatt),
  });
}

export async function holeEnergieausweis(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const a = await db.energieausweis.findUnique({ where: { id } });
  if (!a) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeHuellenOrt(akteur, a, "lesen", UNBEKANNT);
  return a;
}

/** Legt die Angaben an einem Wohnobjekt oder einem Haus an (ab EDITOR). */
export async function legeEnergieausweisAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const ort = leseOrt(eingabe);
  const daten = pruefe(energieausweisSchema, eingabe);
  await verlangeHuellenOrt(akteur, ort.art === "wohnobjekt" ? { wohnobjektId: ort.id } : { wohnungId: ort.id }, "aendern", ort.art === "wohnobjekt" ? "Dieses Wohnobjekt gibt es nicht." : "Diese Einheit gibt es nicht.");
  try {
    return await db.$transaction(async (tx) => {
      await pruefeOrt(tx, ort);
      const a = await tx.energieausweis.create({
        data: { ...daten, ...(ort.art === "wohnobjekt" ? { wohnobjektId: ort.id } : { wohnungId: ort.id }) },
      });
      await auditEintrag(tx, akteur, "anlegen", "Energieausweis", a.id, { ort: `${ort.art}:${ort.id}`, liegtVor: a.liegtVor });
      return a;
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new RegelFehler(DOPPELT);
    throw fehler;
  }
}

/** Ersetzt die Angaben (ab EDITOR); der Ort ist fest. */
export async function aendereEnergieausweis(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(energieausweisSchema, eingabe);
  return db.$transaction(async (tx) => {
    const alt = await tx.energieausweis.findUnique({ where: { id }, select: { wohnobjektId: true, wohnungId: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeHuellenOrt(akteur, alt, "aendern", UNBEKANNT);
    const { count } = await tx.energieausweis.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.energieausweis.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Energieausweis", id, { liegtVor: daten.liegtVor });
    return tx.energieausweis.findUniqueOrThrow({ where: { id } });
  });
}

/** Löschen als Unterangabe des Gebäudes (ab EDITOR über die Web-Sitzung). */
export async function loescheEnergieausweis(akteur: Akteur, id: string) {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const a = await tx.energieausweis.findUnique({ where: { id } });
    if (!a) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeHuellenOrt(akteur, a, "aendern", UNBEKANNT);
    await tx.energieausweis.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Energieausweis", id, { ort: a.wohnobjektId ? `wohnobjekt:${a.wohnobjektId}` : `wohnung:${a.wohnungId}` });
    return { wohnobjektId: a.wohnobjektId, wohnungId: a.wohnungId };
  });
}
