// Zähler (Paket „Zähler und Übergabeprotokoll“): an einer Wohnung oder als Allgemeinzähler am Wohnobjekt (genau ein
// Ort, nach dem Anlegen fest). Zählernummer je Ort und Art eindeutig. Lesen ab VIEWER, Anlegen und Ändern ab EDITOR
// (mit baseVersion), Löschen als Unterangabe (Web-Sitzung ab EDITOR) und nur ohne Stände – sonst „ausgebaut am“.

import { datumZuEingabe } from "@/lib/datum";
import { EINHEIT_VORGABE, mitVerbrauch } from "@/lib/zaehler";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { finanzOrtFelder, finanzOrtVon, leseFinanzOrt, pruefeFinanzOrt, type FinanzOrt } from "./finanz-ort";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { zaehlerSchema, type ZaehlerDaten } from "./zaehler-schemata";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";

const UNBEKANNT = "Diesen Zähler gibt es nicht.";
export const MELDUNG_DOPPELT = "Diese Zählernummer gibt es an diesem Ort für diese Art schon.";

/** Zählerstände neueste zuerst; dazu Verbrauch seit dem vorherigen Stand. */
const STAENDE = { orderBy: [{ datum: "desc" as const }, { erstelltAm: "desc" as const }] };

function mitDaten(daten: ZaehlerDaten) {
  return { ...daten, einheit: daten.einheit ?? EINHEIT_VORGABE[daten.art] };
}

/** Zähler eines Orts (Wohnung bzw. Allgemeinzähler am Wohnobjekt) mit allen Ständen samt Verbrauch. */
export async function listeZaehler(akteur: Akteur, ort: FinanzOrt, blatt?: Blatt) {
  verlangeLesen(akteur);
  await pruefeFinanzOrt(db, ort);
  await verlangeOrt(akteur, finanzOrtFelder(ort), "lesen", ort.art === "wohnobjekt" ? "Dieses Wohnobjekt gibt es nicht." : "Diese Wohnung gibt es nicht.");
  await zaehleFuerBlatt(blatt, () => db.zaehler.count({ where: finanzOrtFelder(ort) }));
  const liste = await db.zaehler.findMany({
    where: finanzOrtFelder(ort),
    include: { staende: STAENDE },
    orderBy: [{ ausgebautAm: { sort: "desc", nulls: "first" } }, { art: "asc" }, { nummer: "asc" }, { id: "asc" }],
    ...blattAbfrage(blatt),
  });
  return liste.map((z) => {
    const staende = mitVerbrauch(z.staende);
    return { ...z, staende, letzter: staende[0] ?? null };
  });
}

export type ZaehlerMitStaenden = Awaited<ReturnType<typeof listeZaehler>>[number];

export async function holeZaehler(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const z = await db.zaehler.findUnique({ where: { id }, include: { staende: STAENDE } });
  if (!z) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, z, "lesen", UNBEKANNT);
  const staende = mitVerbrauch(z.staende);
  return { ...z, staende, letzter: staende[0] ?? null };
}

/** `eingabe` enthält die Felder und genau einen Ort (`ort`, `wohnungId` oder `wohnobjektId`). */
export async function legeZaehlerAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const ort = leseFinanzOrt(eingabe);
  const daten = mitDaten(pruefe(zaehlerSchema, eingabe));
  await pruefeFinanzOrt(db, ort);
  await verlangeOrt(akteur, finanzOrtFelder(ort), "aendern", ort.art === "wohnobjekt" ? "Dieses Wohnobjekt gibt es nicht." : "Diese Wohnung gibt es nicht.");
  try {
    return await db.$transaction(async (tx) => {
      await pruefeFinanzOrt(tx, ort);
      const z = await tx.zaehler.create({ data: { ...daten, ...finanzOrtFelder(ort) } });
      await auditEintrag(tx, akteur, "anlegen", "Zaehler", z.id, {
        ...finanzOrtFelder(ort),
        art: z.art,
        nummer: z.nummer,
        einheit: z.einheit,
      });
      return z;
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ nummer: MELDUNG_DOPPELT });
    throw fehler;
  }
}

/** Ersetzt alle Felder außer dem Ort. Leere Einheit = Vorgabe der Art. */
export async function aendereZaehler(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = mitDaten(pruefe(zaehlerSchema, eingabe));
  try {
    return await db.$transaction(async (tx) => {
      const alt = await tx.zaehler.findUnique({ where: { id }, select: { wohnobjektId: true, wohnungId: true } });
      if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
      await verlangeOrt(akteur, alt, "aendern", UNBEKANNT);
      const { count } = await tx.zaehler.updateMany({ where: { id, version }, data: { ...daten, version: { increment: 1 } } });
      await pruefeAktualisiert(count, () => tx.zaehler.findUnique({ where: { id } }), UNBEKANNT);
      await auditEintrag(tx, akteur, "aendern", "Zaehler", id, {
        felder: Object.keys(daten),
        art: daten.art,
        nummer: daten.nummer,
        ...(daten.ausgebautAm ? { ausgebautAm: datumZuEingabe(daten.ausgebautAm) } : {}),
      });
      return tx.zaehler.findUniqueOrThrow({ where: { id } });
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ nummer: MELDUNG_DOPPELT });
    throw fehler;
  }
}

/** Löschen als Unterangabe; nur ohne Stände (sonst „ausgebaut am“ setzen). Liefert den Ort. */
export async function loescheZaehler(akteur: Akteur, id: string): Promise<FinanzOrt> {
  verlangeUnterangabeLoeschen(akteur);
  return db.$transaction(async (tx) => {
    const z = await tx.zaehler.findUnique({ where: { id }, include: { _count: { select: { staende: true } } } });
    if (!z) throw new NichtGefundenFehler(UNBEKANNT);
    await verlangeOrt(akteur, z, "aendern", UNBEKANNT);
    if (z._count.staende > 0) {
      throw new RegelFehler(
        `Der Zähler hat ${z._count.staende === 1 ? "einen Stand" : `${z._count.staende} Stände`} und lässt sich nicht löschen. ` +
          "Bitte stattdessen „ausgebaut am“ setzen.",
      );
    }
    await tx.zaehler.delete({ where: { id } });
    const ort = finanzOrtVon(z);
    await auditEintrag(tx, akteur, "loeschen", "Zaehler", id, { ...finanzOrtFelder(ort), art: z.art, nummer: z.nummer });
    return ort;
  });
}
