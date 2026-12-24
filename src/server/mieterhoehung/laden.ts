// Grundlage der Mieterhöhung aus der Datenbank (Paket „mieterhoehung“): Mietstufen, Art der Mietanpassung, Indexstand, Fläche,
// wirksame Vergleichsmiete, Kappungsgrenze und das Datum der Dämpfung (Einstellungen). Ohne Akteur: Die Dienste prüfen
// Rechte und Sicht vorher.

import { leseDatum } from "@/lib/datum";
import { hundertstelQm } from "@/lib/flaeche";
import type { MietanpassungArt } from "@/lib/mieterhoehung/arten";
import type { IndexStand } from "@/lib/mieterhoehung/indexmiete";
import { spanneAus, wirksameSpanne } from "@/lib/mietrecht/vergleichsmiete";
import { db, type Tx } from "@/server/db";

const SCHLUESSEL = "indexmiete";

/** Tag, ab dem die Dämpfung der Indexmiete gilt (Einstellungen); null = gilt nicht. */
export async function ladeDaempfungAb(): Promise<Date | null> {
  const z = await db.systemzustand.findUnique({ where: { schluessel: SCHLUESSEL }, select: { daten: true } });
  const wert = (z?.daten as { daempfungAb?: unknown } | null)?.daempfungAb;
  return typeof wert === "string" ? leseDatum(wert) : null;
}

export async function speichereDaempfungAb(tx: Pick<Tx, "systemzustand">, tag: string | null): Promise<void> {
  const daten = { daempfungAb: tag };
  await tx.systemzustand.upsert({ where: { schluessel: SCHLUESSEL }, create: { schluessel: SCHLUESSEL, daten }, update: { daten } });
}

const VERGLEICH = {
  vergleichsmieteVonCent: true,
  vergleichsmieteBisCent: true,
  vergleichsmieteMittelCent: true,
  vergleichsmieteQuelle: true,
  vergleichsmieteStand: true,
  vergleichsmieteBegruendung: true,
} as const;

export const MIETANPASSUNG_AUSWAHL = { art: true, indexMonat: true, indexWertZehntel: true, indexBasisjahr: true, version: true } as const;

export function indexAus(a: { indexMonat: Date | null; indexWertZehntel: number | null; indexBasisjahr: number | null } | null): IndexStand | null {
  return a?.indexMonat && a.indexWertZehntel !== null && a.indexBasisjahr !== null ? { monat: a.indexMonat, wertZehntel: a.indexWertZehntel, basisjahr: a.indexBasisjahr } : null;
}

/** Null, wenn es das Mietverhältnis nicht gibt. */
export async function ladeErhoehungsGrundlage(mietverhaeltnisId: string) {
  const mv = await db.mietverhaeltnis.findUnique({
    where: { id: mietverhaeltnisId },
    select: {
      id: true,
      beginn: true,
      ende: true,
      mietstufen: { select: { gueltigAb: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true, grund: true }, orderBy: { gueltigAb: "asc" } },
      mietanpassung: { select: MIETANPASSUNG_AUSWAHL },
      wohnung: {
        select: {
          id: true,
          art: true,
          wohnflaecheQm: true,
          ...VERGLEICH,
          wohnobjekt: { select: { id: true, kappungsgrenze15: true, kappungsgrenzeQuelle: true, kappungsgrenzeBis: true, ...VERGLEICH } },
        },
      },
    },
  });
  if (!mv) return null;
  const { wohnobjekt, ...einheit } = mv.wohnung;
  const wirksam = wirksameSpanne(spanneAus(einheit), spanneAus(wohnobjekt));
  // Quelle, Stand und Begründung gehören zur wirksamen Spanne; ohne Spanne zählt, was am Objekt steht (z. B. drei Vergleichswohnungen).
  const angaben = wirksam?.herkunft === "einheit" || (!wirksam && einheit.vergleichsmieteBegruendung) ? einheit : wohnobjekt;
  return {
    mietverhaeltnisId: mv.id,
    beginn: mv.beginn,
    ende: mv.ende,
    stufen: mv.mietstufen,
    art: (mv.mietanpassung?.art ?? "VERGLEICHSMIETE") as MietanpassungArt,
    /** ausdrücklich gewählt (nicht nur die Vorgabe) */
    artGewaehlt: mv.mietanpassung !== null,
    version: mv.mietanpassung?.version ?? 0,
    index: indexAus(mv.mietanpassung),
    wohnungId: einheit.id,
    wohnobjektId: wohnobjekt.id,
    einheitArt: einheit.art,
    flaecheHundertstelQm: hundertstelQm(einheit.wohnflaecheQm),
    spanne: wirksam?.spanne ?? null,
    spanneHerkunft: wirksam?.herkunft ?? null,
    quelle: angaben.vergleichsmieteQuelle,
    stand: angaben.vergleichsmieteStand,
    begruendung: angaben.vergleichsmieteBegruendung,
    gebiet: { abgesenkt: wohnobjekt.kappungsgrenze15, quelle: wohnobjekt.kappungsgrenzeQuelle, bis: wohnobjekt.kappungsgrenzeBis },
  };
}

export type ErhoehungsGrundlage = NonNullable<Awaited<ReturnType<typeof ladeErhoehungsGrundlage>>>;
