// Liste „Alle Dokumente“ (Paket „dokumente“, Seite /dokumente): Dokumente aller Orte, die die Person sehen darf, mit Filtern, Seite für
// Seite. Sichtbar ist genau, was auch die Liste am Ort zeigt: dieselbe Bedingung (`dokumentBedingung` aus sicht.ts), keine eigene
// Rechte-Logik. Geschützte Dokumente erscheinen wie dort nur mit Titel und Kennzeichen; die Datei gibt es nur mit Schreibrecht.

import type { DokumentKategorie, Prisma } from "@/generated/prisma/client";
import { jahrVon } from "@/lib/belege/jahr";
import { heute } from "@/lib/datum";
import type { Ort } from "@/lib/dokument-ort";
import { BESTAND_DOKUMENT } from "@/server/access/bestand";
import { verlangeLesen } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { dokumentBedingung, ladeSicht, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import { NEUESTE_ZUERST } from "@/server/dokumente/eintrag";
import { filterBedingung } from "@/server/dokumente/filter";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { VORGANG_SPALTEN } from "@/lib/vorgang/vorgang";
import { vorgangsAngabenFuer } from "@/server/vorgang/laden";
import { seitenLage } from "./blatt";

export const DOKUMENTE_PRO_SEITE = 25;

export interface UebersichtFilter {
  /** mit allem darunter: am Wohnobjekt auch Einheiten, Mietverhältnisse und Abrechnungen */
  ort?: Ort | null;
  kategorie?: DokumentKategorie;
  jahr?: number | null;
  fuerMieter?: boolean;
  ohneBelegdatum?: boolean;
  mitVorgang?: boolean;
  suche?: string;
  /** Vorgabe nur Bestand; true: auch an Kaufkandidaten und verworfenen Objekten, also alles Sichtbare. Mit `ort` zählt der Ort. */
  auchKandidaten?: boolean;
  sortierung?: "datum" | "titel";
  seite?: number;
}

const EINHEIT = { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } as const satisfies Prisma.WohnungSelect;

const ZEILE = {
  id: true,
  titel: true,
  kategorie: true,
  datum: true,
  erstelltAm: true,
  dateiname: true,
  mimeTyp: true,
  groesse: true,
  notiz: true,
  fuerMieter: true,
  geschuetzt: true,
  loeschenAb: true,
  abrechnungsRolle: true,
  version: true,
  emailId: true,
  wohnobjektId: true,
  wohnungId: true,
  mietverhaeltnisId: true,
  abrechnungId: true,
  ...VORGANG_SPALTEN,
  wohnobjekt: { select: { id: true, name: true } },
  wohnung: { select: EINHEIT },
  mietverhaeltnis: { select: { id: true, wohnung: { select: EINHEIT }, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } } },
  abrechnung: { select: { id: true, art: true, jahr: true, wohnung: { select: EINHEIT } } },
  buchungen: { select: { id: true }, take: 1 },
} as const satisfies Prisma.DokumentSelect;

const NACH_TITEL = [{ titel: "asc" }, ...NEUESTE_ZUERST] as const satisfies Prisma.DokumentOrderByWithRelationInput[];

export async function listeAlleDokumente(akteur: Akteur, f: UebersichtFilter = {}) {
  verlangeLesen(akteur);
  const sicht = await ladeSicht(akteur);
  const bereich = dokumentBedingung(sicht);
  const nurBestand = !f.auchKandidaten && !f.ort;
  const filter = filterBedingung({ ...f, mitUntergeordneten: true });
  const where = undBereich<Prisma.DokumentWhereInput>(nurBestand ? { AND: [filter, BESTAND_DOKUMENT] } : filter, bereich);
  const gesamt = await db.dokument.count({ where });
  const seiten = Math.max(1, Math.ceil(gesamt / DOKUMENTE_PRO_SEITE));
  const { seite, ab } = seitenLage(f, DOKUMENTE_PRO_SEITE, seiten);
  const zeilen = await db.dokument.findMany({
    where,
    select: ZEILE,
    orderBy: [...(f.sortierung === "titel" ? NACH_TITEL : NEUESTE_ZUERST)],
    skip: ab,
    take: DOKUMENTE_PRO_SEITE,
  });
  const aendern = darfSchreiben(akteur) ? dokumentBedingung(sicht, "aendern") : null;
  const bearbeitbar =
    aendern && zeilen.length > 0
      ? new Set((await db.dokument.findMany({ where: undBereich({ id: { in: zeilen.map((d) => d.id) } }, aendern), select: { id: true } })).map((d) => d.id))
      : null;
  const vorgaenge = await vorgangsAngabenFuer(db, sicht, zeilen);
  return {
    eintraege: zeilen.map(({ buchungen, ...d }) => ({
      ...d,
      zuVorgang: vorgaenge.get(d.id) ?? null,
      beleg: buchungen.length > 0,
      /** Schreibrecht am Ort: ändern und (bei geschützten) die Datei öffnen */
      bearbeitbar: aendern === null ? false : aendern === undefined || !!bearbeitbar?.has(d.id),
    })),
    gesamt,
    seite,
    seiten,
    /** alles Sichtbare ohne Filter; nur gezählt, wenn nichts gefunden wurde („leer“ oder „kein Treffer“) */
    vorhanden: gesamt > 0 ? gesamt : await db.dokument.count({ where: bereich }),
  };
}

export type UebersichtZeile = Awaited<ReturnType<typeof listeAlleDokumente>>["eintraege"][number];

/** Jahre für den Filter, neuestes zuerst: vom ältesten sichtbaren Dokument bis zum jüngsten, mindestens das laufende. */
export async function dokumentJahre(akteur: Akteur): Promise<number[]> {
  verlangeLesen(akteur);
  const where = dokumentBedingung(await ladeSicht(akteur));
  const [d, a] = await Promise.all([
    db.dokument.aggregate({ where, _min: { datum: true, erstelltAm: true }, _max: { datum: true } }),
    db.abrechnung.aggregate({ where: { dokumente: { some: where ?? {} } }, _min: { jahr: true }, _max: { jahr: true } }),
  ]);
  const jahre = [
    jahrVon(heute()),
    ...[d._min.datum, d._max.datum].flatMap((x) => (x ? [jahrVon(x)] : [])),
    ...(d._min.erstelltAm ? [jahrVon(heute(d._min.erstelltAm))] : []),
    ...[a._min.jahr, a._max.jahr].flatMap((x) => (x === null ? [] : [x])),
  ];
  // Vertippte Daten („0202“, „9999“) sollen die Auswahl nicht aufblähen.
  const bis = Math.min(Math.max(...jahre), jahrVon(heute()) + 5);
  const von = Math.max(Math.min(...jahre), 1900);
  return Array.from({ length: bis - von + 1 }, (_, i) => bis - i);
}
