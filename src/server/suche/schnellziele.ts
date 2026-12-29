// Schnellziele der Suche (Paket „suche“): was neben einer gefundenen Einheit oder einem Mietverhältnis steht („Mietkonto · Mietvertrag ·
// Dokumente“) und wohin eine Funktion an einem Ort führt. Nur was es gibt, was die Person sehen darf und was ihre Ansicht zeigt. Eine
// Abfrage für alle Treffer zusammen.

import type { AnsichtBereich } from "@/lib/ansicht/bereiche";
import { einheitAbschnittHref } from "@/lib/einheit-reiter";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import type { Sprungort } from "@/lib/such-funktionen";
import { mietStatus } from "@/lib/zeitraum";
import { undBereich, wohnungBedingung, type Sicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";

export interface Schnellziel {
  text: string;
  href: string;
}

interface Mv {
  id: string;
  beginn: Date;
  ende: Date | null;
  namen: string;
  mitVertrag: boolean;
}

export interface Ortsstand {
  wohnungId: string;
  bezeichnung: string;
  wohnobjektId: string;
  objektName: string;
  /** Kaufkandidat oder verworfen: ohne Mietkonto */
  kandidat: boolean;
  aendern: boolean;
  objektAendern: boolean;
  neuvermietungId: string | null;
  mietverhaeltnisse: Mv[];
}

/** Stand der Einheiten zu den Treffern, je Einheit einmal; Einheiten außerhalb der Sicht fehlen. */
export async function ladeOrtsstaende(sicht: Sicht, ids: { wohnungen?: string[]; mietverhaeltnisse?: string[] }): Promise<Ortsstand[]> {
  const oder = [
    ...(ids.wohnungen?.length ? [{ id: { in: ids.wohnungen } }] : []),
    ...(ids.mietverhaeltnisse?.length ? [{ mietverhaeltnisse: { some: { id: { in: ids.mietverhaeltnisse } } } }] : []),
  ];
  if (oder.length === 0) return [];
  const zeilen = await db.wohnung.findMany({
    where: undBereich({ OR: oder }, wohnungBedingung(sicht)),
    select: {
      id: true,
      bezeichnung: true,
      wohnobjekt: { select: { id: true, name: true, status: true } },
      neuvermietungen: { where: { abgeschlossenAm: null }, select: { id: true }, take: 1 },
      mietverhaeltnisse: {
        select: {
          id: true,
          beginn: true,
          ende: true,
          mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE },
          _count: { select: { mietvertragsentwuerfe: true, vertragsunterschriften: { where: { art: "VERTRAG" } } } },
        },
        orderBy: [{ beginn: "desc" }, { id: "asc" }],
      },
    },
  });
  const b = sicht.bereich;
  return zeilen.map((w) => ({
    wohnungId: w.id,
    bezeichnung: w.bezeichnung,
    wohnobjektId: w.wohnobjekt.id,
    objektName: w.wohnobjekt.name,
    kandidat: w.wohnobjekt.status !== "BESTAND",
    aendern: !b || b.wohnungen.aendern.has(w.id),
    objektAendern: !b || b.objekte.aendern.has(w.wohnobjekt.id),
    neuvermietungId: w.neuvermietungen[0]?.id ?? null,
    mietverhaeltnisse: w.mietverhaeltnisse.map((m) => ({
      id: m.id,
      beginn: m.beginn,
      ende: m.ende,
      namen: m.mieter.map((x) => x.name).join(", "),
      mitVertrag: m._count.mietvertragsentwuerfe + m._count.vertragsunterschriften > 0,
    })),
  }));
}

/** Das Mietverhältnis, das man bei einer Einheit meint: das laufende, sonst das nächste künftige. */
export function gemeintesMietverhaeltnis<M extends { beginn: Date; ende: Date | null }>(mvs: readonly M[], heute: Date): M | null {
  const mit = (stand: "aktuell" | "kuenftig") => mvs.filter((m) => mietStatus(m, heute) === stand).sort((a, b) => a.beginn.getTime() - b.beginn.getTime())[0];
  return mit("aktuell") ?? mit("kuenftig") ?? null;
}

type Sichtbar = (bereich: AnsichtBereich) => boolean;

function mvZiele(m: Mv, o: Ortsstand, sichtbar: Sichtbar): Schnellziel[] {
  return [
    ...(sichtbar("mietkonto") && !o.kandidat ? [{ text: "Mietkonto", href: mvAbschnittHref(m.id, "mietkonto") }] : []),
    ...(sichtbar("mietvertraege") && m.mitVertrag ? [{ text: "Mietvertrag", href: mvAbschnittHref(m.id, "mietvertrag") }] : []),
  ];
}

/** Neben einer Einheit: Mieter · Mietkonto · Mietvertrag · Dokumente; ohne Mieter die laufende Neuvermietung. */
export function schnellzieleDerEinheit(o: Ortsstand, heute: Date, sichtbar: Sichtbar): Schnellziel[] {
  const mv = sichtbar("mietverhaeltnisse") ? gemeintesMietverhaeltnis(o.mietverhaeltnisse, heute) : null;
  return [
    ...(mv ? [{ text: "Mieter", href: `/mietverhaeltnisse/${mv.id}` }, ...mvZiele(mv, o, sichtbar)] : []),
    ...(!mv && o.neuvermietungId && sichtbar("interessenten") ? [{ text: "Neuvermietung", href: `/neuvermietungen/${o.neuvermietungId}` }] : []),
    { text: "Dokumente", href: einheitAbschnittHref(o.wohnungId, "dokumente") },
  ];
}

/** Neben einem Mieter: Mietkonto · Mietvertrag · Dokumente · Wohnung. */
export function schnellzieleDesMieters(mietverhaeltnisId: string, o: Ortsstand, sichtbar: Sichtbar): Schnellziel[] {
  const mv = o.mietverhaeltnisse.find((m) => m.id === mietverhaeltnisId);
  if (!mv) return [];
  return [...mvZiele(mv, o, sichtbar), { text: "Dokumente", href: mvAbschnittHref(mv.id, "dokumente") }, { text: "Wohnung", href: `/wohnungen/${o.wohnungId}` }];
}

/**
 * Ort für den Sprung einer Funktion; `mietverhaeltnisId`, wenn über den Namen des Mieters gesucht wurde. Steht die Einheit leer, zählt das
 * letzte Mietverhältnis: Kaution und Übergabe werden nach dem Auszug erledigt.
 */
export function sprungort(o: Ortsstand, heute: Date, mietverhaeltnisId?: string): Sprungort {
  return {
    wohnungId: o.wohnungId,
    wohnobjektId: o.wohnobjektId,
    mietverhaeltnisId: mietverhaeltnisId ?? (gemeintesMietverhaeltnis(o.mietverhaeltnisse, heute) ?? o.mietverhaeltnisse[0])?.id ?? null,
    neuvermietungId: o.neuvermietungId,
  };
}
