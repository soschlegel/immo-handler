// Besichtigungen eines Kaufkandidaten (Paket „kauf3“): eine je Termin mit Datum, Teilnehmern, Eindruck, je Bauteil
// schneller Zustand mit Notiz und Fotos, Fragenliste. Fotos und Abschließen in `besichtigung-abschluss.ts`.
//
// Rechte wie Einträge am Objekt: lesen ab VIEWER (auch REST/MCP); anlegen, ändern, verwerfen nur ein Mensch ab
// EDITOR über die Web-Sitzung (Muster Übergabeprotokoll: die Aufnahme vor Ort macht ein Mensch). Anlegen nur an
// Kaufkandidaten. Abgeschlossene Besichtigungen sind unveränderlich.

import { z } from "zod";
import { datumZuEingabe } from "@/lib/datum";
import { bauteil as bauteilDef } from "@/lib/sanierung/bauteile";
import { frageSchema, leseFragen, lesePositionen, MAX_FRAGEN, neueFragen, neuePositionen, positionSchema } from "@/lib/sanierung/besichtigung";
import { ZUSTAENDE } from "@/lib/sanierung/schaetzung";
import { istKandidat } from "@/lib/objekt-status";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { amObjektBedingung, dokumentBedingung, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { verlangeAufnahme } from "@/server/sanierung/aufnahme";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { datumPflicht, optText } from "./schemata";

export const UNBEKANNT = "Diese Besichtigung gibt es nicht.";
const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";
export const MELDUNG_ABGESCHLOSSEN = "Die Besichtigung ist abgeschlossen und lässt sich nicht mehr ändern.";

type Zeile = NonNullable<Awaited<ReturnType<typeof db.besichtigung.findUnique>>>;

/** Ansicht mehrerer Besichtigungen; Fotos (nur im Bereich) für alle in einer Abfrage. */
async function ausgaben(liste: readonly Zeile[], akteur: Akteur) {
  const mitPositionen = liste.map((b) => ({ b, positionen: lesePositionen(b.positionen) }));
  const ids = [...new Set(mitPositionen.flatMap(({ positionen }) => positionen.flatMap((p) => p.fotoIds)))];
  const fotos = ids.length
    ? await db.dokument.findMany({ where: undBereich({ id: { in: ids }, kategorie: "FOTO" as const }, dokumentBedingung(await ladeSicht(akteur))), select: { id: true, titel: true, mimeTyp: true } })
    : [];
  const fotoNach = new Map(fotos.map((f) => [f.id, f]));
  return mitPositionen.map(({ b, positionen }) => ausgabeMit(b, positionen, fotoNach));
}

async function ausgabe(b: Zeile, akteur: Akteur) {
  return (await ausgaben([b], akteur))[0];
}

function ausgabeMit(b: Zeile, positionen: ReturnType<typeof lesePositionen>, fotoNach: Map<string, { id: string; titel: string; mimeTyp: string }>) {
  return {
    id: b.id,
    version: b.version,
    wohnobjektId: b.wohnobjektId,
    datum: datumZuEingabe(b.datum),
    teilnehmer: b.teilnehmer,
    eindruck: b.eindruck,
    status: b.status,
    abgeschlossenAm: b.abgeschlossenAm?.toISOString() ?? null,
    uebertragen: b.uebertragen,
    positionen: positionen.map((p) => ({
      bauteil: p.bauteil,
      bezeichnung: bauteilDef(p.bauteil)?.bezeichnung ?? p.bauteil,
      zustand: p.zustand,
      notiz: p.notiz,
      fotos: p.fotoIds.flatMap((id) => (fotoNach.has(id) ? [fotoNach.get(id)!] : [])),
    })),
    fragen: leseFragen(b.fragen),
  };
}
export type BesichtigungAnsicht = ReturnType<typeof ausgabeMit>;

export async function listeBesichtigungen(akteur: Akteur, filter: { wohnobjektId?: string; offset?: number; anzahl?: number } = {}) {
  verlangeLesen(akteur);
  if (filter.wohnobjektId) await verlangeOrt(akteur, { wohnobjektId: filter.wohnobjektId }, "lesen", OBJEKT_UNBEKANNT);
  const where = undBereich(filter.wohnobjektId ? { wohnobjektId: filter.wohnobjektId } : {}, amObjektBedingung(await ladeSicht(akteur)));
  const [gesamt, liste] = await Promise.all([
    db.besichtigung.count({ where }),
    db.besichtigung.findMany({ where, orderBy: [{ datum: "desc" }, { id: "asc" }], skip: filter.offset ?? 0, take: filter.anzahl ?? 100 }),
  ]);
  return { eintraege: await ausgaben(liste, akteur), gesamt };
}

export async function holeBesichtigung(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const b = await db.besichtigung.findUnique({ where: { id } });
  if (!b) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { wohnobjektId: b.wohnobjektId }, "lesen", UNBEKANNT);
  return ausgabe(b, akteur);
}

