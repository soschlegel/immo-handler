// Beispieldaten, Teil „kauf2“: am Beispiel-Kandidaten ein Verkaufs-Exposé als Textdokument mit offenem Vorschlag eines
// Assistenten (damit der Prüf-Dialog ohne KI ansehbar ist) und die Vergleichsmiete mit Mietpreisbremse (Warnung im
// Rechner); am Bestandsobjekt eine Vergleichsmiete für die Karte „Miete im Vergleich“ der Einheiten. Legt nichts
// doppelt an (Kennung über den Titel des Exposés bzw. eine schon eingetragene Vergleichsmiete).

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeExposeVorschlagAn } from "@/server/dienste/auslesevorschlaege";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { setzeVergleichsmiete } from "@/server/dienste/vergleichsmiete";
import { KENN_OBJEKT } from "./bestand";
import { KENN_KANDIDAT_ETW } from "./kaufrechner";

const TITEL_EXPOSE = "Exposé Gartenstraße 12";

const EXPOSE_TEXT = `Helle 2,5-Zimmer-Eigentumswohnung mit Südbalkon – vermietet
Gartenstraße 12, 04109 Leipzig (Zentrum-Nord)

Kaufpreis: 249.000 €
Käuferprovision: 3,57 % inkl. MwSt.
Wohnfläche: ca. 68,4 m² · Zimmer: 2,5 · Lage: 2. Obergeschoss
Baujahr: 1998
Hausgeld: 310 € monatlich, davon nicht umlagefähig ca. 95 €
Instandhaltungsrücklage der Gemeinschaft: 48.000 €
Vermietet seit 2019, Kaltmiete derzeit 640 €
Tiefgaragenstellplatz optional für 18.000 €

Energieausweis: Verbrauchsausweis, 112,4 kWh/(m²·a), Klasse D, Fernwärme, Heizung Baujahr 2012

Zustand: Bad 2019 modernisiert; Fenster 2008 erneuert; Fassade 2016 gedämmt

Ihr Ansprechpartner: Maria Makler, Makler Muster GmbH, Tel. 0341 123456, maria.makler@example.com`;

export async function legeKauf2BeispieleAn(a: Akteur): Promise<void> {
  const etw = await db.wohnobjekt.findFirst({ where: { name: KENN_KANDIDAT_ETW }, select: { id: true, version: true, vergleichsmieteVonCent: true } });
  if (etw && !(await db.dokument.findFirst({ where: { titel: TITEL_EXPOSE }, select: { id: true } }))) {
    const dok = await legeDokumentAn(
      a,
      { kategorie: "KAUFEXPOSE", wohnobjektId: etw.id, titel: TITEL_EXPOSE },
      { name: "expose-gartenstrasse.txt", inhalt: new TextEncoder().encode(EXPOSE_TEXT) },
    );
    const key: Akteur = { art: "key", nutzer: a.nutzer, scope: "WRITE", keyPraefix: "immo_beisp" };
    await legeExposeVorschlagAn(key, {
      wohnobjektId: etw.id,
      dokumentId: dok.id,
      daten: {
        bezeichnung: "Helle 2,5-Zimmer-Eigentumswohnung mit Südbalkon",
        strasse: "Gartenstraße 12",
        plz: "04109",
        ort: "Leipzig",
        bundesland: "SN",
        art: "WOHNUNG",
        baujahr: 1998,
        wohnflaecheQm: 68.4,
        zimmer: 2.5,
        lage: "2. Obergeschoss",
        kaufpreisCent: 24_900_000,
        provisionBp: 357,
        hausgeldMonatCent: 31_000,
        hausgeldNichtUmlagefaehigMonatCent: 9_500,
        ruecklageCent: 4_800_000,
        vermietet: true,
        kaltmieteMonatCent: 64_000,
        stellplatzPreisCent: 1_800_000,
        energieausweisArt: "VERBRAUCH",
        energieKennwert: 112.4,
        energieEffizienzklasse: "D",
        energietraeger: "Fernwärme",
        heizungBaujahr: 2012,
        zustand: ["Bad 2019 modernisiert", "Fenster 2008 erneuert", "Fassade 2016 gedämmt"],
        anbieterName: "Maria Makler",
        anbieterFirma: "Makler Muster GmbH",
        anbieterTelefon: "0341 123456",
        anbieterEmail: "maria.makler@example.com",
        fundstellen: {
          kaufpreisCent: "Kaufpreis: 249.000 €",
          wohnflaecheQm: "Wohnfläche: ca. 68,4 m²",
          hausgeldMonatCent: "Hausgeld: 310 € monatlich",
          hausgeldNichtUmlagefaehigMonatCent: "davon nicht umlagefähig ca. 95 €",
          kaltmieteMonatCent: "Kaltmiete derzeit 640 €",
          provisionBp: "Käuferprovision: 3,57 % inkl. MwSt.",
          energieKennwert: "Verbrauchsausweis, 112,4 kWh/(m²·a), Klasse D",
        },
      },
    });
  }
  if (etw && etw.vergleichsmieteVonCent === null) {
    await setzeVergleichsmiete(a, { wohnobjektId: etw.id }, etw.version, {
      vergleichsmieteVon: "8,50",
      vergleichsmieteBis: "11,20",
      vergleichsmieteMittel: "9,80",
      vergleichsmieteQuelle: "Mietspiegel Leipzig 2024 (Beispiel), Baualter 1991–2001, 60–80 m², mittlere Lage",
      vergleichsmieteStand: "2024-01-01",
      mietpreisbremse: "ja",
    });
  }
  const bestand = await db.wohnobjekt.findFirst({ where: { name: KENN_OBJEKT }, select: { id: true, version: true, vergleichsmieteVonCent: true } });
  if (bestand && bestand.vergleichsmieteVonCent === null) {
    await setzeVergleichsmiete(a, { wohnobjektId: bestand.id }, bestand.version, {
      vergleichsmieteVon: "7,80",
      vergleichsmieteBis: "10,40",
      vergleichsmieteQuelle: "Mietspiegel 2025 (Beispiel), Baualter 1950–1969, mittlere Lage",
      vergleichsmieteStand: "2025-01-01",
    });
  }
}
