import Link from "next/link";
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
            <Link href={`/schaeden?ort=${ortWert}&status=alle`} className="text-sm font-medium text-akzent underline-offset-4 hover:underline">
              Alle {mietverhaeltnisId ? "an der Einheit" : alle.gesamt} unter Schäden
            </Link>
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
      <SchaedenListe schaeden={offen.eintraege} mitOrt={ort.art === "wohnobjekt"} leerText="Keine offenen Schäden." />
    </section>
  );
}