const anlegenSchema = z.object({
  datum: datumPflicht("Bitte das Datum der Besichtigung angeben."),
  teilnehmer: optText(300),
});

/** Neuer Entwurf mit allen Bauteilen (Zustand wie bisher am Objekt) und den Standardfragen. */
export async function legeBesichtigungAn(akteur: Akteur, wohnobjektId: string, eingabe: unknown) {
  verlangeAufnahme(akteur);
  const d = pruefe(anlegenSchema, eingabe);
  await verlangeOrt(akteur, { wohnobjektId }, "aendern", OBJEKT_UNBEKANNT);
  const o = await db.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { status: true, weg: true, bauteilZustaende: { select: { bauteil: true, zustand: true } } } });
  if (!o) throw new NichtGefundenFehler(OBJEKT_UNBEKANNT);
  if (!istKandidat(o.status)) throw new RegelFehler("Besichtigungen gibt es nur für Kaufkandidaten.");
  return db.$transaction(async (tx) => {
    const b = await tx.besichtigung.create({
      data: {
        wohnobjektId,
        datum: d.datum,
        teilnehmer: d.teilnehmer,
        positionen: neuePositionen(new Map(o.bauteilZustaende.map((z) => [z.bauteil, z.zustand]))),
        fragen: neueFragen(o.weg),
      },
    });
    await auditEintrag(tx, akteur, "anlegen", "Besichtigung", b.id, { wohnobjektId, datum: datumZuEingabe(d.datum) });
    return { id: b.id, wohnobjektId };
  });
}

const positionAenderung = positionSchema.pick({ bauteil: true }).extend({
  zustand: z.enum(ZUSTAENDE).optional(),
  notiz: z.string().trim().max(2000, "Höchstens 2000 Zeichen.").nullable().optional(),
});

const aendernSchema = z
  .object({
    datum: datumPflicht("Bitte das Datum der Besichtigung angeben.").optional(),
    teilnehmer: optText(300).optional(),
    eindruck: optText(10_000).optional(),
    /** nur die genannten Bauteile ändern sich */
    positionen: z.array(positionAenderung).max(40).optional(),
    /** ersetzt die Fragenliste (Standardfragen und eigene) */
    fragen: z.array(frageSchema).max(MAX_FRAGEN, `Höchstens ${MAX_FRAGEN} Fragen.`).optional(),
  })
  .strict();

/** Ändert einen Entwurf (Angaben, einzelne Bauteile, Fragen). Jeder Schritt der Aufnahme speichert sofort. */
export async function aendereBesichtigung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeAufnahme(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(aendernSchema, eingabe);
  const b = await db.besichtigung.findUnique({ where: { id } });
  if (!b) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { wohnobjektId: b.wohnobjektId }, "aendern", UNBEKANNT);
  if (b.status !== "ENTWURF") throw new RegelFehler(MELDUNG_ABGESCHLOSSEN);
  const positionen = lesePositionen(b.positionen).map((p) => {
    const neu = d.positionen?.find((x) => x.bauteil === p.bauteil);
    return neu ? { ...p, ...(neu.zustand ? { zustand: neu.zustand } : {}), ...(neu.notiz !== undefined ? { notiz: neu.notiz || null } : {}) } : p;
  });
  return db.$transaction(async (tx) => {
    const { count } = await tx.besichtigung.updateMany({
      where: { id, version, status: "ENTWURF" },
      data: {
        datum: d.datum,
        teilnehmer: d.teilnehmer,
        eindruck: d.eindruck,
        positionen: d.positionen ? positionen : undefined,
        fragen: d.fragen,
        version: { increment: 1 },
      },
    });
    await pruefeAktualisiert(count, () => tx.besichtigung.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Besichtigung", id, { felder: Object.keys(d).join(",") });
    return { id, version: version + 1 };
  });
}

/** Verwirft einen Entwurf (Unterangabe, Web-Sitzung ab EDITOR); Fotos bleiben als Dokumente am Objekt. */
export async function loescheBesichtigung(akteur: Akteur, id: string) {
  verlangeUnterangabeLoeschen(akteur);
  const b = await db.besichtigung.findUnique({ where: { id }, select: { wohnobjektId: true, status: true } });
  if (!b) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { wohnobjektId: b.wohnobjektId }, "aendern", UNBEKANNT);
  if (b.status !== "ENTWURF") throw new RegelFehler("Nur Entwürfe lassen sich verwerfen.");
  await db.$transaction(async (tx) => {
    const { count } = await tx.besichtigung.deleteMany({ where: { id, status: "ENTWURF" } });
    if (count === 0) throw new RegelFehler("Nur Entwürfe lassen sich verwerfen.");
    await auditEintrag(tx, akteur, "loeschen", "Besichtigung", id, { wohnobjektId: b.wohnobjektId });
  });
  return { wohnobjektId: b.wohnobjektId };
}
