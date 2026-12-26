// Hinweis zu einem gesetzlichen Stichtag am Posten (Paket „stichtage“) mit den Entscheidungen des Menschen: Aufteilung übernehmen,
// Betrag bestätigen, aus der Umlage nehmen, zurücknehmen. Server-Komponente; ohne Klick ändert sich nichts.

import { FormularDialog } from "@/components/formular/formular-dialog";
import type { Aktion } from "@/components/formular/typen";
import { Verweis } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { stichtagsregel, type StichtagsFund } from "@/lib/nebenkosten/stichtage";

export interface StichtagVorschlag {
  tageBis: number;
  tageGesamt: number;
  bis: Date;
  betragCent: number;
}

const ENTSCHIEDEN = {
  bestaetigt: "Als umlagefähig bestätigt",
  quelle: "An der Quelle (Hausgeldabrechnung bzw. Hauskosten) als umlagefähig bestätigt",
  aufgeteilt: "Nach Tagen aufgeteilt, nur bis zum Stichtag angesetzt",
} as const;

export function StichtagHinweis({
  fund: f,
  betragCent,
  vorschlag = null,
  aktion,
  versteckt,
  nurBestaetigen = false,
  mitText = false,
  className,
}: {
  fund: StichtagsFund;
  betragCent: number;
  vorschlag?: StichtagVorschlag | null;
  /** ohne Aktion nur Anzeige (Leserecht, versendet) */
  aktion?: Aktion;
  versteckt: Record<string, string>;
  /** Hauskosten: dort lässt sich nur bestätigen */
  nurBestaetigen?: boolean;
  /** ganzer Hinweis statt der Kurzfassung */
  mitText?: boolean;
  className?: string;
}) {
  const regel = stichtagsregel(f.regel);
  if (!regel) return null;
  const knopf = { aktion, versteckt: { ...versteckt, postenId: f.postenId, regel: f.regel }, felder: [] };
  const mit = (entscheidung: string) => ({ ...knopf, aktion: aktion!, versteckt: { ...knopf.versteckt, entscheidung } });
  const offen = f.stand === "offen";
  return (
    <div data-testid="stichtag" className={cn("rounded-lg border px-3 py-2 text-xs", offen ? "border-warnung/30 bg-warnung-weich text-warnung" : "border-rand text-gedaempft", className)}>
      <p className="lesebreite">
        {f.stand !== "offen" ? `${ENTSCHIEDEN[f.stand]}. ` : null}
        {mitText ? f.text : `${f.kurz} (${regel.fundstelle}).`}
        {vorschlag && ` Vorschlag nach Tagen: ${vorschlag.tageBis} von ${vorschlag.tageGesamt} Tagen (bis ${formatiereDatum(vorschlag.bis)}) = ${euroText(vorschlag.betragCent)} statt ${euroText(betragCent)}.`}{" "}
        <Verweis imText href={regel.wissen}>Mehr im Wissen</Verweis>
      </p>
      {aktion && f.stand !== "quelle" && (
        <div className="mt-2 flex flex-wrap gap-2">
          {offen && vorschlag && (
            <FormularDialog
              {...mit("AUFTEILEN")}
              knopf="Aufteilung übernehmen"
              titel="Aufteilung übernehmen?"
              beschreibung={`${f.bezeichnung}: ${euroText(vorschlag.betragCent)} statt ${euroText(betragCent)} (${vorschlag.tageBis} von ${vorschlag.tageGesamt} Tagen). Das passt, wenn die Gebühr das ganze Jahr über angefallen ist. Enthält der Betrag schon nur Gebühren bis zum ${formatiereDatum(vorschlag.bis)}, wählen Sie stattdessen „${regel.bestaetigen}“. Den Rest tragen Sie als Vermieter; Summe und Ergebnis werden neu gerechnet.`}
              absenden="Übernehmen"
            />
          )}
          {offen && <FormularDialog {...mit("BESTAETIGT")} knopf={regel.bestaetigen} titel={`${regel.bestaetigen}?`} beschreibung={`${f.bezeichnung}: ${euroText(betragCent)}. ${regel.bestaetigenText}`} absenden="Bestätigen" />}
          {offen && !nurBestaetigen && (
            <FormularDialog
              {...mit("NICHT_UMLAGEFAEHIG")}
              knopf="Nicht umlagefähig"
              titel="Posten aus der Umlage nehmen?"
              beschreibung={`${f.bezeichnung}: ${euroText(betragCent)} zählt dann nicht mehr zu den umlagefähigen Kosten. Rückgängig über „Bearbeiten“ an der Abrechnung.`}
              absenden="Nicht umlagefähig"
              rueckmeldung="Gespeichert"
            />
          )}
          {!offen && <FormularDialog {...mit("ZURUECKNEHMEN")} knopf="Zurücknehmen" knopfVariante="geist" titel="Entscheidung zurücknehmen?" beschreibung={f.stand === "aufgeteilt" ? "Der Posten steht dann wieder mit dem vollen Betrag in der Abrechnung und trägt wieder den Hinweis." : "Der Posten trägt dann wieder den Hinweis."} absenden="Zurücknehmen" rueckmeldung="Zurückgenommen" />}
        </div>
      )}
    </div>
  );
}
