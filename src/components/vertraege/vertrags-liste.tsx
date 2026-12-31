import { FileSignature } from "lucide-react";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { VertragsTabelle, type VertragsOptionen } from "./vertrags-tabelle";
import { tabellenVertrag, type VertragZeile } from "./vertrags-zeile";

export { VertragsAbzeichen } from "./vertrags-abzeichen";
export type { VertragZeile };

/**
 * Verträge eines Orts oder aller Orte; gibt der Tabelle im Browser je Vertrag nur ihre Angaben. Mit `summeCent` eine Summenzeile.
 * `optionen` (Orte und Belege) braucht nur, wer bearbeiten darf.
 */
export function VertragsListe({
  vertraege,
  optionen,
  schreiben,
  loeschen,
  mitOrt = false,
  summeCent,
  leerText = "Keine Verträge.",
  grenze,
}: {
  vertraege: VertragZeile[];
  optionen: VertragsOptionen | null;
  schreiben: boolean;
  loeschen: boolean;
  mitOrt?: boolean;
  summeCent?: number;
  leerText?: string;
  /** nur so viele Zeilen offen, der Rest klappt auf (Detailseiten) */
  grenze?: number;
}) {
  if (vertraege.length === 0) return <LeererZustand kompakt icon={FileSignature} titel={leerText} />;
  return (
    <VertragsTabelle
      vertraege={vertraege.map((v) => tabellenVertrag(v, schreiben))}
      optionen={schreiben ? optionen : null}
      schreiben={schreiben}
      loeschen={loeschen}
      mitOrt={mitOrt}
      summeCent={summeCent}
      grenze={grenze}
    />
  );
}
