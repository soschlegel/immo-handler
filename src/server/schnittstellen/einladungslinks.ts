// Art „einladungslinks“ für REST und MCP (Paket „interessenten“): nur lesen. Tatsachen über die Links, nie Token, PIN oder Eingaben; ob ein
// Link eine PIN hat und ob er gesperrt ist, steht dabei. Erzeugen, Widerrufen, Entsperren und neue PIN gibt es nur in der Web-Oberfläche.

import { LINK_BALD_TAGE, LINK_BEENDET_TAGE, PHASEN } from "@/lib/interessenten/arten";
import { leseLinkFilter } from "@/server/dienste/interessenten-filter";
import { holeEinladungslink, listeEinladungslinks, type LinkZeile } from "@/server/dienste/interessenten-linkliste";
import type { Art } from "./arten";
import { leseSeitenNummerWahl, seiteMitNummer } from "./seiten";

const zeit = (d: Date | null) => d?.toISOString() ?? null;

function linkAus(l: LinkZeile) {
  return {
    id: l.id,
    wohnungId: l.wohnungId,
    neuvermietungId: l.neuvermietungId,
    einheit: `${l.wohnung.wohnobjekt.name} · ${l.wohnung.bezeichnung}`,
    /** null = offener Link der Einheit */
    interessentId: l.interessentId,
    phase: l.phase,
    status: l.status.toUpperCase(),
    erzeugtAm: l.erstelltAm.toISOString(),
    laeuftAbAm: l.laeuftAbAm.toISOString(),
    widerrufenAm: zeit(l.widerrufenAm),
    zuletztGeoeffnetAm: zeit(l.zuletztGeoeffnetAm),
    zuletztGespeichertAm: zeit(l.angabenAm),
    /** persönlicher Link: Speicherungen; offener Link: eingegangene Anfragen */
    speicherungen: l.speicherungen,
    nachweise: l.nachweise,
    mitPin: l.mitPin,
    gesperrt: l.pinGesperrtAm !== null,
  };
}

export const einladungslinks: Art = {
  name: "einladungslinks",
  einzahl: "einladungslink",
  bezeichnung: "Einladungslink",
  filter: [
    { name: "phase", typ: "text", beschreibung: `${PHASEN.join(", ")}.` },
    { name: "zustand", typ: "text", beschreibung: `bald (läuft in den nächsten ${LINK_BALD_TAGE} Tagen ab) oder gesperrt (zu viele falsche PINs).` },
    { name: "beendete", typ: "boolean", beschreibung: `true: auch abgelaufene und widerrufene der letzten ${LINK_BEENDET_TAGE} Tage.` },
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur Links zu Einheiten dieses Wohnobjekts (Id)." },
    { name: "wohnung", typ: "id", beschreibung: "Nur Links dieser Einheit (Id)." },
    { name: "neuvermietung", typ: "id", beschreibung: "Nur Links dieser Neuvermietung (Id)." },
    { name: "seite", typ: "text", beschreibung: "Seite (1, 2, …) zu je anzahl, nächster Ablauf zuerst; offset hat Vorrang." },
  ],
  blaettern: true,
  liste: async (a, f) => {
    const l = await listeEinladungslinks(a, { ...leseLinkFilter(f), ...leseSeitenNummerWahl(f) });
    return seiteMitNummer({ ...l, eintraege: l.eintraege.map(linkAus) }, "Einladungslinks");
  },
  hole: async (a, id) => linkAus(await holeEinladungslink(a, id)),
};
