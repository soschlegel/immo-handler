// Auswahllisten für die Formulare der Finanzen: Orte (Wohnobjekte, Wohnungen), Mietverhältnisse je Wohnung
// und mögliche Belege (Dokumente mit den Orten, zu denen sie als Beleg passen). Lesen ab VIEWER.
// Paket „steuer“: Selbstnutzungen je Einheit und die einzige Einheit eines Wohnobjekts, damit der Buchungsdialog das
// Kennzeichen nach § 35a nur dort anbietet, wo es im Steuer-Report erscheinen kann.

import { DOKUMENTE_JE_SEITE } from "@/lib/dokumente/auswahl";
import { auswahlObjektBedingung, auswahlWohnungBedingung } from "@/server/access/bestand";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import {
  anWohnungBedingung,
  dokumentBedingung,
  ladeSicht,
  objektEintraegeBedingung,
  undBereich,
  wohnungBedingung,
} from "@/server/access/sicht";
import { db } from "@/server/db";
import { MIT_ORT } from "@/server/dokumente/auswahl-bedingungen";
import { EINTRAG_AUSWAHL, NEUESTE_ZUERST, zuEintraegen } from "@/server/dokumente/eintrag";
import { belegBedingung, type FinanzOrt } from "./finanz-ort";

/** Belege, die gleich mitkommen (neueste zuerst); gibt es mehr, lädt die Dokumentauswahl sie nach (Quelle „beleg:<ort>“). */
export const MAX_BELEGE = DOKUMENTE_JE_SEITE;

/**
 * Mit `ort` nur dieser Ort (Seite einer Wohnung bzw. eines Wohnobjekts), sonst alle. Jeder Beleg nennt die
 * Orte („wohnung:id“, „wohnobjekt:id“), an denen er gewählt werden darf – dieselbe Regel wie im Dienst.
 */
export async function finanzAuswahl(akteur: Akteur, ort?: FinanzOrt, optionen: { auchKandidaten?: boolean } = {}) {
  verlangeLesen(akteur);
  // Paket „kaufrechner“: ohne Ort nur Bestand, mit „auch Kandidaten“ zusätzlich die Kaufkandidaten.
  const auch = optionen.auchKandidaten === true;
  const nurWohnung = ort?.art === "wohnung" ? ort.id : undefined;
  // Eingeschränkte Sicht: nur Orte und Belege des Bereichs (Auswahl für Formulare).
  const sicht = await ladeSicht(akteur);
  const sichtbar = (wohnungId: string) => !sicht.bereich || sicht.bereich.wohnungen.lesen.has(wohnungId);
  const [objekte, wohnungen, mvs, dokumente, selbstnutzungen] = await Promise.all([
    ort?.art === "wohnung"
      ? Promise.resolve([])
      : db.wohnobjekt.findMany({
          where: undBereich(ort ? { id: ort.id } : auswahlObjektBedingung(auch), objektEintraegeBedingung(sicht)),
          // zwei genügen, um „genau eine Einheit“ zu erkennen
          select: { id: true, name: true, wohnungen: { select: { id: true }, take: 2 } },
          orderBy: { name: "asc" },
        }),
    ort?.art === "wohnobjekt"
      ? Promise.resolve([])
      : db.wohnung.findMany({
          where: undBereich(ort ? { id: ort.id } : auswahlWohnungBedingung(auch), wohnungBedingung(sicht)),
          select: { id: true, bezeichnung: true, wohnobjekt: { select: { name: true } } },
          orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }],
        }),
    ort?.art === "wohnobjekt"
      ? Promise.resolve([])
      : db.mietverhaeltnis.findMany({
          where: undBereich(nurWohnung ? { wohnungId: nurWohnung } : { wohnung: auswahlWohnungBedingung(auch) }, anWohnungBedingung(sicht)),
          select: {
            id: true,
            wohnungId: true,
            beginn: true,
            ende: true,
            // Paket „schnell“: Vorbelegung und Warmmiete-Hinweis im Buchungsdialog
            kaltmieteCent: true,
            nebenkostenVorauszahlungCent: true,
            mieter: { select: { name: true }, orderBy: { erstelltAm: "asc" } },
          },
          orderBy: { beginn: "desc" },
        }),
    db.dokument.findMany({
      where: undBereich(ort ? belegBedingung(ort) : MIT_ORT, dokumentBedingung(sicht)),
      select: {
        ...EINTRAG_AUSWAHL,
        mietverhaeltnis: { select: { wohnungId: true } },
        abrechnung: { select: { id: true, jahr: true, wohnungId: true } },
      },
      orderBy: [...NEUESTE_ZUERST],
      take: MAX_BELEGE,
    }),
    db.selbstnutzung.findMany({
      where: undBereich(!ort ? {} : ort.art === "wohnung" ? { wohnungId: ort.id } : { wohnung: { wohnobjektId: ort.id } }, anWohnungBedingung(sicht)),
      select: { wohnungId: true, beginn: true, ende: true },
      orderBy: { beginn: "asc" },
    }),
  ]);
  const eintraege = await zuEintraegen(db, dokumente);
  const belege = dokumente
    .map((d, i) => {
      const roh = d.wohnungId ?? d.mietverhaeltnis?.wohnungId ?? d.abrechnung?.wohnungId ?? null;
      const wohnung = roh && sichtbar(roh) ? roh : null;
      const orte = [d.wohnobjektId && `wohnobjekt:${d.wohnobjektId}`, wohnung && `wohnung:${wohnung}`].filter(
        (o): o is string => Boolean(o),
      );
      return { ...eintraege[i], orte };
    })
    .filter((b) => b.orte.length > 0);
  return {
    objekte: objekte.map(({ wohnungen: einheiten, ...o }) => ({ ...o, einzigeWohnungId: einheiten.length === 1 && sichtbar(einheiten[0].id) ? einheiten[0].id : null })),
    wohnungen,
    mvs,
    belege,
    /** Es gibt mehr Dokumente, als hier stehen. */
    weitereBelege: dokumente.length >= MAX_BELEGE,
    selbstnutzungen,
  };
}

export type FinanzAuswahl = Awaited<ReturnType<typeof finanzAuswahl>>;
