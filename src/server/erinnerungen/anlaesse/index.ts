// Registry der Anlässe (Paket „erinnerungen“): Schalter der Einstellungen → Definition. Ein weiterer Anlass ist ein
// Eintrag hier (und ein Text in src/lib/erinnerungen/anlaesse.ts sowie eine Anzeige in ../anzeige.ts).
// Die Wochenübersicht entsteht nach dem Abgleich aus den übrigen Hinweisen (../woche.ts).

import type { AnlassSchalter } from "@/lib/erinnerungen/anlaesse";
import type { AnlassDefinition } from "../typen";
import { nebenkostenfristAnlass } from "./nebenkostenfrist";
import { rueckstaendeAnlass } from "./rueckstaende";
import { kautionAnlass, mahnfristAnlass } from "./kaution";
import { dokumentLoeschenAnlass } from "./dokumente";
import { mieterEingangAnlass } from "./mieter-eingang";
import { interessentenAnlass } from "./interessenten";
import { mietanpassungAnlass } from "./mietanpassung";
import { schadensmeldungAnlass, schaedenAnlass } from "./schaeden";
import { unterschriftAnlass } from "./unterschrift";
import { aufgabenAnlass, befristungAnlass, energieausweisAnlass, vertraegeAnlass, zinsbindungAnlass } from "./vorgaenge";

export const ANLASS_REGISTRY: readonly { schalter: Exclude<AnlassSchalter, "woche">; definition: AnlassDefinition }[] = [
  { schalter: "aufgaben", definition: aufgabenAnlass },
  { schalter: "vertraege", definition: vertraegeAnlass },
  { schalter: "rueckstaende", definition: rueckstaendeAnlass },
  { schalter: "zinsbindung", definition: zinsbindungAnlass },
  { schalter: "energieausweis", definition: energieausweisAnlass },
  { schalter: "befristung", definition: befristungAnlass },
  { schalter: "nebenkosten", definition: nebenkostenfristAnlass },
  { schalter: "kaution", definition: kautionAnlass },
  { schalter: "mahnfristen", definition: mahnfristAnlass },
  { schalter: "mietvertrag", definition: unterschriftAnlass },
  { schalter: "mietanpassung", definition: mietanpassungAnlass },
  { schalter: "schadensmeldung", definition: schadensmeldungAnlass },
  { schalter: "schaeden", definition: schaedenAnlass },
  { schalter: "interessenten", definition: interessentenAnlass },
  { schalter: "loeschdatum", definition: dokumentLoeschenAnlass },
  { schalter: "mieterdateien", definition: mieterEingangAnlass },
];
