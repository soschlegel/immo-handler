import { heute } from "@/lib/datum";
import type { StatusFilter } from "@/lib/objekt-status";
import { objektStatusBedingung, und } from "@/server/access/bestand";
import { nutzungAm } from "@/lib/nutzung";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { statusWechselErlaubt, type ObjektStatus } from "@/lib/objekt-status";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import {
  eigentuemerFuerNeuesObjekt,
  hausverwaltungBedingung,
  ladeSicht,
  undBereich,
  verlangeWohnobjekt,
  wohnobjektBedingung,
  wohnungBedingung,
} from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { eigentuemerWahl, gibEigentum } from "@/server/eigentum/neues-objekt";
import { aktuellBedingung, pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";
import { listeKontakte } from "./kontakte";
import { pruefeVergleichsmiete, vergleichsmieteZuPrisma } from "@/server/kaufrechner/vergleichsmiete-pruefung";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { hausSchema, wohnobjektSchema, type WohnobjektDaten } from "./schemata";

const UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";

/** Wohnobjekte mit Hausverwaltung, Zahl der Einheiten, davon aktuell vermieteten und selbst genutzten, Arten. */
export async function listeWohnobjekte(akteur: Akteur, status: StatusFilter = "bestand") {
  verlangeLesen(akteur);
  const stichtag = heute();
  const sicht = await ladeSicht(akteur);
  const liste = await db.wohnobjekt.findMany({
    // Paket „kaufrechner“: Vorgabe nur Bestand (Filter „Kandidaten | Verworfen | alle“).
    where: und(objektStatusBedingung(status), wohnobjektBedingung(sicht)),
    orderBy: { name: "asc" },
    include: {
      hausverwaltung: { select: { id: true, name: true } },
      wohnungen: {
        where: wohnungBedingung(sicht),
        select: {
          id: true,
          art: true,
          mietverhaeltnisse: { where: aktuellBedingung(stichtag), select: { beginn: true, ende: true } },
          selbstnutzungen: { where: aktuellBedingung(stichtag), select: { beginn: true, ende: true } },
        },
      },
    },
  });
  return liste.map(({ wohnungen, ...w }) => {
    const nutzungen = wohnungen.map((x) => nutzungAm(x.mietverhaeltnisse, x.selbstnutzungen, stichtag));
    return {
      ...w,
      anzahlWohnungen: wohnungen.length,
      anzahlVermietet: nutzungen.filter((n) => n === "vermietet").length,
      anzahlSelbstGenutzt: nutzungen.filter((n) => n === "selbst").length,
      arten: wohnungen.map((x) => x.art),
    };
  });
}

/** Wohnobjekt mit Hausverwaltung, Kontakten und Wohnungen; je Wohnung das aktuelle Mietverhältnis (oder null). */
export async function holeWohnobjekt(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  await verlangeWohnobjekt(akteur, id, "lesen", UNBEKANNT);
  const sicht = await ladeSicht(akteur);
  // Hülle (nur einzelne Einheiten gehören ihm): Stammdaten, Hausverwaltung und Kontakte am Objekt sind lesbar,
  // fremde Einheiten nicht.
  const w = await db.wohnobjekt.findUnique({
    where: { id },
    include: {
      hausverwaltung: { select: { id: true, name: true } },
      wohnungen: {
        where: wohnungBedingung(sicht),
        orderBy: { bezeichnung: "asc" },
        include: {
          mietverhaeltnisse: {
            where: aktuellBedingung(heute()),
            take: 1,
            include: { mieter: { orderBy: MIETER_REIHENFOLGE } },
          },
          selbstnutzungen: { where: aktuellBedingung(heute()), take: 1, select: { beginn: true, ende: true } },
        },
      },
    },
  });
  if (!w) throw new NichtGefundenFehler(UNBEKANNT);
  const { wohnungen, ...rest } = w;
  return {
    ...rest,
    kontakte: await listeKontakte(akteur, { art: "wohnobjekt", id }),
    wohnungen: wohnungen.map(({ mietverhaeltnisse, selbstnutzungen, ...wohnung }) => ({
      ...wohnung,
      aktuellesMietverhaeltnis: mietverhaeltnisse[0] ?? null,
      nutzung: nutzungAm(mietverhaeltnisse, selbstnutzungen, heute()),
      selbstSeit: selbstnutzungen[0]?.beginn ?? null,
    })),
  };
}

/** Die Hausverwaltung muss es geben und (eingeschränkte Sicht) für den Akteur sichtbar sein. */
async function pruefeHausverwaltung(tx: Tx, akteur: Akteur, hausverwaltungId: string | null) {
  if (!hausverwaltungId) return;
  const bereich = hausverwaltungBedingung(await ladeSicht(akteur));
  const hv = await tx.hausverwaltung.findFirst({ where: undBereich({ id: hausverwaltungId }, bereich), select: { id: true } });
  if (!hv) throw new EingabeFehler({ hausverwaltungId: "Diese Hausverwaltung gibt es nicht." });
}

/** Formularfelder → Prisma-Felder (angebotspreis in Cent → angebotspreisCent); nicht übergebene bleiben weg. */
function objektDaten(daten: WohnobjektDaten) {
  const { angebotspreis, entfernung, ...rest } = vergleichsmieteZuPrisma(daten);
  return {
    ...rest,
    ...(angebotspreis === undefined ? {} : { angebotspreisCent: angebotspreis }),
    // Paket „steuer2“
    ...(entfernung === undefined ? {} : { entfernungZehntelKm: entfernung }),
  };
}

const MELDUNG_STATUS_BESTAND =
  "In den Bestand kommt ein Kaufkandidat nur über „Gekauft – in den Bestand übernehmen“ in der Web-Oberfläche; ein Objekt im Bestand wird nicht wieder zum Kandidaten.";

/** Statuswechsel über Formular, REST und MCP (Paket „kaufrechner“): nach BESTAND und aus BESTAND heraus nie. */
async function pruefeStatusWechsel(tx: Tx, id: string, neu: ObjektStatus | undefined) {
  if (neu === undefined) return;
  const alt = await tx.wohnobjekt.findUnique({ where: { id }, select: { status: true } });
  if (alt && !statusWechselErlaubt(alt.status, neu)) throw new RegelFehler(MELDUNG_STATUS_BESTAND);
}

export async function legeWohnobjektAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const daten = pruefe(wohnobjektSchema, eingabe);
  const eigentuemerId = await eigentuemerFuerNeuesObjekt(akteur, eigentuemerWahl(eingabe));
  return db.$transaction(async (tx) => {
    await pruefeHausverwaltung(tx, akteur, daten.hausverwaltungId);
    await pruefeVergleichsmiete(tx, akteur, null, daten);
    const w = await tx.wohnobjekt.create({ data: objektDaten(daten) });
    await auditEintrag(tx, akteur, "anlegen", "Wohnobjekt", w.id, { name: w.name, ...(w.status !== "BESTAND" ? { status: w.status } : {}) });
    await gibEigentum(tx, akteur, eigentuemerId, w.id);
    return w;
  });
}

