// Rahmen eines Wohnobjekts für den Kaufrechner (Paket „kaufrechner“): Wohnfläche aller Einheiten, Baujahr,
// Bundesland und die Kaltmiete der laufenden Mietverhältnisse als Vorschlag; seit Paket „kauf2“ Vergleichsmiete,
// Mietpreisbremse und Kappungsgrenze. Ohne Rechteprüfung – nur aus Diensten
// aufrufen, die vorher prüfen.

import { heute } from "@/lib/datum";
import type { ObjektRahmen } from "@/lib/kaufrechner";
import { spanneAus } from "@/lib/mietrecht/vergleichsmiete";
import { NichtGefundenFehler } from "@/server/access/fehler";
import type { db, Tx } from "@/server/db";
import { aktuellBedingung } from "@/server/dienste/gemeinsam";

const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";

/** Rahmen des Objekts für die Rechnung und Vorschläge (Kaltmiete der laufenden Mietverhältnisse im Bestand). */
export async function ladeRahmenDaten(c: Tx | typeof db, wohnobjektId: string) {
  const o = await c.wohnobjekt.findUnique({
    where: { id: wohnobjektId },
    select: {
      id: true,
      name: true,
      status: true,
      baujahr: true,
      bundesland: true,
      angebotspreisCent: true,
      vergleichsmieteVonCent: true,
      vergleichsmieteBisCent: true,
      vergleichsmieteMittelCent: true,
      mietpreisbremse: true,
      kappungsgrenze15: true,
      wohnungen: {
        orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
        select: {
          id: true,
          art: true,
          wohnflaecheQm: true,
          vergleichsmieteVonCent: true,
          vergleichsmieteBisCent: true,
          vergleichsmieteMittelCent: true,
          kaufpreisCent: true,
          kaufdatum: true,
          mietverhaeltnisse: { where: aktuellBedingung(heute()), select: { kaltmieteCent: true } },
        },
      },
    },
  });
  if (!o) throw new NichtGefundenFehler(OBJEKT_UNBEKANNT);
  const flaechen = o.wohnungen.map((w) => (w.wohnflaecheQm === null ? null : Math.round(w.wohnflaecheQm.toNumber() * 100)));
  const rahmen: ObjektRahmen = {
    wohnflaecheHundertstelQm: flaechen.some((f) => f !== null) ? flaechen.reduce<number>((summe, f) => summe + (f ?? 0), 0) : null,
    baujahr: o.baujahr,
    bundesland: o.bundesland,
    // Paket „kauf2“: Vergleichsmiete des Objekts, ohne sie die erste Einheit mit eigener Angabe (Kandidaten haben meist eine).
    vergleichsmiete: spanneAus(o) ?? o.wohnungen.map(spanneAus).find((x) => x !== null) ?? null,
    mietpreisbremse: o.mietpreisbremse,
    kappung15: o.kappungsgrenze15,
  };
  const kaltmiete = o.wohnungen.flatMap((w) => w.mietverhaeltnisse).reduce((summe, m) => summe + m.kaltmieteCent, 0);
  rahmen.laufendeKaltmieteCent = kaltmiete > 0 ? kaltmiete : null;
  return { objekt: o, rahmen, vorschlagKaltmieteCent: kaltmiete > 0 ? kaltmiete : null };
}
