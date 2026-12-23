// Anlass „Mietrückstand“ (Paket „erinnerungen“): ein Hinweis, sobald ein Mietverhältnis nach der Schonfrist im
// Rückstand ist (Mietkonto, src/lib/mietkonto/), und einmal „ausgeglichen“, wenn er es nicht mehr ist.
//
// Die Konten werden je Lauf einmal für alle Mietverhältnisse im Bestand gerechnet (gesammelt geladen, wie die
// Übersicht) und je Person nur über die Ids ihres Bereichs gelesen. Schlüssel je Beginn des Rückstands, Kette je
// Mietverhältnis: Eine Teilzahlung, die den Beginn verschiebt, ist kein neuer Rückstand (der Hinweis wird nur
// nachgeführt, ohne neue Mitteilung).
// Beispiel: Miete Oktober offen, Schonfrist 7 Tage → ab 13.10. „Ein Mietverhältnis ist im Rückstand“; nach der
// Zahlung im nächsten Lauf zurückgezogen und „Ein Mietrückstand ist ausgeglichen“.

import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { anWohnungBedingung, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import { ladeMietkonten } from "@/server/mietkonto/laden";
import type { AnlassDefinition, Fund, LaufZwischenspeicher } from "../typen";

export async function alleKonten(lauf: LaufZwischenspeicher, heute: Date) {
  if (!lauf.mietkonten) {
    lauf.mietkonten = db.mietverhaeltnis
      .findMany({ where: { ...BESTAND_AN_WOHNUNG, beginn: { lte: heute } }, select: { id: true } })
      .then((mvs) => ladeMietkonten(mvs.map((m) => m.id), { stichtag: heute }));
  }
  return lauf.mietkonten;
}

export const rueckstaendeAnlass: AnlassDefinition = {
  anlaesse: ["rueckstand"],
  async finde({ sicht, heute, lauf }) {
    const [konten, sichtbar] = await Promise.all([
      alleKonten(lauf, heute),
      db.mietverhaeltnis.findMany({ where: undBereich({ ...BESTAND_AN_WOHNUNG, beginn: { lte: heute } }, anWohnungBedingung(sicht)), select: { id: true } }),
    ]);
    const funde: Fund[] = [];
    const geprueft = new Set<string>();
    for (const { id } of sichtbar) {
      const k = konten.get(id);
      if (!k) continue;
      geprueft.add(id);
      if (k.rueckstandCent > 0 && k.rueckstandSeit) {
        funde.push({
          anlass: "rueckstand",
          schluessel: `rueckstand:${id}:${k.rueckstandSeit.toISOString().slice(0, 10)}`,
          kette: `rueckstand:${id}`,
          bezugId: id,
          datum: k.rueckstandSeit,
          daten: { offenCent: k.rueckstandCent },
        });
      }
    }
    return { funde, geprueft };
  },
};
