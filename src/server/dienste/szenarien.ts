// Szenarien des Kaufrechners (Paket „kaufrechner“) an einem Wohnobjekt – Kaufkandidat oder Bestand (z. B.
// Anschlussfinanzierung). Eingaben als geprüftes JSON (`src/lib/kaufrechner/eingaben.ts`), Ergebnisse werden beim
// Lesen berechnet und nie gespeichert. Rechte wie Einträge am Objekt: lesen ab VIEWER, anlegen/ändern ab EDITOR (auch
// per Schreib-Key), löschen als Unterangabe (Web-Sitzung); eingeschränkte Sicht über `szenarioBedingung`/`verlangeOrt`.
// Höchstens ein Hauptszenario je Objekt (Teil-Eindeutigkeit); das erste Szenario eines Objekts wird Hauptszenario.

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { heute } from "@/lib/datum";
import {
  eingabenStrengSchema,
  fuegeEingabenZusammen,
  leseEingaben,
  rechneSzenario,
  SZENARIO_NUTZUNGEN,
  type Eingaben,
} from "@/lib/kaufrechner";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, szenarioBedingung, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { ladeRahmenDaten } from "@/server/kaufrechner/rahmen";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Dieses Szenario gibt es nicht.";
const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";

const nameSchema = z.string({ error: "Bitte einen Namen angeben." }).trim().min(1, "Bitte einen Namen angeben.").max(100, "Höchstens 100 Zeichen.");
const nutzungSchema = z.enum(SZENARIO_NUTZUNGEN, { error: "Bitte Vermietung oder Eigennutzung wählen." });

const anlegenSchema = z.object({
  wohnobjektId: z.string({ error: "Bitte das Wohnobjekt angeben." }).min(1).max(50),
  name: nameSchema,
  nutzung: nutzungSchema.optional(),
  hauptszenario: z.boolean().optional(),
  eingaben: eingabenStrengSchema.optional(),
});

const aendernSchema = z.object({
  name: nameSchema.optional(),
  nutzung: nutzungSchema.optional(),
  hauptszenario: z.boolean().optional(),
  eingaben: eingabenStrengSchema.optional(),
});

/** Rechenrahmen eines Objekts (für neue Szenarien und die Oberfläche). */
export async function holeRechenrahmen(akteur: Akteur, wohnobjektId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnobjektId }, "lesen", OBJEKT_UNBEKANNT);
  const d = await ladeRahmenDaten(db, wohnobjektId);
  return { rahmen: d.rahmen, vorschlagKaltmieteCent: d.vorschlagKaltmieteCent, status: d.objekt.status, name: d.objekt.name };
}

function mitEingaben<T extends { eingaben: Prisma.JsonValue }>(s: T): Omit<T, "eingaben"> & { eingaben: Eingaben } {
  return { ...s, eingaben: leseEingaben(s.eingaben) };
}

/** Szenarien, optional eines Objekts; Hauptszenario zuerst, dann nach Name. Seite für REST/MCP. */
export async function listeSzenarien(akteur: Akteur, filter: { wohnobjektId?: string; offset?: number; anzahl?: number } = {}) {
  verlangeLesen(akteur);
  if (filter.wohnobjektId) await verlangeOrt(akteur, { wohnobjektId: filter.wohnobjektId }, "lesen", OBJEKT_UNBEKANNT);
  const where = undBereich(filter.wohnobjektId ? { wohnobjektId: filter.wohnobjektId } : {}, szenarioBedingung(await ladeSicht(akteur)));
  const [gesamt, liste] = await Promise.all([
    db.szenario.count({ where }),
    db.szenario.findMany({
      where,
      orderBy: [{ wohnobjektId: "asc" }, { hauptszenario: "desc" }, { name: "asc" }, { id: "asc" }],
      skip: filter.offset ?? 0,
      take: filter.anzahl ?? 200,
      include: { wohnobjekt: { select: { id: true, name: true, status: true } } },
    }),
  ]);
  return { eintraege: liste.map(mitEingaben), gesamt };
}

/** Szenario mit Rahmen und berechnetem Ergebnis (nicht gespeichert). */
export async function holeSzenario(akteur: Akteur, id: string, stichtag: Date = heute()) {
  verlangeLesen(akteur);
  const roh = await db.szenario.findUnique({ where: { id }, include: { wohnobjekt: { select: { id: true, name: true, status: true } } } });
  if (!roh) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { wohnobjektId: roh.wohnobjektId }, "lesen", UNBEKANNT);
  const szenario = mitEingaben(roh);
  const d = await ladeRahmenDaten(db, roh.wohnobjektId);
  return { szenario, rahmen: d.rahmen, vorschlagKaltmieteCent: d.vorschlagKaltmieteCent, ergebnis: rechneSzenario(szenario.eingaben, szenario.nutzung, d.rahmen, stichtag) };
}

