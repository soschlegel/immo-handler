// Auswahl-Optionen für Zuordnen und Regeln.

import { abrechnungTitel, mvText } from "@/components/abrechnungen/felder";
import type { FeldDefinition } from "@/components/formular/typen";
import type { AuswahlOption } from "@/components/ui/auswahl";

export interface OrtListen {
  objekte: { id: string; name: string }[];
  wohnungen: { id: string; bezeichnung: string; wohnobjekt: { name: string } }[];
  mvs: { id: string; beginn: Date; wohnung: { bezeichnung: string }; mieter: { name: string }[] }[];
  abrechnungen?: { id: string; art: string; jahr: number; wohnung: { bezeichnung: string } }[];
}

export function ortOptionen(o: OrtListen, mitAbrechnungen = true): AuswahlOption[] {
  return [
    ...o.objekte.map((x) => ({ wert: `wohnobjekt:${x.id}`, text: `Wohnobjekt · ${x.name}` })),
    ...o.wohnungen.map((x) => ({ wert: `wohnung:${x.id}`, text: `Wohnung · ${x.wohnobjekt.name} / ${x.bezeichnung}` })),
    ...o.mvs.map((x) => ({ wert: `mietverhaeltnis:${x.id}`, text: `Mietverhältnis · ${x.wohnung.bezeichnung} – ${mvText(x)}` })),
    ...(mitAbrechnungen ? (o.abrechnungen ?? []) : []).map((x) => ({
      wert: `abrechnung:${x.id}`,
      text: `Abrechnung · ${abrechnungTitel(x)} – ${x.wohnung.bezeichnung}`,
    })),
  ];
}

export function zielOptionen(o: OrtListen, hausverwaltungen: { id: string; name: string }[]): AuswahlOption[] {
  return [...hausverwaltungen.map((h) => ({ wert: `hausverwaltung:${h.id}`, text: `Hausverwaltung · ${h.name}` })), ...ortOptionen(o, false)];
}

/** Felder „Regel anlegen“; `musterOptionen` z. B. Adresse und @domain des Absenders. */
export function regelFelder(ziele: AuswahlOption[], musterOptionen?: AuswahlOption[], mitZuordnenOption = true): FeldDefinition[] {
  return [
    musterOptionen
      ? { name: "muster", beschriftung: "Gilt für", typ: "auswahl", optionen: musterOptionen, pflicht: true, breit: true }
      : {
          name: "muster",
          beschriftung: "Adresse oder @domain",
          platzhalter: "verwaltung@example.com oder @example.com",
          pflicht: true,
          breit: true,
          hinweis: "Mails dieser Adresse (bzw. aller Adressen der Domain) werden abgerufen und hierher zugeordnet.",
        },
    { name: "ziel", beschriftung: "Zuordnen zu", typ: "auswahl", optionen: ziele, leer: "Bitte wählen", pflicht: true, breit: true },
    ...(mitZuordnenOption
      ? [
          {
            name: "mitZuordnen",
            beschriftung: "Vorhandene E-Mails",
            typ: "auswahl" as const,
            optionen: [
              { wert: "ja", text: "Vorhandene E-Mails dieses Absenders jetzt mit zuordnen" },
              { wert: "nein", text: "Nur künftige E-Mails" },
            ],
            hinweis: "Von Hand zugeordnete E-Mails bleiben unverändert.",
            breit: true,
          },
        ]
      : []),
  ];
}
