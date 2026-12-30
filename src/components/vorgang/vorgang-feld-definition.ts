// Feld „Vorgang“ für Formulare mit „Gehört zu“ (Paket „vorgang“); Baustein: src/components/ui/vorgang-feld.tsx.

import type { FeldDefinition } from "@/components/formular/typen";
import type { VorgangEintragArt } from "@/lib/vorgang/auswahl";

/** Freiwilliges zweites Feld neben „Gehört zu“. */
export const vorgangFeld = (fuer: VorgangEintragArt): FeldDefinition => ({
  name: "vorgang",
  beschriftung: "Vorgang",
  typ: "vorgang",
  fuer,
  breit: true,
  hinweis: "Freiwillig, zusätzlich zum Ort: Schaden, Aufgabe, Neuvermietung, Interessent oder Kündigung. Gehört es zu einer Abrechnung, bitte die Abrechnung als Ort wählen.",
});
