// Summen des Bestands für „Mit diesem Kauf“ im Kaufrechner (Paket „kauf3“; Regeln in
// `src/lib/kaufrechner/bestand-wirkung.ts`). Nur Objekte im Bereich der Person und im Status BESTAND (Bausteine aus
// `sicht.ts` und `bestand.ts`); mit Eigentümer-Filter nur sein Anteil über `auswertungsAnteile`/`centFuer`.
// Lesen ab VIEWER (Web-Oberfläche).

import { heute } from "@/lib/datum";
import { centFuer, type Anteil } from "@/lib/eigentum";
import type { BestandSummen } from "@/lib/kaufrechner/bestand-wirkung";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { BESTAND_OBJEKT_ODER_WOHNUNG, BESTAND_WOHNUNG } from "@/server/access/bestand";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { eigentuemerBedingung, ladeSicht, objektOderWohnungBedingung, undBereich, wohnungBedingung } from "@/server/access/sicht";
import { db } from "@/server/db";
import { auswertungsAnteile } from "@/server/eigentum/wirksam";
import { aktuellBedingung } from "./gemeinsam";

/** Kaltmieten, Raten und Restschulden des Bestands im Bereich, optional nur der Anteil eines Eigentümers. */
export async function holeBestandSummen(akteur: Akteur, eigentuemerId: string | null = null): Promise<BestandSummen> {
  verlangeLesen(akteur);
  const s = await ladeSicht(akteur);
  let eigentuemer: string | null = null;
  if (eigentuemerId) {
    const e = await db.eigentuemer.findFirst({ where: undBereich({ id: eigentuemerId }, eigentuemerBedingung(s)), select: { name: true } });
    if (!e) throw new NichtGefundenFehler("Diesen Eigentümer gibt es nicht.");
    eigentuemer = e.name;
  }
  const [einheiten, darlehen] = await Promise.all([
    db.wohnung.findMany({
      where: undBereich(BESTAND_WOHNUNG, wohnungBedingung(s)),
      select: { id: true, mietverhaeltnisse: { where: aktuellBedingung(heute()), select: { kaltmieteCent: true } } },
    }),
    db.darlehen.findMany({
      where: undBereich(BESTAND_OBJEKT_ODER_WOHNUNG, objektOderWohnungBedingung(s)),
      select: { wohnobjektId: true, wohnungId: true, rateCent: true, restschuldCent: true, betragCent: true },
    }),
  ]);
  const anteile = eigentuemerId ? await auswertungsAnteile(db) : null;
  const teil = (betrag: number, a: readonly Anteil[] | undefined) => (anteile && eigentuemerId ? centFuer(betrag, a ?? [], eigentuemerId) : betrag);
  const beteiligt = (a: readonly Anteil[] | undefined) => !anteile || !eigentuemerId || (a ?? []).some((x) => x.eigentuemerId === eigentuemerId);

  let miete = 0;
  let zahl = 0;
  for (const w of einheiten) {
    const a = anteile?.einheit.get(w.id);
    if (!beteiligt(a)) continue;
    zahl += 1;
    miete += teil(w.mietverhaeltnisse.reduce((x, m) => x + m.kaltmieteCent, 0), a);
  }
  let rate = 0;
  let schuld = 0;
  let ohneRate = 0;
  let ohneRestschuld = 0;
  let anzahlDarlehen = 0;
  for (const d of darlehen) {
    const a = d.wohnungId ? anteile?.einheit.get(d.wohnungId) : anteile?.objekt.get(d.wohnobjektId ?? "");
    if (!beteiligt(a)) continue;
    anzahlDarlehen += 1;
    if (d.rateCent === null) ohneRate += 1;
    if (d.restschuldCent === null) ohneRestschuld += 1;
    rate += teil(d.rateCent ?? 0, a);
    schuld += teil(d.restschuldCent ?? d.betragCent, a);
  }
  return { kaltmieteMonatCent: miete, rateMonatCent: rate, restschuldCent: schuld, einheiten: zahl, darlehen: anzahlDarlehen, ohneRate, ohneRestschuld, eigentuemer };
}
