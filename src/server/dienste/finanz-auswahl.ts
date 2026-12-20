// Auswahllisten für die Formulare der Finanzen: Orte (Wohnobjekte, Wohnungen), Mietverhältnisse je Wohnung
// und mögliche Belege (Dokumente mit den Orten, zu denen sie als Beleg passen). Lesen ab VIEWER.
// Paket „steuer“: Selbstnutzungen je Einheit und die einzige Einheit eines Wohnobjekts, damit der Buchungsdialog das
// Kennzeichen nach § 35a nur dort anbietet, wo es im Steuer-Report erscheinen kann.

import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { belegBedingung, type FinanzOrt } from "./finanz-ort";

/** Höchstzahl der angebotenen Belege (neueste zuerst). */
export const MAX_BELEGE = 500;

/**
 * Mit `ort` nur dieser Ort (Seite einer Wohnung bzw. eines Wohnobjekts), sonst alle. Jeder Beleg nennt die
 * Orte („wohnung:id“, „wohnobjekt:id“), an denen er gewählt werden darf – dieselbe Regel wie im Dienst.
 */
export async function finanzAuswahl(akteur: Akteur, ort?: FinanzOrt) {
  verlangeLesen(akteur);
  const nurWohnung = ort?.art === "wohnung" ? ort.id : undefined;
  const [objekte, wohnungen, mvs, dokumente, selbstnutzungen] = await Promise.all([
    ort?.art === "wohnung"
      ? Promise.resolve([])
      : db.wohnobjekt.findMany({
          where: ort ? { id: ort.id } : {},
          // zwei genügen, um „genau eine Einheit“ zu erkennen
          select: { id: true, name: true, wohnungen: { select: { id: true }, take: 2 } },
          orderBy: { name: "asc" },
        }),
    ort?.art === "wohnobjekt"
      ? Promise.resolve([])
      : db.wohnung.findMany({
          where: ort ? { id: ort.id } : {},
          select: { id: true, bezeichnung: true, wohnobjekt: { select: { name: true } } },
          orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }],
        }),
    ort?.art === "wohnobjekt"
      ? Promise.resolve([])
      : db.mietverhaeltnis.findMany({
          where: nurWohnung ? { wohnungId: nurWohnung } : {},
          select: { id: true, wohnungId: true, beginn: true, ende: true, mieter: { select: { name: true }, orderBy: { erstelltAm: "asc" } } },
          orderBy: { beginn: "desc" },
        }),
    db.dokument.findMany({
      where: ort ? belegBedingung(ort) : {},
      select: {
        id: true,
        titel: true,
        datum: true,
        wohnobjektId: true,
        wohnungId: true,
        mietverhaeltnis: { select: { wohnungId: true } },
        abrechnung: { select: { wohnungId: true } },
      },
      orderBy: [{ datum: { sort: "desc", nulls: "last" } }, { erstelltAm: "desc" }],
      take: MAX_BELEGE,
    }),
    db.selbstnutzung.findMany({
      where: !ort ? {} : ort.art === "wohnung" ? { wohnungId: ort.id } : { wohnung: { wohnobjektId: ort.id } },
      select: { wohnungId: true, beginn: true, ende: true },
      orderBy: { beginn: "asc" },
    }),
  ]);
  const belege = dokumente
    .map((d) => {
      const wohnung = d.wohnungId ?? d.mietverhaeltnis?.wohnungId ?? d.abrechnung?.wohnungId ?? null;
      const orte = [d.wohnobjektId && `wohnobjekt:${d.wohnobjektId}`, wohnung && `wohnung:${wohnung}`].filter(
        (o): o is string => Boolean(o),
      );
      return { id: d.id, titel: d.titel, datum: d.datum, orte };
    })
    .filter((b) => b.orte.length > 0);
  return {
    objekte: objekte.map(({ wohnungen: einheiten, ...o }) => ({ ...o, einzigeWohnungId: einheiten.length === 1 ? einheiten[0].id : null })),
    wohnungen,
    mvs,
    belege,
    selbstnutzungen,
  };
}

export type FinanzAuswahl = Awaited<ReturnType<typeof finanzAuswahl>>;
