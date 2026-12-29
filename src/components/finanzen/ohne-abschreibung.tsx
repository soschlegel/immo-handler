// „Bewusst ohne Abschreibung“ (Paket „hinweise“): Vermerk und Haken im Abschnitt „Abschreibung (Gebäude)“ der Einheit
// und der Knopf „Bewusst ohne“ in der Liste „Bitte prüfen“ des Steuer-Reports. Server-Komponenten; die Dialoge sind
// Client-Komponenten mit der Server Action `setzeOhneAbschreibungAktion` (Dienst `src/server/dienste/ohne-abschreibung.ts`).

import { einheitReiterHref } from "@/lib/einheit-reiter";
import { setzeOhneAbschreibungAktion } from "@/app/(app)/finanzen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";

const GRUND: FeldDefinition = {
  name: "ohneAbschreibungGrund",
  beschriftung: "Grund (optional)",
  platzhalter: "z. B. Stellplatz ohne Gebäudeanteil",
  hinweis: "Kurz, höchstens 200 Zeichen – z. B. „bereits voll abgeschrieben“.",
  breit: true,
};

const WIRKUNG =
  "Der Steuer-Report weist für diese Einheit dann nicht mehr auf eine fehlende Abschreibung hin. Wird später doch eine Abschreibungsreihe angelegt, setzt die App den Vermerk zurück. Überschlag, keine Steuerberatung.";

export function linkZurAbschreibung(wohnungId: string): string {
  return `${einheitReiterHref(wohnungId, "geld")}#abschreibung-${wohnungId}`;
}

/** Vermerk und Haken an der Einheit; ohne Reihe an der Einheit. */
export function OhneAbschreibungAbschnitt({
  wohnungId,
  version,
  gesetzt,
  grund,
  schreiben,
}: {
  wohnungId: string;
  version: number;
  gesetzt: boolean;
  grund: string | null;
  schreiben: boolean;
}) {
  const dialog = schreiben ? (
    <FormularDialog
      knopf={gesetzt ? "Vermerk ändern" : "Bewusst ohne Abschreibung"}
      knopfVariante={gesetzt ? "geist" : "sekundaer"}
      titel="Bewusst ohne Abschreibung"
      beschreibung={WIRKUNG}
      aktion={setzeOhneAbschreibungAktion}
      felder={[{ name: "ohneAbschreibung", beschriftung: "Bewusst ohne Abschreibung", typ: "schalter", breit: true }, GRUND]}
      werte={{ ohneAbschreibung: gesetzt ? "ja" : "nein", ohneAbschreibungGrund: grund ?? "" }}
      versteckt={{ wohnungId, baseVersion: String(version) }}
    />
  ) : null;
  if (!gesetzt) return dialog && <div className="mt-2 flex justify-end">{dialog}</div>;
  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rand bg-flaeche-2/50 px-3 py-2 text-sm" data-testid="ohne-abschreibung-vermerk">
      <p>
        <span className="font-medium">Bewusst ohne Abschreibung</span>
        {grund && <span className="text-gedaempft"> – {grund}</span>}
        <span className="block text-xs text-gedaempft">Der Steuer-Report nennt diese Einheit nicht unter „keine Abschreibung erfasst“.</span>
      </p>
      {dialog}
    </div>
  );
}

/** Knopf „Bewusst ohne“ je Einheit in „Bitte prüfen“ (kurze Rückfrage mit optionalem Grund). */
export function BewusstOhneKnopf({ wohnungId, titel, version }: { wohnungId: string; titel: string; version: number }) {
  return (
    <FormularDialog
      knopf="Bewusst ohne"
      knopfVariante="geist"
      titel={`${titel}: bewusst ohne Abschreibung?`}
      beschreibung={`${WIRKUNG} Zurücknehmen lässt er sich an der Einheit im Abschnitt „Abschreibung (Gebäude)“.`}
      aktion={setzeOhneAbschreibungAktion}
      felder={[GRUND]}
      versteckt={{ wohnungId, baseVersion: String(version), ohneAbschreibung: "ja" }}
      absenden="Bewusst ohne"
      rueckmeldung="Vermerkt"
    />
  );
}
