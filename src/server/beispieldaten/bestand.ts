// Beispieldaten, Teil Bestand: Hausverwaltung, zwei Wohnobjekte, Wohnungen, Mietverhältnisse, Kontakte, Zähler und
// Vermieter-Angaben. Alle Namen, Adressen und Nummern sind erfunden.

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeHausverwaltungAn } from "@/server/dienste/hausverwaltungen";
import { legeKontaktAn } from "@/server/dienste/kontakte";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { legeVermieterangabenAn } from "@/server/dienste/vermieterangaben";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { legeZaehlerAn } from "@/server/dienste/zaehler";
import { legeZaehlerstandAn } from "@/server/dienste/zaehlerstaende";

/** Name des Wohnobjekts, an dem man erkennt, dass die Beispieldaten schon angelegt sind. */
export const KENN_OBJEKT = "Lindenhof";

export async function legeBestandAn(a: Akteur) {
  const hv = await legeHausverwaltungAn(a, {
    name: "Hausverwaltung Nordlicht GmbH",
    ansprechpartner: "Thomas Lang",
    email: "info@nordlicht-hv.example",
    telefon: "040 123 456",
    anschrift: "Am Beispielkai 4, 20457 Hamburg",
  });
  const linden = await legeWohnobjektAn(a, {
    name: KENN_OBJEKT,
    strasse: "Lindenallee 12",
    plz: "22041",
    ort: "Hamburg",
    baujahr: "1998",
    hausverwaltungId: hv.id,
  });
  const muster = await legeWohnobjektAn(a, { name: "Musterstraße 5", strasse: "Musterstraße 5", plz: "04109", ort: "Leipzig", baujahr: "1912" });

  await legeVermieterangabenAn(a, { name: "Anna Beispiel", anschrift: "Beispielweg 1, 20095 Hamburg", email: "vermietung@beispiel.example" });

  const we1 = await legeWohnungAn(a, linden.id, {
    bezeichnung: "WE 1",
    lage: "EG links",
    wegNummer: "1",
    miteigentumsanteil: "112/1000",
    wohnflaecheQm: "65,5",
    zimmer: "3",
    kaufdatum: "2019-05-01",
    kaufpreis: "245.000",
    notar: "Notariat am Beispielplatz",
  });
  const we2 = await legeWohnungAn(a, linden.id, { bezeichnung: "WE 2", lage: "1. OG rechts", wohnflaecheQm: "78", zimmer: "3" });
  const we3 = await legeWohnungAn(a, linden.id, { bezeichnung: "WE 3", lage: "Dachgeschoss", wohnflaecheQm: "52,25", zimmer: "2" });
  const m1 = await legeWohnungAn(a, muster.id, { bezeichnung: "Whg. 1", lage: "EG", wohnflaecheQm: "71", zimmer: "3" });
  await legeWohnungAn(a, muster.id, { bezeichnung: "Whg. 2", lage: "1. OG", wohnflaecheQm: "69,5", zimmer: "3" });

  const mvErika = await legeMietverhaeltnisAn(a, we1.id, {
    beginn: "2022-04-01",
    kaltmiete: "850",
    nebenkostenVorauszahlung: "180",
    kaution: "2.550",
    mieter: [
      { name: "Erika Mustermann", email: "erika.mustermann@example.com", telefon: "0170 1234567" },
      { name: "Max Mustermann", email: "max.mustermann@example.com" },
    ],
  });
  await legeMietverhaeltnisAn(a, we2.id, {
    beginn: "2020-09-01",
    kaltmiete: "1.040",
    nebenkostenVorauszahlung: "210",
    kaution: "3.120",
    mieter: [{ name: "Aylin Demir", email: "aylin.demir@example.com" }],
  });
  await legeMietverhaeltnisAn(a, we3.id, {
    beginn: "2018-01-01",
    ende: "2024-06-30",
    kaltmiete: "560",
    nebenkostenVorauszahlung: "120",
    mieter: [{ name: "Jonas Beispiel" }],
  });
  const mvLena = await legeMietverhaeltnisAn(a, we3.id, {
    beginn: "2025-01-01",
    kaltmiete: "640",
    nebenkostenVorauszahlung: "130",
    kaution: "1.920",
    mieter: [{ name: "Lena Probst", email: "lena.probst@example.com" }],
  });
  await legeMietverhaeltnisAn(a, m1.id, {
    beginn: "2015-03-01",
    kaltmiete: "520",
    nebenkostenVorauszahlung: "140",
    mieter: [{ name: "Peter Schmidt" }, { name: "Sabine Schmidt" }],
  });

  await legeKontaktAn(a, { wohnobjektId: linden.id, rolle: "WEG_VERWALTUNG", name: "Thomas Lang", firma: "Hausverwaltung Nordlicht GmbH", email: "t.lang@nordlicht-hv.example", telefon: "040 123 456" });
  const hausmeister = await legeKontaktAn(a, { wohnobjektId: linden.id, rolle: "HAUSMEISTER", name: "Klaus Kehr", email: "kehr@example.com", mobil: "0171 5551234", fuerMieter: true });
  await legeKontaktAn(a, { wohnobjektId: linden.id, rolle: "VERWALTUNGSBEIRAT", name: "Dr. Ingrid Sommer", bezeichnung: "Vorsitzende", email: "sommer@example.com" });
  await legeKontaktAn(a, { mietverhaeltnisId: mvErika.id, rolle: "BUERGE", name: "Gerda Mustermann", anschrift: "Musterweg 3, 22111 Hamburg" });

  const kalt = await legeZaehlerAn(a, { wohnungId: we1.id, art: "WASSER_KALT", nummer: "KW-104711", lage: "Bad" });
  const warm = await legeZaehlerAn(a, { wohnungId: we1.id, art: "WASSER_WARM", nummer: "WW-104712", lage: "Bad" });
  const strom = await legeZaehlerAn(a, { wohnungId: we1.id, art: "STROM", nummer: "1ESY1160123456", lage: "Keller, Zählerschrank" });
  const staende: [string, string, string, string][] = [
    ["2023-12-31", "58,2", "21,7", "9412"],
    ["2024-12-31", "96,8", "36,1", "11986"],
    ["2025-12-31", "134,5", "50,9", "14530"],
  ];
  for (const [datum, k, w, s] of staende) {
    await legeZaehlerstandAn(a, kalt.id, { datum, stand: k, quelle: "ABLESUNG" });
    await legeZaehlerstandAn(a, warm.id, { datum, stand: w, quelle: "ABLESUNG" });
    await legeZaehlerstandAn(a, strom.id, { datum, stand: s, quelle: "ABLESUNG" });
  }

  const erika = await db.mieter.findFirstOrThrow({ where: { mietverhaeltnisId: mvErika.id, name: "Erika Mustermann" } });
  return { hv, linden, muster, we1, we2, we3, mvErika, mvLena, erika, hausmeister, zaehler: { kalt, warm, strom } };
}

export type Bestand = Awaited<ReturnType<typeof legeBestandAn>>;
