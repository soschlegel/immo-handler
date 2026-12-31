import { ClipboardCheck } from "lucide-react";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { AufgabenTabelle } from "./aufgaben-tabelle";
import { tabellenAufgabe, type AufgabeZeile } from "./aufgaben-zeile";
import type { AufgabenOptionen } from "./felder";

export { AufgabenAbzeichen } from "./aufgaben-abzeichen";
export type { AufgabeZeile };

/** Aufgaben eines Orts oder aller Orte (`mitOrt` zeigt den Ort); gibt der Tabelle im Browser je Aufgabe nur ihre Angaben. */
export function AufgabenListe({
  aufgaben,
  optionen,
  heute,
  schreiben,
  loeschen,
  mitOrt = false,
  leerText = "Keine Aufgaben.",
  grenze,
}: {
  aufgaben: AufgabeZeile[];
  optionen: AufgabenOptionen | null;
  heute: Date;
  schreiben: boolean;
  loeschen: boolean;
  mitOrt?: boolean;
  leerText?: string;
  /** nur so viele Zeilen offen, der Rest klappt auf (Detailseiten) */
  grenze?: number;
}) {
  if (aufgaben.length === 0) return <LeererZustand kompakt icon={ClipboardCheck} titel={leerText} />;
  return (
    <AufgabenTabelle
      aufgaben={aufgaben.map((a) => tabellenAufgabe(a, { schreiben, loeschen }))}
      optionen={schreiben ? optionen : null}
      heute={heute}
      schreiben={schreiben}
      loeschen={loeschen}
      mitOrt={mitOrt}
      grenze={grenze}
    />
  );
}
