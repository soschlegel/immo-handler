// Auswahlfeld „Eigentümer“ für die Filter der Listen (Paket „eigentuemer“): Parameter `eigentuemer`, leer = alle.
// Ohne angelegte Eigentümer erscheint es nicht.

import { Auswahl } from "@/components/ui/auswahl";

export function EigentuemerFeld({
  eigentuemer,
  wert,
  className,
}: {
  eigentuemer: { id: string; name: string }[];
  wert: string;
  className?: string;
}) {
  if (eigentuemer.length === 0) return null;
  return (
    <label className={className}>
      Eigentümer
      <Auswahl name="eigentuemer" optionen={eigentuemer.map((e) => ({ wert: e.id, text: e.name }))} leer="alle" defaultValue={wert} />
    </label>
  );
}
