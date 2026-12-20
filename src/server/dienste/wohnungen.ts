import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { heute } from "@/lib/datum";
import type { WohnungsZeile } from "@/lib/wohnungs-liste";
import { aktuelles } from "@/lib/zeitraum";
import { aktuellBedingung, istDoppelt, pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";
import { wohnungAendernSchema, wohnungSchema, type WohnungDaten } from "./schemata";

const UNBEKANNT = "Diese Wohnung gibt es nicht.";
const DOPPELT = new EingabeFehler({ bezeichnung: "Diese Bezeichnung gibt es in diesem Wohnobjekt schon." });

/** Formularfelder → Prisma-Felder (kaufpreis in Euro → kaufpreisCent). Nicht übergebene Felder bleiben weg. */
function zuPrisma<T extends Partial<WohnungDaten>>(daten: T): Omit<T, "kaufpreis"> & { kaufpreisCent?: number | null } {
  const { kaufpreis, ...rest } = daten;
  return kaufpreis === undefined ? rest : { ...rest, kaufpreisCent: kaufpreis };
}

/** Wohnungen (optional eines Wohnobjekts) mit Wohnobjekt und aktuellem Mietverhältnis (oder null). */
export async function listeWohnungen(akteur: Akteur, filter: { wohnobjektId?: string } = {}) {
  verlangeLesen(akteur);
  const liste = await db.wohnung.findMany({
    where: filter.wohnobjektId ? { wohnobjektId: filter.wohnobjektId } : {},
    orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }],
    include: {
      wohnobjekt: { select: { id: true, name: true } },
      mietverhaeltnisse: { where: aktuellBedingung(heute()), take: 1, select: { id: true } },
    },
  });
  return liste.map(({ mietverhaeltnisse, ...w }) => ({ ...w, aktuellesMietverhaeltnisId: mietverhaeltnisse[0]?.id ?? null }));
}

/**
 * Alle Wohnungen objektübergreifend für die Seite /wohnungen: Wohnobjekt, Lage, Wohnfläche, laufendes und nächstes
 * künftiges Mietverhältnis mit den Namen der Mieter. Eine Abfrage mit eingebetteten Relationen (kein N+1); frühere
 * Mietverhältnisse werden gar nicht erst geladen.
 */
export async function listeWohnungenMitMietern(akteur: Akteur): Promise<WohnungsZeile[]> {
  verlangeLesen(akteur);
  const stichtag = heute();
  const liste = await db.wohnung.findMany({
    orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }],
    select: {
      id: true,
      bezeichnung: true,
      lage: true,
      wohnflaecheQm: true,
      wohnobjekt: { select: { id: true, name: true } },
      mietverhaeltnisse: {
        where: { OR: [{ ende: null }, { ende: { gte: stichtag } }] },
        orderBy: { beginn: "asc" },
        select: { id: true, beginn: true, ende: true, mieter: { orderBy: { erstelltAm: "asc" }, select: { name: true } } },
      },
    },
  });
  return liste.map(({ mietverhaeltnisse, wohnflaecheQm, ...w }) => {
    const aktuell = aktuelles(mietverhaeltnisse, stichtag);
    const naechstes = mietverhaeltnisse.find((mv) => mv.beginn.getTime() > stichtag.getTime()) ?? null;
    const namen = (mv: { mieter: { name: string }[] }) => mv.mieter.map((m) => m.name);
    return {
      ...w,
      wohnflaecheQm: wohnflaecheQm === null ? null : wohnflaecheQm.toNumber(),
      aktuell: aktuell && { id: aktuell.id, mieter: namen(aktuell) },
      naechstes: naechstes && { id: naechstes.id, beginn: naechstes.beginn, mieter: namen(naechstes) },
    };
  });
}

/** Wohnung mit Wohnobjekt und allen Mietverhältnissen (neueste zuerst) samt Mietern. */
export async function holeWohnung(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const w = await db.wohnung.findUnique({
    where: { id },
    include: {
      wohnobjekt: { select: { id: true, name: true, strasse: true, plz: true, ort: true } },
      mietverhaeltnisse: {
        orderBy: { beginn: "desc" },
        include: { mieter: { orderBy: { erstelltAm: "asc" } } },
      },
    },
  });
  if (!w) throw new NichtGefundenFehler(UNBEKANNT);
  return w;
}

export async function legeWohnungAn(akteur: Akteur, wohnobjektId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const daten = pruefe(wohnungSchema, eingabe);
  try {
    return await db.$transaction(async (tx) => {
      const objekt = await tx.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { id: true } });
      if (!objekt) throw new NichtGefundenFehler("Dieses Wohnobjekt gibt es nicht.");
      const w = await tx.wohnung.create({ data: { ...zuPrisma(daten), wohnobjektId } });
      await auditEintrag(tx, akteur, "anlegen", "Wohnung", w.id, { bezeichnung: w.bezeichnung, wohnobjektId });
      return w;
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw DOPPELT;
    throw fehler;
  }
}

/** Ändert nur die übergebenen Felder (z. B. nur Stammdaten oder nur Kaufdaten). */
export async function aendereWohnung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = zuPrisma(pruefe(wohnungAendernSchema, eingabe));
  try {
    return await db.$transaction(async (tx) => {
      const { count } = await tx.wohnung.updateMany({
        where: { id, version },
        data: { ...daten, version: { increment: 1 } },
      });
      await pruefeAktualisiert(count, () => tx.wohnung.findUnique({ where: { id } }), UNBEKANNT);
      await auditEintrag(tx, akteur, "aendern", "Wohnung", id, { felder: Object.keys(daten) });
      return tx.wohnung.findUniqueOrThrow({ where: { id } });
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw DOPPELT;
    throw fehler;
  }
}

export async function loescheWohnung(akteur: Akteur, id: string) {
  verlangeVerwalten(akteur);
  return db.$transaction(async (tx) => {
    const w = await tx.wohnung.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            mietverhaeltnisse: true,
            abrechnungen: true,
            dokumente: true,
            emails: true,
            emailRegeln: true,
            darlehen: true,
            grundsteuern: true,
            buchungen: true,
            aufgaben: true,
            vertraege: true,
            zaehler: true,
          },
        },
      },
    });
    if (!w) throw new NichtGefundenFehler(UNBEKANNT);
    pruefeLoeschbar("Die Wohnung", [
      [w._count.mietverhaeltnisse, "Mietverhältnis", "Mietverhältnisse"],
      [w._count.abrechnungen, "Abrechnung", "Abrechnungen"],
      [w._count.dokumente, "Dokument", "Dokumente"],
      [w._count.emails, "E-Mail", "E-Mails"],
      [w._count.emailRegeln, "E-Mail-Regel", "E-Mail-Regeln"],
      [w._count.darlehen, "Darlehen", "Darlehen"],
      [w._count.grundsteuern, "Grundsteuer-Eintrag", "Grundsteuer-Einträge"],
      [w._count.buchungen, "Buchung", "Buchungen"],
      [w._count.aufgaben, "Aufgabe", "Aufgaben"],
      [w._count.vertraege, "Vertrag", "Verträge"],
      [w._count.zaehler, "Zähler", "Zähler"],
    ]);
    await tx.wohnung.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Wohnung", id, { bezeichnung: w.bezeichnung });
    return { wohnobjektId: w.wohnobjektId };
  });
}
