// Karte „Unterschriftsbild“ am Eigentümer (Paket „unterschrift“): nur für Personen, die ihn verwalten. Das Bild steht eingebettet in der
// Seite; eine eigene Adresse gibt es nicht.

import { loescheUnterschriftAktion, setzeUnterschriftVorgabenAktion } from "@/app/(app)/eigentuemer/unterschrift-aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { formatiereDatum } from "@/lib/datum";
import { artText, SCHREIBEN_ARTEN } from "@/lib/unterschrift/arten";
import type { Akteur } from "@/server/access/regeln";
import { holeUnterschriftsbild } from "@/server/dienste/unterschriftsbild";
import { UnterschriftAnzeige } from "./anzeige";
import { UnterschriftBildDialog } from "./bild-dialog";

export async function UnterschriftKarte({ akteur, eigentuemerId }: { akteur: Akteur; eigentuemerId: string }) {
  const u = await holeUnterschriftsbild(akteur, eigentuemerId);
  if (!u) return null;
  return (
    <Karte id="unterschriftsbild" className="scroll-mt-20 self-start" data-testid="unterschriftsbild">
      <KarteKopf
        titel="Unterschriftsbild"
        beschreibung="Lässt sich beim Erzeugen einzelner Schreiben per Haken über den Namen setzen."
        aktionen={<UnterschriftBildDialog eigentuemerId={eigentuemerId} version={u.hinterlegt ? u.version : 0} />}
      />
      <KarteInhalt className="flex flex-col gap-4 text-sm">
        {!u.hinterlegt ? (
          <p className="text-gedaempft">Noch keins hinterlegt. Ohne Bild bleibt über dem Namen Platz für die eigenhändige Unterschrift.</p>
        ) : (
          <>
            {u.bild ? <UnterschriftAnzeige bild={u.bild} alt="Hinterlegte Unterschrift" /> : <Meldung>Die Datei fehlt in der Ablage. Bitte das Bild neu hinterlegen.</Meldung>}
            <div>
              <p className="font-medium">Haken vorbelegt bei</p>
              {u.vorgaben.length === 0 ? (
                <p className="text-gedaempft">keinem Schreiben; Sie setzen ihn jedes Mal selbst.</p>
              ) : (
                <ul className="list-disc pl-5" aria-label="Vorbelegte Schreiben">
                  {u.vorgaben.map((a) => (
                    <li key={a}>{artText(a)}</li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <FormularDialog
                knopf="Vorgaben ändern"
                icon="stift"
                titel="Haken vorbelegen"
                beschreibung="Bei diesen Schreiben ist der Haken schon gesetzt. Beim Erzeugen lässt er sich immer ändern."
                aktion={setzeUnterschriftVorgabenAktion}
                felder={[{ name: "vorgaben", beschriftung: "Schreiben", typ: "mehrfach", breit: true, optionen: SCHREIBEN_ARTEN.map((a) => ({ wert: a, text: artText(a) })) }]}
                werte={{ vorgaben: u.vorgaben.join(",") }}
                versteckt={{ eigentuemerId, baseVersion: String(u.version) }}
              />
              <LoeschenDialog aktion={loescheUnterschriftAktion} versteckt={{ eigentuemerId }} was="Unterschriftsbild" text="Das Bild und die Vorgaben werden gelöscht. Schon erzeugte Schreiben bleiben, wie sie sind." />
            </div>
            <p className="text-xs text-gedaempft">Zuletzt geändert am {formatiereDatum(u.geaendertAm)}</p>
          </>
        )}
        <p className="text-xs text-gedaempft">
          Das Bild ersetzt keine eigenhändige Unterschrift. Kündigungen, Aufhebungsverträge und die Wohnungsgeberbestätigung bekommen es nie, ein Mietvertrag nur unbefristet und ohne Staffel- oder Indexmiete. <Verweis imText href="/hilfe#unterschriftsbild">Mehr dazu</Verweis>
        </p>
      </KarteInhalt>
    </Karte>
  );
}
