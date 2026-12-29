import { und, wohnungStatusBedingung } from "@/server/access/bestand";
import type { StatusFilter } from "@/lib/objekt-status";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, undBereich, vergesseSicht, verlangeOrt, verlangeWohnobjekt, verlangeZusatzrecht, wohnungBedingung } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { heute } from "@/lib/datum";
import { nutzungAm } from "@/lib/nutzung";
import type { WohnungsZeile } from "@/lib/wohnungs-liste";
import { aktuelles } from "@/lib/zeitraum";
import { aktuellBedingung, istDoppelt, pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";
import { pruefeVergleichsmiete, vergleichsmieteZuPrisma } from "@/server/kaufrechner/vergleichsmiete-pruefung";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { wohnungAendernSchema, wohnungSchema, type WohnungDaten } from "./schemata";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { pruefeOhneAbschreibung } from "./ohne-abschreibung";

const UNBEKANNT = "Diese Einheit gibt es nicht.";
const DOPPELT = new EingabeFehler({ bezeichnung: "Diese Bezeichnung gibt es in diesem Wohnobjekt schon." });

/** Formularfelder → Prisma-Felder (kaufpreis in Euro → kaufpreisCent). Nicht übergebene Felder bleiben weg. */
function zuPrisma<T extends Partial<WohnungDaten>>(daten: T) {
  const { kaufpreis, ...rest } = vergleichsmieteZuPrisma(daten);
  return kaufpreis === undefined ? rest : { ...rest, kaufpreisCent: kaufpreis };
}

/**
 * Einheiten (optional eines Wohnobjekts) mit Wohnobjekt, aktuellem Mietverhältnis (oder null) und Nutzung heute
 * (vermietet, selbst genutzt, leer).
 */
export async function listeWohnungen(akteur: Akteur, filter: { wohnobjektId?: string; status?: StatusFilter } = {}, blatt?: Blatt) {
  verlangeLesen(akteur);
  const stichtag = heute();
  // Paket „kaufrechner“: ohne Wohnobjekt nur Einheiten im Bestand (Filter `status`), je Wohnobjekt alle.
  const basis = filter.wohnobjektId ? { wohnobjektId: filter.wohnobjektId } : (wohnungStatusBedingung(filter.status ?? "bestand") ?? {});
  const where = undBereich(basis, wohnungBedingung(await ladeSicht(akteur)));
  await zaehleFuerBlatt(blatt, () => db.wohnung.count({ where }));
  const liste = await db.wohnung.findMany({
    where,
    orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }, { id: "asc" }],
    ...blattAbfrage(blatt),
    include: {
      wohnobjekt: { select: { id: true, name: true } },
      mietverhaeltnisse: { where: aktuellBedingung(stichtag), take: 1, select: { id: true, beginn: true, ende: true } },
      selbstnutzungen: { where: aktuellBedingung(stichtag), take: 1, select: { beginn: true, ende: true } },
    },
  });
  return liste.map(({ mietverhaeltnisse, selbstnutzungen, ...w }) => ({
    ...w,
    aktuellesMietverhaeltnisId: mietverhaeltnisse[0]?.id ?? null,
    nutzung: nutzungAm(mietverhaeltnisse, selbstnutzungen, stichtag),
  }));
}

/**
 * Alle Wohnungen objektübergreifend für die Seite /wohnungen: Wohnobjekt, Lage, Wohnfläche, laufendes und nächstes
 * künftiges Mietverhältnis mit den Namen der Mieter. Eine Abfrage mit eingebetteten Relationen (kein N+1); frühere
 * Mietverhältnisse werden gar nicht erst geladen.
 */
export async function listeWohnungenMitMietern(akteur: Akteur, status: StatusFilter = "bestand"): Promise<WohnungsZeile[]> {
  verlangeLesen(akteur);
  const stichtag = heute();
  const liste = await db.wohnung.findMany({
    where: und(wohnungStatusBedingung(status), wohnungBedingung(await ladeSicht(akteur))),
    orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }],
    select: {
      id: true,
      art: true,
      bezeichnung: true,
      lage: true,
      wohnflaecheQm: true,
      wohnobjekt: { select: { id: true, name: true } },
      selbstnutzungen: { where: aktuellBedingung(stichtag), take: 1, select: { beginn: true, ende: true } },
      mietverhaeltnisse: {
        where: { OR: [{ ende: null }, { ende: { gte: stichtag } }] },
        orderBy: { beginn: "asc" },
        select: { id: true, beginn: true, ende: true, mieter: { orderBy: MIETER_REIHENFOLGE, select: { name: true } } },
      },
    },
  });
  return liste.map(({ mietverhaeltnisse, selbstnutzungen, wohnflaecheQm, ...w }) => {
    const aktuell = aktuelles(mietverhaeltnisse, stichtag);
    const nutzung = nutzungAm(mietverhaeltnisse, selbstnutzungen, stichtag);
    const naechstes = mietverhaeltnisse.find((mv) => mv.beginn.getTime() > stichtag.getTime()) ?? null;
    const namen = (mv: { mieter: { name: string }[] }) => mv.mieter.map((m) => m.name);
    return {
      ...w,
      wohnflaecheQm: wohnflaecheQm === null ? null : wohnflaecheQm.toNumber(),
      nutzung,
      selbstSeit: nutzung === "selbst" ? selbstnutzungen[0].beginn : null,
      aktuell: aktuell && { id: aktuell.id, mieter: namen(aktuell) },
      naechstes: naechstes && { id: naechstes.id, beginn: naechstes.beginn, mieter: namen(naechstes) },
    };
  });
}

