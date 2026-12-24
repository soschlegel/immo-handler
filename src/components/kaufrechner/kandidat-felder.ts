// Formularfelder „Kaufkandidat anlegen“ (Namen wie im Dienst `legeKandidatAn`).

import type { FeldDefinition } from "@/components/formular/typen";
import { BUNDESLAND_OPTIONEN } from "@/components/stammdaten/felder";
import { KANDIDATEN_STATUS, STATUS_BEZEICHNUNG } from "@/lib/objekt-status";

export const KANDIDAT_FELDER: FeldDefinition[] = [
  { name: "name", beschriftung: "Name", pflicht: true, platzhalter: "z. B. ETW Gartenstraße", breit: true, abschnitt: "Name und Anschrift" },
  { name: "strasse", beschriftung: "Straße und Hausnummer", pflicht: true, breit: true },
  { name: "plz", beschriftung: "PLZ", pflicht: true },
  { name: "ort", beschriftung: "Ort", pflicht: true },
  { name: "bundesland", beschriftung: "Bundesland", typ: "auswahl", optionen: BUNDESLAND_OPTIONEN, leer: "Nicht angegeben", hinweis: "für die Grunderwerbsteuer" },
  { name: "baujahr", beschriftung: "Baujahr", typ: "zahl", hinweis: "für die Abschreibung" },
  {
    name: "art",
    abschnitt: "Einheit und Status",
    beschriftung: "Art",
    typ: "auswahl",
    optionen: [
      { wert: "WOHNUNG", text: "Eigentumswohnung" },
      { wert: "HAUS", text: "Haus" },
    ],
  },
  {
    name: "status",
    beschriftung: "Status",
    typ: "auswahl",
    optionen: KANDIDATEN_STATUS.map((s) => ({ wert: s, text: STATUS_BEZEICHNUNG[s] })),
  },
  { name: "wohnflaecheQm", beschriftung: "Wohnfläche (m²)", typ: "zahl" },
  { name: "zimmer", beschriftung: "Zimmer", typ: "zahl" },
  { name: "kaufpreis", beschriftung: "Kaufpreis (Angebot)", typ: "euro", abschnitt: "Angebot" },
  { name: "makler", beschriftung: "Maklerprovision (%)", platzhalter: "z. B. 3,57" },
  {
    name: "nutzung",
    beschriftung: "Geplante Nutzung",
    typ: "auswahl",
    optionen: [
      { wert: "VERMIETUNG", text: "Vermietung" },
      { wert: "EIGENNUTZUNG", text: "Eigennutzung" },
    ],
  },
  { name: "hausgeld", beschriftung: "Hausgeld / Kosten im Monat", typ: "euro", hinweis: "nicht umlagefähiger Teil bei Vermietung" },
  { name: "kaltmiete", beschriftung: "Kaltmiete im Monat", typ: "euro", hinweis: "erzielbar bzw. bisherige eigene Miete" },
  { name: "anzeigeUrl", beschriftung: "Link zur Anzeige", platzhalter: "https://…", hinweis: "Nur https; wird nur gespeichert und als Link gezeigt, nie abgerufen.", breit: true },
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
];
