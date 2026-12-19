import { heute } from "@/lib/datum";
import { sortiereKontakte } from "@/lib/kontakt-rolle";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { aktuellBedingung, pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";
import { wohnobjektSchema } from "./schemata";

const UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";

/** Wohnobjekte mit Hausverwaltung, Zahl der Wohnungen und davon aktuell vermieteten. */
export async function listeWohnobjekte(akteur: Akteur) {
  verlangeLesen(akteur);
  const liste = await db.wohnobjekt.findMany({
    orderBy: { name: "asc" },
    include: {
      hausverwaltung: { select: { id: true, name: true } },
      wohnungen: {
        select: { id: true, mietverhaeltnisse: { where: aktuellBedingung(heute()), select: { id: true } } },
      },
    },
  });
  return liste.map(({ wohnungen, ...w }) => ({
    ...w,
    anzahlWohnungen: wohnungen.length,
    anzahlVermietet: wohnungen.filter((x) => x.mietverhaeltnisse.length > 0).length,
  }));
}

/** Wohnobjekt mit Hausverwaltung, Kontakten und Wohnungen; je Wohnung das aktuelle Mietverhältnis (oder null). */
export async function holeWohnobjekt(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const w = await db.wohnobjekt.findUnique({
    where: { id },
    include: {
      hausverwaltung: { select: { id: true, name: true } },
      kontakte: true,
      wohnungen: {
        orderBy: { bezeichnung: "asc" },
        include: {
          mietverhaeltnisse: {
            where: aktuellBedingung(heute()),
            take: 1,
            include: { mieter: { orderBy: { erstelltAm: "asc" } } },
          },
        },
      },
    },
  });
  if (!w) throw new NichtGefundenFehler(UNBEKANNT);
  const { wohnungen, kontakte, ...rest } = w;
  return {
    ...rest,
    kontakte: sortiereKontakte(kontakte),
    wohnungen: wohnungen.map(({ mietverhaeltnisse, ...wohnung }) => ({
      ...wohnung,
      aktuellesMietverhaeltnis: mietverhaeltnisse[0] ?? null,
    })),
  };
}

async function pruefeHausverwaltung(tx: Tx, hausverwaltungId: string | null) {
  if (!hausverwaltungId) return;
  const hv = await tx.hausverwaltung.findUnique({ where: { id: hausverwaltungId }, select: { id: true } });
  if (!hv) throw new EingabeFehler({ hausverwaltungId: "Diese Hausverwaltung gibt es nicht." });
}

export async function legeWohnobjektAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const daten = pruefe(wohnobjektSchema, eingabe);
  return db.$transaction(async (tx) => {
    await pruefeHausverwaltung(tx, daten.hausverwaltungId);
    const w = await tx.wohnobjekt.create({ data: daten });
    await auditEintrag(tx, akteur, "anlegen", "Wohnobjekt", w.id, { name: w.name });
    return w;
  });
}

export async function aendereWohnobjekt(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(wohnobjektSchema, eingabe);
  return db.$transaction(async (tx) => {
    await pruefeHausverwaltung(tx, daten.hausverwaltungId);
    const { count } = await tx.wohnobjekt.updateMany({
      where: { id, version },
      data: { ...daten, version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.wohnobjekt.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Wohnobjekt", id, { felder: Object.keys(daten) });
    return tx.wohnobjekt.findUniqueOrThrow({ where: { id } });
  });
}

export async function loescheWohnobjekt(akteur: Akteur, id: string) {
  verlangeVerwalten(akteur);
  await db.$transaction(async (tx) => {
    const w = await tx.wohnobjekt.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            wohnungen: true,
            dokumente: true,
            emails: true,
            emailRegeln: true,
            kontakte: true,
            darlehen: true,
            buchungen: true,
            aufgaben: true,
            vertraege: true,
            zaehler: true,
          },
        },
      },
    });
    if (!w) throw new NichtGefundenFehler(UNBEKANNT);
    pruefeLoeschbar("Das Wohnobjekt", [
      [w._count.wohnungen, "Wohnung", "Wohnungen"],
      [w._count.dokumente, "Dokument", "Dokumente"],
      [w._count.emails, "E-Mail", "E-Mails"],
      [w._count.emailRegeln, "E-Mail-Regel", "E-Mail-Regeln"],
      [w._count.kontakte, "Kontakt", "Kontakte"],
      [w._count.darlehen, "Darlehen", "Darlehen"],
      [w._count.buchungen, "Buchung", "Buchungen"],
      [w._count.aufgaben, "Aufgabe", "Aufgaben"],
      [w._count.vertraege, "Vertrag", "Verträge"],
      [w._count.zaehler, "Zähler", "Zähler"],
    ]);
    await tx.wohnobjekt.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Wohnobjekt", id, { name: w.name });
  });
}
