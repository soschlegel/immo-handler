// Beispieldaten, Teil Nebenkostenabrechnung (Paket „nebenkosten“): je ein durchgerechnetes Beispiel für die Fälle
// des Eigentümers, alle Namen und Adressen erfunden. Abrechnungsjahr = Vorjahr.
// (a) Kastanienhof (WEG): Wohnung mit Mieterwechsel zum 31.03., Wasser- und Wärmezähler mit Zwischenablesung;
//     Hausgeldabrechnung als Grundlage; Abrechnung des Vormieters versendet (Ergebnis im Mietkonto) mit Schreiben,
//     die der neuen Mieterin als Entwurf mit Grundsteuer.
// (b) Haus Birkenweg (Einfamilienhaus): Kosten aus Buchungen (Instandhaltung wird nicht vorgeschlagen).
// (c) Mehrfamilienhaus Ulmenstraße: drei Wohnungen (OG bis Ende April leer) und eine Garage; Hauskosten mit
//     Wohnfläche, Personen, Einheiten und Heizkosten laut Messdienst; Abrechnungen daraus erzeugt.
// Mehrfach aufrufbar: Gibt es den Kastanienhof schon, passiert nichts.

import { datumZuEingabe, heute } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { setzeKontoAb } from "@/server/dienste/mietkonto-altbestand";
import { erfasseMietzahlung } from "@/server/dienste/mietkonto-schreiben";
import { db } from "@/server/db";
import { holeAbrechnung, legeAbrechnungAn, setzeAbrechnungsStatus } from "@/server/dienste/abrechnungen";
import { uebernimmGrundsteuer } from "@/server/dienste/abrechnung-grundsteuer";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { legeGrundsteuerAn } from "@/server/dienste/grundsteuer";
import { erzeugeAbrechnungenAusHauskosten, legeHauskostenAn } from "@/server/dienste/hauskosten";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { erstelleNebenkostenabrechnung, holeNebenkostenStand, uebernimmKosten, uebernimmNeueVorauszahlung } from "@/server/dienste/nebenkosten";
import { erzeugeNebenkostenPdf } from "@/server/dienste/nebenkosten-pdf";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { legeZaehlerAn } from "@/server/dienste/zaehler";
import { legeZaehlerstandAn } from "@/server/dienste/zaehlerstaende";

export const KENN_NEBENKOSTEN = "Kastanienhof";

/**
 * Mietkonto realistisch: geführt ab dem Abrechnungsjahr (bzw. Mietbeginn), Warmmiete jeden Monat am 3. bezahlt bis
 * zum Mietende bzw. laufenden Monat – so rechnen die Abrechnungen gegen die tatsächlich gezahlten Vorauszahlungen.
 */
async function fuehreKonto(a: Akteur, mv: { id: string; beginn: Date; ende: Date | null }, jahr: number, warm: string) {
  const ab = mv.beginn.getTime() > Date.UTC(jahr, 0, 1) ? mv.beginn : new Date(Date.UTC(jahr, 0, 1));
  if (mv.beginn.getTime() < ab.getTime()) {
    const v = (await db.mietverhaeltnis.findUniqueOrThrow({ where: { id: mv.id }, select: { version: true } })).version;
    await setzeKontoAb(a, mv.id, v, { kontoAb: datumZuEingabe(ab) });
  }
  const bis = Math.min(mv.ende?.getTime() ?? Number.POSITIVE_INFINITY, heute().getTime());
  for (let d = new Date(Date.UTC(ab.getUTCFullYear(), ab.getUTCMonth(), 3)); d.getTime() <= bis; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 3))) {
    await erfasseMietzahlung(a, mv.id, { datum: datumZuEingabe(d), betrag: warm });
  }
}

async function zaehlerMitStaenden(a: Akteur, wohnungId: string, art: string, nummer: string, staende: [string, string, string?][]) {
  const z = await legeZaehlerAn(a, { wohnungId, art, nummer });
  for (const [datum, stand, notiz] of staende) await legeZaehlerstandAn(a, z.id, { datum, stand, quelle: "ABLESUNG", notiz: notiz ?? null });
}