async function setzeHauptszenario(tx: Tx, wohnobjektId: string, id: string | null) {
  await tx.szenario.updateMany({ where: { wohnobjektId, hauptszenario: true, ...(id ? { NOT: { id } } : {}) }, data: { hauptszenario: false } });
}

/** Neues Szenario; ohne Eingaben mit Vorgaben (bei Bestand Kaltmiete aus den laufenden Mietverhältnissen). */
export async function legeSzenarioAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const d = pruefe(anlegenSchema, eingabe);
  await verlangeOrt(akteur, { wohnobjektId: d.wohnobjektId }, "aendern", OBJEKT_UNBEKANNT);
  const rahmen = await ladeRahmenDaten(db, d.wohnobjektId);
  let eingaben = fuegeEingabenZusammen(leseEingaben({}), d.eingaben);
  if (d.eingaben?.vermietung?.kaltmieteMonatCent === undefined && rahmen.vorschlagKaltmieteCent) {
    eingaben = { ...eingaben, vermietung: { ...eingaben.vermietung, kaltmieteMonatCent: rahmen.vorschlagKaltmieteCent } };
  }
  return db.$transaction(async (tx) => {
    const vorhanden = await tx.szenario.count({ where: { wohnobjektId: d.wohnobjektId } });
    const haupt = d.hauptszenario ?? vorhanden === 0;
    if (haupt) await setzeHauptszenario(tx, d.wohnobjektId, null);
    const s = await tx.szenario.create({
      data: { wohnobjektId: d.wohnobjektId, name: d.name, nutzung: d.nutzung ?? "VERMIETUNG", hauptszenario: haupt, eingaben },
    });
    await auditEintrag(tx, akteur, "anlegen", "Szenario", s.id, { wohnobjektId: d.wohnobjektId, nutzung: s.nutzung });
    return mitEingaben(s);
  });
}

/** Ändert Name, Nutzung, Hauptszenario und/oder Eingaben (je Block zusammengeführt, siehe `fuegeEingabenZusammen`). */
export async function aendereSzenario(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(aendernSchema, eingabe);
  const alt = await db.szenario.findUnique({ where: { id }, select: { wohnobjektId: true, eingaben: true, hauptszenario: true } });
  if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { wohnobjektId: alt.wohnobjektId }, "aendern", UNBEKANNT);
  if (d.hauptszenario === false && alt.hauptszenario) {
    throw new EingabeFehler({ hauptszenario: "Bitte stattdessen ein anderes Szenario zum Hauptszenario machen." });
  }
  const eingaben = fuegeEingabenZusammen(leseEingaben(alt.eingaben), d.eingaben);
  return db.$transaction(async (tx) => {
    if (d.hauptszenario) await setzeHauptszenario(tx, alt.wohnobjektId, id);
    const { count } = await tx.szenario.updateMany({
      where: { id, version },
      data: { name: d.name, nutzung: d.nutzung, hauptszenario: d.hauptszenario, eingaben, version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.szenario.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Szenario", id, { felder: Object.keys(d).filter((k) => d[k as keyof typeof d] !== undefined) });
    return mitEingaben(await tx.szenario.findUniqueOrThrow({ where: { id } }));
  });
}

/** Kopie eines Szenarios am selben Objekt („Kopie von …“), nie Hauptszenario. */
export async function kopiereSzenario(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  const alt = await db.szenario.findUnique({ where: { id } });
  if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { wohnobjektId: alt.wohnobjektId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const s = await tx.szenario.create({
      data: {
        wohnobjektId: alt.wohnobjektId,
        name: `Kopie von ${alt.name}`.slice(0, 100),
        nutzung: alt.nutzung,
        hauptszenario: false,
        eingaben: leseEingaben(alt.eingaben),
      },
    });
    await auditEintrag(tx, akteur, "anlegen", "Szenario", s.id, { wohnobjektId: alt.wohnobjektId, kopieVon: id });
    return mitEingaben(s);
  });
}

/** Löschen als Unterangabe (Web-Sitzung ab EDITOR); war es das Hauptszenario, wird das älteste übrige es. */
export async function loescheSzenario(akteur: Akteur, id: string): Promise<{ wohnobjektId: string }> {
  verlangeUnterangabeLoeschen(akteur);
  const alt = await db.szenario.findUnique({ where: { id }, select: { wohnobjektId: true, hauptszenario: true, name: true } });
  if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { wohnobjektId: alt.wohnobjektId }, "aendern", UNBEKANNT);
  await db.$transaction(async (tx) => {
    await tx.szenario.delete({ where: { id } });
    if (alt.hauptszenario) {
      const naechstes = await tx.szenario.findFirst({ where: { wohnobjektId: alt.wohnobjektId }, orderBy: { erstelltAm: "asc" }, select: { id: true } });
      if (naechstes) await tx.szenario.update({ where: { id: naechstes.id }, data: { hauptszenario: true } });
    }
    await auditEintrag(tx, akteur, "loeschen", "Szenario", id, { wohnobjektId: alt.wohnobjektId });
  });
  return { wohnobjektId: alt.wohnobjektId };
}
