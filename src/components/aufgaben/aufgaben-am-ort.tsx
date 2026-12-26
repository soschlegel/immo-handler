import { SICHTBAR } from "@/lib/kurzliste";
import { legeAufgabeAnAktion } from "@/app/(app)/aufgaben/aktionen";
import { heute as heuteBerechnen } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { rechteAmOrt, type OrtRechte } from "@/server/access/sicht";
import { finanzOrtFelder } from "@/server/dienste/finanz-ort";
import { aufgabenAuswahl, listeAufgaben } from "@/server/dienste/aufgaben";
import type { FinanzOrt } from "@/server/dienste/finanz-ort";
import { AufgabeDialog } from "./aufgabe-dialog";
import { AufgabenListe } from "./aufgaben-liste";
import { aufgabenOptionen } from "./felder";
import { Verweis } from "@/components/ui/verweis";

/** Höchstzahl offener Aufgaben am Ort; mehr über /aufgaben. */
const PRO_SEITE = 50;

/**
 * Offene Aufgaben eines Orts (Wohnung: Reiter „Aufgaben“, Wohnobjekt: Abschnitt) mit Knopf zum Anlegen und Link auf
 * alle Aufgaben des Orts unter /aufgaben (auch erledigte). Am Mietverhältnis (`mietverhaeltnisId`) nur dessen Aufgaben.
 */
export async function AufgabenAmOrt({
  akteur,
  ort,
  mietverhaeltnisId,
  ueberschrift,
  rechte: rechteVorab,
}: {
  akteur: Akteur;
  ort: FinanzOrt;
  /** nur Aufgaben zu diesem Mietverhältnis der Einheit; neue bekommen es vorbelegt */
  mietverhaeltnisId?: string;
  ueberschrift?: string;
  /** Rechte am Ort, wenn die Seite sie schon kennt (spart die Abfrage). */
  rechte?: OrtRechte;
}) {
  const heute = heuteBerechnen();
  const rechte = rechteVorab ?? (await rechteAmOrt(akteur, finanzOrtFelder(ort)));
  const schreiben = rechte.schreiben;
  const [offen, alle, auswahl] = await Promise.all([
    listeAufgaben(akteur, { ort, mietverhaeltnisId, status: "offen", proSeite: PRO_SEITE }),
    listeAufgaben(akteur, { ort, mietverhaeltnisId, proSeite: 1 }),
    schreiben ? aufgabenAuswahl(akteur, ort) : Promise.resolve(null),
  ]);
  const optionen = auswahl ? aufgabenOptionen(auswahl) : null;
  const ortWert = `${ort.art}:${ort.id}`;
  const istWohnung = ort.art === "wohnung";
  const alleLink =
    alle.gesamt > offen.eintraege.length ? (
      <Verweis href={`/aufgaben?ort=${ortWert}&status=alle`} className="text-sm">Alle {mietverhaeltnisId ? "an der Einheit" : alle.gesamt} unter Aufgaben</Verweis>
    ) : null;

  return (
    <section aria-labelledby={`aufgaben-${ort.id}`} className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={`aufgaben-${ort.id}`} className={ueberschrift ? "text-base font-semibold tracking-tight" : "text-sm font-semibold tracking-tight"}>
          {ueberschrift ?? "Offene Aufgaben"}
          {offen.gesamt > 0 ? ` (${offen.gesamt})` : ""}
        </h2>
        <div className="flex items-center gap-3">
          {alleLink}
          {optionen && (
            <AufgabeDialog
              knopf="Aufgabe anlegen"
              icon="plus"
              titel="Aufgabe anlegen"
              beschreibung={mietverhaeltnisId ? "zu diesem Mietverhältnis" : istWohnung ? "für diese Einheit" : "am Wohnobjekt (nicht einer Einheit zugeordnet)"}
              aktion={legeAufgabeAnAktion}
              optionen={optionen}
              ortFest={ortWert}
              werte={mietverhaeltnisId ? { mietverhaeltnisId } : undefined}
              absenden="Anlegen"
            />
          )}
        </div>
      </div>
      <AufgabenListe
        grenze={SICHTBAR}
        aufgaben={offen.eintraege}
        optionen={optionen}
        heute={heute}
        schreiben={schreiben}
        loeschen={rechte.unterangabeLoeschen}
        leerText={mietverhaeltnisId ? "Keine offenen Aufgaben zu diesem Mietverhältnis." : istWohnung ? "Keine offenen Aufgaben für diese Einheit." : "Keine offenen Aufgaben am Objekt."}
      />
    </section>
  );
}