/**
 * Selbstständiges Haus in einem Schritt (Paket „Häuser“): Wohnobjekt ohne WEG mit genau einer Einheit der Art Haus
 * (Bezeichnung „Haus“), optional selbst genutzt ab einem Tag. Liefert Wohnobjekt und Einheit.
 */
export async function legeHausAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const d = pruefe(hausSchema, eingabe);
  const eigentuemerId = await eigentuemerFuerNeuesObjekt(akteur, eigentuemerWahl(eingabe));
  return db.$transaction(async (tx) => {
    const objekt = await tx.wohnobjekt.create({
      data: { name: d.name, strasse: d.strasse, plz: d.plz, ort: d.ort, baujahr: d.baujahr, notiz: d.notiz, weg: false },
    });
    const haus = await tx.wohnung.create({
      data: {
        wohnobjektId: objekt.id,
        art: "HAUS",
        bezeichnung: "Haus",
        wohnflaecheQm: d.wohnflaecheQm,
        zimmer: d.zimmer,
        grundstuecksflaecheQm: d.grundstuecksflaecheQm,
      },
    });
    await auditEintrag(tx, akteur, "anlegen", "Wohnobjekt", objekt.id, { name: objekt.name, haus: true });
    await auditEintrag(tx, akteur, "anlegen", "Wohnung", haus.id, { bezeichnung: haus.bezeichnung, wohnobjektId: objekt.id, art: "HAUS" });
    if (d.selbstGenutztAb) {
      const s = await tx.selbstnutzung.create({ data: { wohnungId: haus.id, beginn: d.selbstGenutztAb } });
      await auditEintrag(tx, akteur, "anlegen", "Selbstnutzung", s.id, { wohnungId: haus.id });
    }
    await gibEigentum(tx, akteur, eigentuemerId, objekt.id);
    return { wohnobjekt: objekt, wohnung: haus };
  });
}

