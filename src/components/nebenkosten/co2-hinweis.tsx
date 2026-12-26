// Hinweis „CO2-Angaben fehlen“ an den Heizkosten (Paket „co2angaben“, Regeln in src/lib/nebenkosten/pflichtangaben.ts): eintragen oder
// „trifft nicht zu“ mit Grund, rücknehmbar. Server-Komponente; ohne Klick ändert sich nichts.

import { FormularDialog } from "@/components/formular/formular-dialog";
import { FormularLink } from "@/components/formular/formular-link";
import type { Aktion, FeldDefinition } from "@/components/formular/typen";
import { Verweis } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { CO2_AUSNAHMEN, CO2_FUNDSTELLE, CO2_WISSEN, type Co2Fund } from "@/lib/nebenkosten/pflichtangaben";

const FELDER: FeldDefinition[] = [
  { name: "grund", beschriftung: "Grund", typ: "auswahl", pflicht: true, breit: true, leer: "Bitte wählen", optionen: CO2_AUSNAHMEN.map((a) => ({ wert: a.id, text: a.text })) },
  { name: "text", beschriftung: "Begründung", typ: "textbereich", breit: true, hinweis: "Freiwillig, bei „Anderer Grund“ nötig. Nur für Ihre Unterlagen, nicht im Schreiben." },
];

export function Co2Hinweis({ fund: f, aktion, versteckt, bearbeitenHref, className }: { fund: Co2Fund; /** ohne Aktion nur Anzeige */ aktion?: Aktion; versteckt: Record<string, string>; bearbeitenHref: string; className?: string }) {
  const offen = f.stand === "offen";
  return (
    <div data-testid="co2-angaben" className={cn("rounded-lg border px-3 py-2 text-xs", offen ? "border-warnung/30 bg-warnung-weich text-warnung" : "border-rand text-gedaempft", className)}>
      <p className="lesebreite">
        {offen ? `${f.kurz}. Der Mieter darf die Heizkosten sonst um 3 % kürzen (${CO2_FUNDSTELLE}).` : `CO2-Angaben: trifft nicht zu. ${f.begruendung}`} <Verweis imText href={CO2_WISSEN}>Mehr im Wissen</Verweis>
      </p>
      {aktion && (
        <div className="mt-2 flex flex-wrap gap-2">
          {offen && <FormularLink href={bearbeitenHref}>CO2-Angaben eintragen</FormularLink>}
          {offen ? (
            <FormularDialog
              knopf="Trifft nicht zu"
              titel="CO2-Angaben treffen nicht zu?"
              beschreibung="Wählen Sie das nur, wenn die Pflicht hier nicht gilt oder schon erfüllt ist. Der Hinweis verschwindet dann, auch nach dem Neurechnen; Beträge ändern sich nicht."
              aktion={aktion}
              felder={FELDER}
              versteckt={{ ...versteckt, entscheidung: "TRIFFT_NICHT_ZU" }}
              absenden="Speichern"
            />
          ) : (
            <FormularDialog knopf="Zurücknehmen" knopfVariante="geist" titel="Entscheidung zurücknehmen?" beschreibung="Die Heizkosten tragen dann wieder den Hinweis." aktion={aktion} felder={[]} versteckt={{ ...versteckt, entscheidung: "ZURUECKNEHMEN" }} absenden="Zurücknehmen" rueckmeldung="Zurückgenommen" />
          )}
        </div>
      )}
    </div>
  );
}