/** Einheit mit Wohnobjekt, allen Mietverhältnissen (neueste zuerst) samt Mietern und den Selbstnutzungen. */
export async function holeWohnung(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnungId: id }, "lesen", UNBEKANNT);
  const w = await db.wohnung.findUnique({
    where: { id },
    include: {
      wohnobjekt: { select: { id: true, name: true, strasse: true, plz: true, ort: true, weg: true, status: true } },
      mietverhaeltnisse: {
        orderBy: { beginn: "desc" },
        include: { mieter: { orderBy: MIETER_REIHENFOLGE } },
      },
      selbstnutzungen: { orderBy: { beginn: "desc" } },
    },
  });
  if (!w) throw new NichtGefundenFehler(UNBEKANNT);
  return w;
}

export async function legeWohnungAn(akteur: Akteur, wohnobjektId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const daten = pruefe(wohnungSchema, eingabe);
  await verlangeNeueEinheit(akteur, wohnobjektId);
  try {
    return await db.$transaction(async (tx) => {
      const objekt = await tx.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { id: true } });
      if (!objekt) throw new NichtGefundenFehler("Dieses Wohnobjekt gibt es nicht.");
      await pruefeVergleichsmiete(tx, akteur, null, daten);
      const w = await tx.wohnung.create({ data: { ...zuPrisma(daten), wohnobjektId } });
      await auditEintrag(tx, akteur, "anlegen", "Wohnung", w.id, { bezeichnung: w.bezeichnung, wohnobjektId });
      vergesseSicht(akteur);
      return w;
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw DOPPELT;
    throw fehler;
  }
}

/**
 * Eingeschränkte Sicht: neue Einheiten nur in Objekten mit Änderungsrecht, und nur dort, wo sie danach sichtbar
 * bleiben (Objekt-Anteil eines eigenen Eigentümers oder Freigabe zum Bearbeiten) – sonst gehörte sie niemandem.
 */
async function verlangeNeueEinheit(akteur: Akteur, wohnobjektId: string) {
  await verlangeWohnobjekt(akteur, wohnobjektId, "aendern");
  const b = (await ladeSicht(akteur)).bereich;
  if (!b || b.freigaben.get(wohnobjektId) === "BEARBEITEN") return;
  const eigen = await db.eigentumsanteil.count({ where: { wohnobjektId, eigentuemerId: { in: b.eigentuemerIds } } });
  if (eigen === 0) {
    throw new RegelFehler("Neue Einheiten gehen nur in Wohnobjekten, an denen Ihr Eigentümer als Ganzes beteiligt ist. Bitte an einen Administrator wenden.");
  }
}

/** Ändert nur die übergebenen Felder (z. B. nur Stammdaten oder nur Kaufdaten). */
export async function aendereWohnung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { ohneAbschreibung, ohneAbschreibungGrund, ...roh } = pruefe(wohnungAendernSchema, eingabe);
  await verlangeOrt(akteur, { wohnungId: id }, "aendern", UNBEKANNT);
  try {
    return await db.$transaction(async (tx) => {
      // Paket „hinweise“: „Bewusst ohne Abschreibung“ (nur übergeben über REST/MCP; die Regeln an einer Stelle)
      const daten = { ...zuPrisma(roh), ...(await pruefeOhneAbschreibung(tx, id, { ohneAbschreibung, ohneAbschreibungGrund })) };
      await pruefeVergleichsmiete(tx, akteur, await tx.wohnung.findUnique({ where: { id } }), roh);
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
  await verlangeZusatzrecht(akteur, { wohnungId: id }, UNBEKANNT);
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
            schaeden: true,
            interessenten: true,
            vertraege: true,
            zaehler: true,
            selbstnutzungen: true,
            abschreibungen: true,
          },
        },
      },
    });
    if (!w) throw new NichtGefundenFehler(UNBEKANNT);
    pruefeLoeschbar(`${w.art === "HAUS" ? "Das Haus" : w.art === "STELLPLATZ" ? "Der Stellplatz" : "Die Wohnung"}`, [
      [w._count.mietverhaeltnisse, "Mietverhältnis", "Mietverhältnisse"],
      [w._count.abrechnungen, "Abrechnung", "Abrechnungen"],
      [w._count.dokumente, "Dokument", "Dokumente"],
      [w._count.emails, "E-Mail", "E-Mails"],
      [w._count.emailRegeln, "E-Mail-Regel", "E-Mail-Regeln"],
      [w._count.darlehen, "Darlehen", "Darlehen"],
      [w._count.grundsteuern, "Grundsteuer-Eintrag", "Grundsteuer-Einträge"],
      [w._count.buchungen, "Buchung", "Buchungen"],
      [w._count.aufgaben, "Aufgabe", "Aufgaben"],
      [w._count.schaeden, "Schaden", "Schäden"],
      [w._count.interessenten, "Interessent", "Interessenten"],
      [w._count.vertraege, "Vertrag", "Verträge"],
      [w._count.zaehler, "Zähler", "Zähler"],
      [w._count.selbstnutzungen, "Zeitraum der Selbstnutzung", "Zeiträume der Selbstnutzung"],
      [w._count.abschreibungen, "Abschreibungsreihe", "Abschreibungsreihen"],
    ]);
    // Paket „steuer“: geplante Zuführungen laut Wirtschaftsplan sind nur Hilfswerte des Steuer-Reports und gehen mit.
    await tx.ruecklagenplan.deleteMany({ where: { wohnungId: id } });
    await tx.ausgehendeMail.deleteMany({ where: { wohnungId: id, status: "ENTWURF" } });
    await tx.wohnung.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Wohnung", id, { bezeichnung: w.bezeichnung });
    return { wohnobjektId: w.wohnobjektId };
  });
}
