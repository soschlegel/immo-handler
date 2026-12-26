import { SICHTBAR } from "@/lib/kurzliste";
import { legeSchadenAnAktion } from "@/app/(app)/schaeden/aktionen";
import { heute as heuteBerechnen } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import type { OrtRechte } from "@/server/access/sicht";
import { aufgabenAuswahl } from "@/server/dienste/aufgaben";
import type { FinanzOrt } from "@/server/dienste/finanz-ort";
import { listeSchaeden } from "@/server/dienste/schaeden";
import { schadenOptionen } from "./optionen";
import { SchadenDialog } from "./schaden-dialog";
import { SchaedenListe } from "./schaeden-liste";
import { Verweis } from "@/components/ui/verweis";

/**
 * Offene Schäden an einer Einheit, einem Mietverhältnis (`mietverhaeltnisId`) oder einem Wohnobjekt samt Einheiten, mit
 * Knopf zum Anlegen und Link auf alle.
 */
export async function SchaedenAmOrt({ akteur, ort, mietverhaeltnisId, ueberschrift, rechte }: { akteur: Akteur; ort: FinanzOrt; mietverhaeltnisId?: string; ueberschrift: string; rechte: OrtRechte }) {
  const heute = heuteBerechnen();
  const filter = { ort, mietverhaeltnisId };
  const [offen, alle, auswahl] = await Promise.all([
    listeSchaeden(akteur, { ...filter, status: "offen", proSeite: 20 }),
    listeSchaeden(akteur, { ...filter, proSeite: 1 }),
    rechte.schreiben ? aufgabenAuswahl(akteur, ort) : null,
  ]);
  const ortWert = `${ort.art}:${ort.id}`;
  const id = `schaeden-${ort.id}`;
  return (
    <section aria-labelledby={id} className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={id} className="text-base font-semibold tracking-tight">
          {ueberschrift}
          {offen.gesamt > 0 ? ` (${offen.gesamt})` : ""}
        </h2>
        <div className="flex items-center gap-3">
          {alle.gesamt > offen.eintraege.length && (
            <Verweis href={`/schaeden?ort=${ortWert}&status=alle`} className="text-sm">Alle {mietverhaeltnisId ? "an der Einheit" : alle.gesamt} unter Schäden</Verweis>
          )}
          {auswahl && (
            <SchadenDialog
              knopf="Schaden erfassen"
              icon="plus"
              titel="Schaden erfassen"
              aktion={legeSchadenAnAktion}
              optionen={schadenOptionen(auswahl, heute)}
              ortFest={ortWert}
              werte={mietverhaeltnisId ? { mietverhaeltnisId } : {}}
              absenden="Anlegen"
            />
          )}
        </div>
      </div>
      <SchaedenListe grenze={SICHTBAR} schaeden={offen.eintraege} mitOrt={ort.art === "wohnobjekt"} leerText="Keine offenen Schäden." />
    </section>
  );
}