export async function aendereWohnobjekt(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(wohnobjektSchema, eingabe);
  await verlangeWohnobjekt(akteur, id, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    await pruefeHausverwaltung(tx, akteur, daten.hausverwaltungId);
    await pruefeStatusWechsel(tx, id, daten.status);
    await pruefeVergleichsmiete(tx, akteur, await tx.wohnobjekt.findUnique({ where: { id } }), daten);
    const { count } = await tx.wohnobjekt.updateMany({
      where: { id, version },
      data: { ...objektDaten(daten), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.wohnobjekt.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Wohnobjekt", id, { felder: Object.keys(daten) });
    return tx.wohnobjekt.findUniqueOrThrow({ where: { id } });
  });
}

/** Arten, die beim Löschen eines Wohnobjekts per Cascade mitgehen (Einzahl, Mehrzahl). */
const MITGELOESCHT = {
  szenarien: ["Szenario im Kaufrechner", "Szenarien im Kaufrechner"],
  besichtigungen: ["Besichtigung", "Besichtigungen"],
  bauteilZustaende: ["Bauteil-Zustand", "Bauteil-Zustände"],
  unterlagen: ["Unterlage", "Unterlagen"],
  unterlagenHinweise: ["Hinweis zu den Unterlagen", "Hinweise zu den Unterlagen"],
  auslesevorschlaege: ["Vorschlag aus Dokumenten", "Vorschläge aus Dokumenten"],
  eigentumsanteile: ["Eigentumsanteil", "Eigentumsanteile"],
  freigaben: ["Freigabe für eine Person", "Freigaben für Personen"],
} as const;

/** Je Art „3 Szenarien“ usw., nur Arten mit Einträgen; dazu Energieausweis und Vermieterangaben (je höchstens einer). */
async function zaehleMitgeloescht(tx: Tx | typeof db, id: string): Promise<string[] | null> {
  const w = await tx.wohnobjekt.findUnique({
    where: { id },
    select: {
      _count: { select: Object.fromEntries(Object.keys(MITGELOESCHT).map((k) => [k, true])) as Record<keyof typeof MITGELOESCHT, true> },
      energieausweis: { select: { id: true } },
      vermieterangaben: { select: { id: true } },
    },
  });
  if (!w) return null;
  const zeilen = (Object.keys(MITGELOESCHT) as (keyof typeof MITGELOESCHT)[]).flatMap((k) => {
    const n = w._count[k];
    return n > 0 ? [`${n} ${MITGELOESCHT[k][n === 1 ? 0 : 1]}`] : [];
  });
  if (w.energieausweis) zeilen.push("Energieausweis-Angaben");
  if (w.vermieterangaben) zeilen.push("Vermieterangaben für Mietverträge");
  return zeilen;
}

/**
 * Was beim Löschen des Wohnobjekts mitgelöscht wird (für die Rückfrage), je Art mit Anzahl; leer, wenn nichts.
 * Nur für Administratoren wie das Löschen selbst (sie sehen alle Einträge, die Zahlen verraten nichts Fremdes).
 */
export async function mitgeloeschtMitWohnobjekt(akteur: Akteur, id: string): Promise<string[]> {
  verlangeVerwalten(akteur);
  const zeilen = await zaehleMitgeloescht(db, id);
  if (!zeilen) throw new NichtGefundenFehler(UNBEKANNT);
  return zeilen;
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
            schaeden: true,
            vertraege: true,
            zaehler: true,
            hauskosten: true,
            abschreibungen: true,
          },
        },
      },
    });
    if (!w) throw new NichtGefundenFehler(UNBEKANNT);
    pruefeLoeschbar("Das Wohnobjekt", [
      [w._count.abschreibungen, "Abschreibungsreihe", "Abschreibungsreihen"],
      [w._count.wohnungen, "Einheit", "Einheiten"],
      [w._count.dokumente, "Dokument", "Dokumente"],
      [w._count.emails, "E-Mail", "E-Mails"],
      [w._count.emailRegeln, "E-Mail-Regel", "E-Mail-Regeln"],
      [w._count.kontakte, "Kontakt", "Kontakte"],
      [w._count.darlehen, "Darlehen", "Darlehen"],
      [w._count.buchungen, "Buchung", "Buchungen"],
      [w._count.aufgaben, "Aufgabe", "Aufgaben"],
      [w._count.schaeden, "Schaden", "Schäden"],
      [w._count.vertraege, "Vertrag", "Verträge"],
      [w._count.zaehler, "Zähler", "Zähler"],
      [w._count.hauskosten, "Hauskosten-Aufstellung", "Hauskosten-Aufstellungen"],
    ]);
    // Was per Cascade mitgeht, steht im AuditLog (Zahlen je Art).
    const mitgeloescht = (await zaehleMitgeloescht(tx, id)) ?? [];
    await tx.ausgehendeMail.deleteMany({ where: { wohnobjektId: id, status: "ENTWURF" } });
    await tx.wohnobjekt.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Wohnobjekt", id, {
      name: w.name,
      ...(mitgeloescht.length > 0 ? { mitgeloescht: mitgeloescht.join(", ") } : {}),
    });
  });
}
