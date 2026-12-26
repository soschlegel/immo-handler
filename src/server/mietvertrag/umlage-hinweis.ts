// Hinweise an der Nebenkostenabrechnung: Ein Posten ist anders verteilt, als der Mietvertrag es sagt (Paket „bedingungen“), oder sieht nach Strom der
// Wohnung aus, den der Vertrag nicht regelt (Paket „hausstrom“; erkannt nur an der Bezeichnung). Nur für Verträge, die
// die App erzeugt hat; Regeln des Vergleichs in src/lib/mietvertrag/umlage.ts. Nur ein Hinweis: Nachträge und spätere Absprachen kennt die App nicht.
//
// Welcher Vertrag zählt: das zuletzt von beiden Seiten unterschriebene Exemplar. Ist es ein extern erstellter Vertrag, gibt es keinen Hinweis. Ohne
// unterschriebenes Exemplar der zuletzt erzeugte Vertrag, so benannt.

import { leseAngaben } from "@/lib/mietvertrag/angaben";
import { schluesselAbweichungen, type SchluesselPosten } from "@/lib/mietvertrag/umlage";
import { geltenderVertrag } from "@/lib/mietvertrag/unterschrift";
import { istWohnungsstrom } from "@/lib/nebenkosten/kostenarten";
import type { db, Tx } from "@/server/db";

export async function umlageHinweise(client: Tx | typeof db, mietverhaeltnisId: string, posten: readonly (SchluesselPosten & { id: string; bezeichnung: string; umlagefaehig: boolean })[]): Promise<{ postenId: string; text: string }[]> {
  const exemplare = await client.vertragsunterschrift.findMany({
    where: { mietverhaeltnisId, art: "VERTRAG" },
    select: { id: true, art: true, dokumentId: true, vermieterUnterschrieben: true, mieterUnterschrieben: true, unterschriebenAm: true, erstelltAm: true, mietvertragsentwurfId: true },
  });
  const geltend = geltenderVertrag(exemplare);
  if (geltend && !geltend.mietvertragsentwurfId) return [];
  const e = await client.mietvertragsentwurf.findFirst({
    where: { mietverhaeltnisId, status: "ERZEUGT", ...(geltend ? { id: geltend.mietvertragsentwurfId! } : {}) },
    select: { angaben: true },
    orderBy: [{ erzeugtAm: "desc" }, { id: "asc" }],
  });
  if (!e) return [];
  const { betriebskosten: b, strom } = leseAngaben(e.angaben);
  const vertrag = geltend ? "Mietvertrag" : "zuletzt erzeugten Mietvertrag (nicht als unterschrieben gekennzeichnet)";
  // Strom der Wohnung (Paket „hausstrom“): Hinweis, wenn der bekannte Vertrag ihn nicht regelt.
  const ungeregelt = strom.aktiv
    ? []
    : posten
        .filter((p) => p.umlagefaehig && istWohnungsstrom(p.kostenart, p.bezeichnung))
        .map((p) => ({ postenId: p.id, text: `${p.bezeichnung}: sieht nach Strom der Wohnung aus, im ${vertrag} ist er nicht geregelt. Bitte prüfen.` }));
  // Bei einer Pauschale nennt der Vertrag keinen Schlüssel für die kalten Betriebskosten.
  if (b.art === "PAUSCHALE") return ungeregelt;
  // Für den Strom der Wohnung nennt der Vertrag keinen Umlageschlüssel, sondern den Verbrauch.
  const umlage = schluesselAbweichungen(b, posten.filter((p) => !istWohnungsstrom(p.kostenart, p.bezeichnung))).map((x) => ({
    postenId: x.posten.id,
    text: `${x.posten.bezeichnung}: verteilt nach „${x.abrechnung}“, im ${vertrag} steht „${x.vertrag}“. Bitte prüfen, ob ein Nachtrag etwas anderes regelt; sonst gilt der Vertrag.`,
  }));
  return [...umlage, ...ungeregelt];
}
