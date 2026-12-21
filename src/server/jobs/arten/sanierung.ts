// Job-Arten des Pakets „kauf3“: Zustand der Bauteile aus Exposé oder Foto vorschlagen, WEG-Unterlagen auf Warnzeichen
// prüfen. Ablauf wie die Vorschläge aus „kauf2“ (`auslesen.ts`): Was an die KI geht, entscheidet `planeKiSenden`; das
// Ergebnis wird als Vorschlag (Status OFFEN) gespeichert, nie übernommen. Merkmale ohne Personendaten.

import { db } from "@/server/db";
import { kiAntwortZuSanierung, kiAntwortZuWegPruefung, sanierungAuftrag, WEG_AUFTRAG } from "@/server/ki/sanierung";
import { EndgueltigerFehler, type JobArt } from "../registry";
import { lese, scheitern } from "./auslesen";

/** Merkmale des Objekts für den Auftrag: Baujahr, Art, WEG, erfasste Zustände – keine Namen, Anschriften, Titel. */
async function merkmale(wohnobjektId: string, dokumentId: string | null) {
  const [o, dok] = await Promise.all([
    db.wohnobjekt.findUnique({
      where: { id: wohnobjektId },
      select: { baujahr: true, weg: true, wohnungen: { select: { art: true } }, bauteilZustaende: { select: { bauteil: true, zustand: true, erneuertJahr: true } } },
    }),
    dokumentId ? db.dokument.findUnique({ where: { id: dokumentId }, select: { kategorie: true } }) : null,
  ]);
  const art = o?.wohnungen.some((w) => w.art === "HAUS") ? "HAUS" : o?.wohnungen.some((w) => w.art === "WOHNUNG") ? "WOHNUNG" : null;
  return {
    baujahr: o?.baujahr ?? null,
    art: art as "HAUS" | "WOHNUNG" | null,
    weg: o?.weg ?? false,
    zustaende: (o?.bauteilZustaende ?? []).filter((z) => z.zustand !== "UNBEKANNT"),
    foto: dok?.kategorie === "FOTO",
  };
}

export const sanierungVorschlagen: JobArt = {
  ausfuehren: (job) =>
    lese(
      job,
      async (v) => sanierungAuftrag(await merkmale(v.wohnobjektId, v.dokumentId)),
      (roh) => {
        const d = kiAntwortZuSanierung(roh);
        if (!d) return null;
        if (d.bauteile.length === 0) throw new EndgueltigerFehler(`Die KI hat im Dokument nichts zum Zustand der Bauteile gefunden.${d.hinweis ? ` Hinweis: ${d.hinweis}` : ""}`);
        return d;
      },
    ),
  endgueltigGescheitert: scheitern,
};

export const wegPruefen: JobArt = {
  ausfuehren: (job) => lese(job, async () => WEG_AUFTRAG, kiAntwortZuWegPruefung),
  endgueltigGescheitert: scheitern,
};
