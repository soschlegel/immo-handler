// Auswahl-Optionen für Zuordnen und Regeln.

import { abrechnungTitel, mvText } from "@/components/abrechnungen/felder";
import type { FeldDefinition } from "@/components/formular/typen";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { datumZuEingabe } from "@/lib/datum";
import type { TitelOrt } from "@/lib/dokumente/titel";
import { ortsOptionen, unterUeberschrift, type OrtsOption } from "@/lib/orts-optionen";

export interface OrtListen {
  objekte: { id: string; name: string }[];
  wohnungen: { id: string; bezeichnung: string; wohnobjekt: { name: string } }[];
  mvs: { id: string; beginn: Date; wohnung: { bezeichnung: string }; mieter: { name: string }[] }[];
  abrechnungen?: { id: string; art: string; jahr: number; wohnung: { bezeichnung: string } }[];
}

/** Orte für `Ortsauswahl` samt Mietverhältnissen und Abrechnungen unter eigenen Überschriften. */
export function ortOptionen(o: OrtListen, mitAbrechnungen = true): OrtsOption[] {
  return [
    ...ortsOptionen(o, { objektWert: (id) => `wohnobjekt:${id}` }),
    ...unterUeberschrift("Mietverhältnisse", o.mvs.map((x) => ({ wert: `mietverhaeltnis:${x.id}`, text: `${x.wohnung.bezeichnung} – ${mvText(x)}` }))),
    ...unterUeberschrift(
      "Abrechnungen",
      (mitAbrechnungen ? (o.abrechnungen ?? []) : []).map((x) => ({ wert: `abrechnung:${x.id}`, text: `${abrechnungTitel(x)} – ${x.wohnung.bezeichnung}` })),
    ),
  ];
}

/** Ort je Wert der Ortsauswahl für den Titelvorschlag (Paket „dokumente2“). */
export function titelOrte(o: OrtListen): Record<string, TitelOrt> {
  return Object.fromEntries([
    ...o.objekte.map((x) => [`wohnobjekt:${x.id}`, { art: "wohnobjekt", name: x.name }] as const),
    ...o.wohnungen.map((x) => [`wohnung:${x.id}`, { art: "wohnung", name: x.bezeichnung }] as const),
    ...o.mvs.map((x) => [`mietverhaeltnis:${x.id}`, { art: "mietverhaeltnis", name: x.wohnung.bezeichnung, mietbeginn: datumZuEingabe(x.beginn) }] as const),
    ...(o.abrechnungen ?? []).map((x) => [`abrechnung:${x.id}`, { art: "abrechnung", name: x.wohnung.bezeichnung, abrechnung: { art: x.art, jahr: x.jahr } }] as const),
  ]);
}

export function zielOptionen(o: OrtListen, hausverwaltungen: { id: string; name: string }[]): OrtsOption[] {
  return [...unterUeberschrift("Hausverwaltungen", hausverwaltungen.map((h) => ({ wert: `hausverwaltung:${h.id}`, text: h.name }))), ...ortOptionen(o, false)];
}

/** Felder „Regel anlegen“; `musterOptionen` z. B. Adresse und @domain des Absenders. */
export function regelFelder(ziele: OrtsOption[], musterOptionen?: AuswahlOption[], mitZuordnenOption = true): FeldDefinition[] {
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
    { name: "ziel", beschriftung: "Zuordnen zu", typ: "ort", optionen: ziele, auswahlTitel: "Zuordnen zu …", pflicht: true, breit: true },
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
