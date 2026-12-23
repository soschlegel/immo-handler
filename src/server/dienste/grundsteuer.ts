// Grundsteuer je Wohnung und Jahr (eindeutig). Lesen ab VIEWER, Anlegen und Ändern ab EDITOR, Löschen als
// Unterangabe (ab EDITOR über die Web-Sitzung, nie über Keys). Die Wohnung ist nach dem Anlegen fest.
// Paket „sperre3“: Steckt die Grundsteuer als Posten in einer versendeten oder erledigten Nebenkostenabrechnung, sind Jahr
// und Betrag fest und das Löschen ist gesperrt (`src/lib/abrechnung-sperre.ts` Regel 5).

import { festeFelderMeldung, geaenderteGrundsteuerFelder } from "@/lib/abrechnung-sperre";
import { ortGibtEsNicht } from "@/lib/dokument-ort";
import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { ladeGrundsteuerSperren, sperreUndPruefeGrundsteuer, type GrundsteuerSperre } from "./abrechnung-fest";
import { vermerkeHerkunftsverlust } from "./buchung-sperre";
import { grundsteuerSchema } from "./finanz-schemata";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";

const UNBEKANNT = "Diesen Grundsteuer-Eintrag gibt es nicht.";
export const MELDUNG_GRUNDSTEUER_DOPPELT = "Für diese Einheit ist die Grundsteuer dieses Jahres schon erfasst.";
const DOPPELT = () => new EingabeFehler({ jahr: MELDUNG_GRUNDSTEUER_DOPPELT });

const MIT_WOHNUNG = {
  wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
} as const;

/** Grundsteuer-Einträge, optional einer Wohnung und/oder eines Jahres; neueste Jahre zuerst. */
export async function listeGrundsteuer(akteur: Akteur, filter: { wohnungId?: string; jahr?: number } = {}, blatt?: Blatt) {
  verlangeLesen(akteur);
  if (filter.wohnungId) {
    const w = await db.wohnung.findUnique({ where: { id: filter.wohnungId }, select: { id: true } });
    if (!w) throw new NichtGefundenFehler(ortGibtEsNicht("wohnung"));
    await verlangeOrt(akteur, { wohnungId: filter.wohnungId }, "lesen", ortGibtEsNicht("wohnung"));
  }
  // Ohne Einheit nur Bestand (Paket „kaufrechner“).
  const where = undBereich({ wohnungId: filter.wohnungId, jahr: filter.jahr, ...(filter.wohnungId ? {} : BESTAND_AN_WOHNUNG) }, anWohnungBedingung(await ladeSicht(akteur)));
  await zaehleFuerBlatt(blatt, () => db.grundsteuer.count({ where }));
  return db.grundsteuer.findMany({
    where,
    include: MIT_WOHNUNG,
    orderBy: [{ jahr: "desc" }, { wohnung: { wohnobjekt: { name: "asc" } } }, { wohnung: { bezeichnung: "asc" } }, { id: "asc" }],
    ...blattAbfrage(blatt),
  });
}

export async function holeGrundsteuer(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const g = await db.grundsteuer.findUnique({ where: { id }, include: MIT_WOHNUNG });
  if (!g) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, g, "lesen", UNBEKANNT);
  return g;
}

/** Paket „sperre3“: für die Listen – Sperren der Einträge einer Seite (nur im Bereich), gebündelt. */
export async function grundsteuerSperrenFuer(akteur: Akteur, ids: string[]): Promise<Record<string, GrundsteuerSperre>> {
  verlangeLesen(akteur);
  if (ids.length === 0) return {};
  const eintraege = await db.grundsteuer.findMany({ where: undBereich({ id: { in: ids } }, anWohnungBedingung(await ladeSicht(akteur))), select: { id: true, jahr: true } });
  return ladeGrundsteuerSperren(db, akteur, eintraege);
}

function leseWohnungId(eingabe: unknown): string {
  const w = typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>).wohnungId : undefined;
  if (typeof w !== "string" || !/^[A-Za-z0-9_-]{1,50}$/.test(w.trim())) {
    throw new EingabeFehler({ wohnungId: "Bitte eine Einheit wählen." });
  }
  return w.trim();
}

/** `eingabe` enthält `wohnungId`, `jahr`, `betrag` (Euro-Text) und optional `aktenzeichen`, `notiz`. */
export async function legeGrundsteuerAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const wohnungId = leseWohnungId(eingabe);
  const daten = pruefe(grundsteuerSchema, eingabe);
  await verlangeOrt(akteur, { wohnungId }, "aendern", ortGibtEsNicht("wohnung"));
  try {
    return await db.$transaction(async (tx) => {
      const w = await tx.wohnung.findUnique({ where: { id: wohnungId }, select: { id: true } });
      if (!w) throw new NichtGefundenFehler(ortGibtEsNicht("wohnung"));
      const g = await tx.grundsteuer.create({ data: { ...daten, wohnungId } });
      await auditEintrag(tx, akteur, "anlegen", "Grundsteuer", g.id, { wohnungId, jahr: g.jahr, betragCent: g.betragCent });
      return g;
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw DOPPELT();
    throw fehler;
  }
}

/** Ersetzt Jahr, Betrag, Aktenzeichen und Notiz; die Wohnung bleibt. */
export async function aendereGrundsteuer(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(grundsteuerSchema, eingabe);
  try {
    return await db.$transaction(async (tx) => {
      const alt = await tx.grundsteuer.findUnique({ where: { id }, select: { wohnungId: true } });
      if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
      await verlangeOrt(akteur, alt, "aendern", UNBEKANNT);
      const stand = await sperreUndPruefeGrundsteuer(tx, akteur, id);
      if (!stand) throw new NichtGefundenFehler(UNBEKANNT);
      if (stand.sperre) {
        const felder = geaenderteGrundsteuerFelder(stand.g, daten);
        if (felder.length > 0) throw new RegelFehler(festeFelderMeldung(felder, stand.sperre.meldung));
      }
      const { count } = await tx.grundsteuer.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
      await pruefeAktualisiert(count, () => tx.grundsteuer.findUnique({ where: { id } }), UNBEKANNT);
      await auditEintrag(tx, akteur, "aendern", "Grundsteuer", id, { felder: Object.keys(daten), jahr: daten.jahr });
      return tx.grundsteuer.findUniqueOrThrow({ where: { id } });
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw DOPPELT();
    throw fehler;
  }
}

export async function loescheGrundsteuer(akteur: Akteur, id: string): Promise<{ wohnungId: string }> {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const g = await tx.grundsteuer.findUnique({ where: { id } });
    if (!g) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, g, "aendern", UNBEKANNT);
    const stand = await sperreUndPruefeGrundsteuer(tx, akteur, id);
    if (!stand) throw new NichtGefundenFehler(UNBEKANNT);
    if (stand.sperre) throw new RegelFehler(stand.sperre.meldung);
    await tx.grundsteuer.delete({ where: { id } });
    // Posten im Entwurf verlieren die Herkunft: Wer mit dem Stand davor versendet, bekommt „inzwischen geändert“.
    await vermerkeHerkunftsverlust(tx, stand.abrechnungIds);
    await auditEintrag(tx, akteur, "loeschen", "Grundsteuer", id, { wohnungId: g.wohnungId, jahr: g.jahr });
    return { wohnungId: g.wohnungId };
  });
}
