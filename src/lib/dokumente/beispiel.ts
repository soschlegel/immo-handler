// Eintrag für Tests der Dokumentregeln: Vorgabe ist ein hochgeladenes PDF am Mietverhältnis „mv1“.

import type { DokumentEintrag } from "./eintrag";

export function eintrag(a: Partial<DokumentEintrag> & { id: string }): DokumentEintrag {
  return {
    titel: a.id,
    kategorie: "KORRESPONDENZ",
    datum: "2025-01-10",
    erstelltAm: "2025-01-11T08:00:00.000Z",
    dateiname: "datei.pdf",
    mimeTyp: "application/pdf",
    groesse: 1000,
    ort: { art: "mietverhaeltnis", id: "mv1" },
    abrechnungsRolle: null,
    abrechnungJahr: null,
    fuerMieter: false,
    unterschrift: null,
    vorgang: null,
    geschuetzt: false,
    loeschenAb: null,
    beleg: false,
    ...a,
  };
}