export async function legeNebenkostenBeispieleAn(a: Akteur, jahr: number) {
  if (await db.wohnobjekt.findFirst({ where: { name: KENN_NEBENKOSTEN }, select: { id: true } })) return;
  const j = String(jahr);
  const hv = await db.hausverwaltung.findFirst({ where: { name: "Hausverwaltung Nordlicht GmbH" }, select: { id: true } });

  // (a) WEG mit Mieterwechsel und Zwischenablesung
  const kastanie = await legeWohnobjektAn(a, { name: KENN_NEBENKOSTEN, strasse: "Kastanienallee 12", plz: "04275", ort: "Leipzig", baujahr: "1998", weg: "ja", hausverwaltungId: hv?.id ?? null });
  const we4 = await legeWohnungAn(a, kastanie.id, { bezeichnung: "WE 4", lage: "2. OG links", wegNummer: "4", miteigentumsanteil: "85/1000", wohnflaecheQm: "72,5", zimmer: "3" });
  const alt = await legeMietverhaeltnisAn(a, we4.id, { beginn: "2022-05-01", ende: `${j}-03-31`, kaltmiete: "610", nebenkostenVorauszahlung: "150", personen: "1", mieter: [{ name: "Jonas Wechsel" }] });
  const neu = await legeMietverhaeltnisAn(a, we4.id, { beginn: `${j}-04-01`, kaltmiete: "680", nebenkostenVorauszahlung: "170", personen: "2", mieter: [{ name: "Mira Neumann" }, { name: "Tom Neumann" }] });
  await fuehreKonto(a, alt, jahr, "760");
  await fuehreKonto(a, neu, jahr, "850");
  await zaehlerMitStaenden(a, we4.id, "WASSER_KALT", "WK-4", [
    [`${jahr - 1}-12-31`, "210"],
    [`${j}-03-31`, "228,4", "Zwischenablesung beim Auszug"],
    [`${j}-12-31`, "289,9"],
  ]);
  await zaehlerMitStaenden(a, we4.id, "WAERME", "WM-4", [
    [`${jahr - 1}-12-31`, "12000"],
    [`${j}-03-31`, "15800", "Zwischenablesung beim Auszug"],
    [`${j}-12-31`, "19100"],
  ]);
  await legeGrundsteuerAn(a, { wohnungId: we4.id, jahr: j, betrag: "210" });
  await legeAbrechnungAn(a, we4.id, {
    art: "HAUSGELD",
    jahr,
    status: "ERHALTEN",
    messdienst: "Wärmemessdienst Nord",
    posten: [
      { bezeichnung: "Wasser und Abwasser", betrag: "482,40", umlagefaehig: "ja", kostenart: "2" },
      { bezeichnung: "Heizung und Warmwasser", betrag: "1180", umlagefaehig: "ja", kostenart: "6" },
      { bezeichnung: "Hausmeister", betrag: "312", umlagefaehig: "ja", kostenart: "14", steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteil: "280" },
      { bezeichnung: "Gebäudeversicherung", betrag: "198,50", umlagefaehig: "ja", kostenart: "13" },
      { bezeichnung: "Müllabfuhr", betrag: "165,30", umlagefaehig: "ja", kostenart: "8" },
      { bezeichnung: "Allgemeinstrom", betrag: "48,20", umlagefaehig: "ja", kostenart: "11" },
      { bezeichnung: "Verwaltervergütung", betrag: "360", umlagefaehig: "nein" },
      { bezeichnung: "Erhaltungsrücklage", betrag: "600", umlagefaehig: "nein" },
    ],
  });
  const na = await erstelleNebenkostenabrechnung(a, alt.id, { jahr: j });
  const nb = await erstelleNebenkostenabrechnung(a, neu.id, { jahr: j });
  for (const id of [na.id, nb.id]) await uebernimmGrundsteuer(a, id, (await holeAbrechnung(a, id)).version);
  await erzeugeNebenkostenPdf(a, na.id, { datum: `${jahr + 1}-01-15` });
  await setzeAbrechnungsStatus(a, na.id, (await holeAbrechnung(a, na.id)).version, { status: "VERSENDET" });

  // (b) Einfamilienhaus aus Buchungen
  const birke = await legeWohnobjektAn(a, { name: "Haus Birkenweg", strasse: "Birkenweg 3", plz: "01445", ort: "Radebeul", baujahr: "1965", weg: "nein" });
  const haus = await legeWohnungAn(a, birke.id, { art: "HAUS", bezeichnung: "Haus", wohnflaecheQm: "132", zimmer: "5", grundstuecksflaecheQm: "640" });
  const kern = await legeMietverhaeltnisAn(a, haus.id, { beginn: "2023-03-01", kaltmiete: "1450", nebenkostenVorauszahlung: "260", personen: "4", mieter: [{ name: "Tobias Kern" }, { name: "Nina Kern" }] });
  await fuehreKonto(a, kern, jahr, "1710");
  for (const [kategorie, betrag, datum, beschreibung] of [
    ["GRUNDSTEUER", "412", `${j}-02-15`, "Grundsteuer"],
    ["VERSICHERUNG", "389", `${j}-01-10`, "Wohngebäudeversicherung"],
    ["SONSTIGE", "286,40", `${j}-03-01`, "Müllgebühren"],
    ["SONSTIGE", "94,50", `${j}-10-02`, "Schornsteinfeger"],
    ["SONSTIGE", "618,20", `${j}-12-05`, "Wasser und Abwasser (Stadtwerke)"],
    ["INSTANDHALTUNG", "1250", `${j}-06-20`, "Dachrinne erneuert"],
  ] as const) {
    await legeBuchungAn(a, { wohnobjektId: birke.id, art: "AUSGABE", kategorie, betrag, datum, beschreibung });
  }
  const nk = await erstelleNebenkostenabrechnung(a, kern.id, { jahr: j });
  const stand = await holeNebenkostenStand(a, nk.id);
  await uebernimmKosten(a, nk.id, stand.abrechnung.version, { buchungen: stand.vorschlaege.buchungen.map((b) => ({ id: b.id, an: "on", kostenart: String(b.kostenart ?? 17) })) });
  await uebernimmNeueVorauszahlung(a, nk.id, (await holeAbrechnung(a, nk.id)).version, { gueltigAb: `${jahr + 1}-03-01` });

  // (c) Mehrparteienhaus mit Leerstand und Garage
  const ulme = await legeWohnobjektAn(a, { name: "Mehrfamilienhaus Ulmenstraße", strasse: "Ulmenstraße 8", plz: "09111", ort: "Chemnitz", baujahr: "1912", weg: "nein" });
  const eg = await legeWohnungAn(a, ulme.id, { bezeichnung: "EG", wohnflaecheQm: "78" });
  const og = await legeWohnungAn(a, ulme.id, { bezeichnung: "OG", wohnflaecheQm: "64" });
  const dg = await legeWohnungAn(a, ulme.id, { bezeichnung: "DG", wohnflaecheQm: "58" });
  const garage = await legeWohnungAn(a, ulme.id, { art: "STELLPLATZ", bezeichnung: "Garage 1" });
  const mEg = await legeMietverhaeltnisAn(a, eg.id, { beginn: "2019-07-01", kaltmiete: "640", nebenkostenVorauszahlung: "210", personen: "2", mieter: [{ name: "Hans Ulbrich" }] });
  const mOg = await legeMietverhaeltnisAn(a, og.id, { beginn: `${j}-05-01`, kaltmiete: "520", nebenkostenVorauszahlung: "160", personen: "1", mieter: [{ name: "Sara Lenz" }] });
  const mDg = await legeMietverhaeltnisAn(a, dg.id, { beginn: "2021-02-01", kaltmiete: "480", nebenkostenVorauszahlung: "190", personen: "3", mieter: [{ name: "Familie Dachs" }] });
  const mGa = await legeMietverhaeltnisAn(a, garage.id, { beginn: "2020-01-01", kaltmiete: "55", nebenkostenVorauszahlung: "5", mieter: [{ name: "Peter Garbe" }] });
  for (const [mv, warm] of [[mEg, "850"], [mOg, "680"], [mDg, "670"], [mGa, "60"]] as const) await fuehreKonto(a, mv, jahr, warm);
  const hk = await legeHauskostenAn(a, ulme.id, {
    jahr: j,
    posten: [
      { kostenart: "1", bezeichnung: "Grundsteuer", betrag: "890", umlageschluessel: "WOHNFLAECHE" },
      { kostenart: "2", bezeichnung: "Wasser und Abwasser", betrag: "1640", umlageschluessel: "PERSONEN" },
      { kostenart: "8", bezeichnung: "Müllabfuhr", betrag: "720", umlageschluessel: "EINHEITEN" },
      { kostenart: "13", bezeichnung: "Gebäudeversicherung", betrag: "960", umlageschluessel: "WOHNFLAECHE" },
      { kostenart: "11", bezeichnung: "Hausstrom", betrag: "210", umlageschluessel: "WOHNFLAECHE" },
      { kostenart: "1", bezeichnung: "Grundsteuer Garage", betrag: "36", umlageschluessel: "EINHEITEN", einheitIds: [garage.id] },
      {
        kostenart: "6",
        bezeichnung: "Heizung und Warmwasser (laut Messdienst)",
        betrag: "2740",
        umlageschluessel: "DIREKT",
        einzelbetraege: { [eg.id]: "1120", [og.id]: "640", [dg.id]: "980" },
      },
    ],
  });
  await erzeugeAbrechnungenAusHauskosten(a, hk.id);
  const og2 = await db.abrechnung.findFirstOrThrow({ where: { art: "NEBENKOSTEN", jahr, mietverhaeltnis: { wohnungId: og.id } }, select: { id: true } });
  await erzeugeNebenkostenPdf(a, og2.id, { datum: `${jahr + 1}-02-01` });
}
