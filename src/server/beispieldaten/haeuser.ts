// Beispieldaten, Teil Häuser (Paket „Häuser“): ein selbst genutztes Haus in einer WEG (mit Hausgeldabrechnung und
// Posten nach § 35a), ein selbstständiges vermietetes Haus und ein Stellplatz in der Tiefgarage des Lindenhofs.
// Eigenes Kennzeichen, damit auch eine Datenbank mit älteren Beispieldaten die Häuser nachträglich bekommt.
// Alle Namen und Adressen sind erfunden.

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeAbrechnungAn } from "@/server/dienste/abrechnungen";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { legeSelbstnutzungAn } from "@/server/dienste/selbstnutzungen";
import { legeHausAn, legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";
import { legeSteuerBeispieleAn } from "./steuer";

/** Name des Wohnobjekts, an dem man erkennt, dass dieser Teil schon angelegt ist. */
export const KENN_HAEUSER = "Reihenhäuser Am Anger";

export async function legeHaeuserAn(a: Akteur, jahr: number) {
  if (!(await db.wohnobjekt.findFirst({ where: { name: KENN_HAEUSER }, select: { id: true } }))) await legeHaeuserTeil(a, jahr);
  await legeSteuerBeispieleAn(a, jahr);
}

async function legeHaeuserTeil(a: Akteur, jahr: number) {
  const hv = await db.hausverwaltung.findFirst({ where: { name: "Hausverwaltung Nordlicht GmbH" }, select: { id: true } });
  const linden = await db.wohnobjekt.findFirst({ where: { name: "Lindenhof" }, select: { id: true } });

  // 1. Selbst genutztes Reihenhaus in einer WEG (mehrere Häuser einer Gemeinschaft; eins davon gehört uns).
  const anger = await legeWohnobjektAn(a, {
    name: KENN_HAEUSER,
    strasse: "Am Anger 7",
    plz: "22045",
    ort: "Hamburg",
    baujahr: "2004",
    hausverwaltungId: hv?.id ?? null,
    weg: "ja",
  });
  const haus = await legeWohnungAn(a, anger.id, {
    art: "HAUS",
    bezeichnung: "Haus 7c",
    lage: "Reihenendhaus",
    wegNummer: "3",
    miteigentumsanteil: "268/1000",
    wohnflaecheQm: "124",
    zimmer: "5",
    grundstuecksflaecheQm: "286",
  });
  await legeSelbstnutzungAn(a, haus.id, { beginn: "2021-08-01", notiz: "Eigene Wohnung der Familie" });
  await legeAbrechnungAn(a, haus.id, {
    art: "HAUSGELD",
    jahr: jahr - 1,
    status: "ERHALTEN",
    posten: [
      { bezeichnung: "Hausmeister", betrag: "410,00", umlagefaehig: true, steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteil: "410,00" },
      { bezeichnung: "Gartenpflege Gemeinschaftsfläche", betrag: "236,40", umlagefaehig: true, steuerermaessigung: "HAUSHALTSNAHE_DIENSTLEISTUNG", lohnanteil: "198,00" },
      { bezeichnung: "Wartung Heizungsanlage", betrag: "188,00", umlagefaehig: true, steuerermaessigung: "HANDWERKERLEISTUNG", lohnanteil: "122,50" },
      { bezeichnung: "Gebäudeversicherung", betrag: "312,70", umlagefaehig: true },
      { bezeichnung: "Verwaltergebühr", betrag: "396,00", umlagefaehig: false },
    ],
  });
  await legeBuchungAn(a, {
    wohnungId: haus.id,
    art: "AUSGABE",
    kategorie: "HAUSGELD",
    betrag: "1.650",
    datum: `${jahr}-01-02`,
    beschreibung: "Hausgeld erstes Halbjahr (selbst genutzt)",
    steuerrelevant: "nein",
  });

  // 2. Selbstständiges vermietetes Haus ohne WEG, in einem Schritt angelegt.
  const { wohnung: waldrand } = await legeHausAn(a, {
    name: "Haus am Waldrand",
    strasse: "Försterweg 2",
    plz: "21465",
    ort: "Reinbek",
    baujahr: "1978",
    wohnflaecheQm: "138",
    zimmer: "6",
    grundstuecksflaecheQm: "720",
  });
  const mvWald = await legeMietverhaeltnisAn(a, waldrand.id, {
    beginn: "2023-03-01",
    kaltmiete: "1.650",
    nebenkostenVorauszahlung: "260",
    kaution: "4.950",
    mieter: [{ name: "Jonas Probe", email: "jonas.probe@example.com" }, { name: "Mira Probe" }],
  });
  await legeBuchungAn(a, {
    wohnungId: waldrand.id,
    mietverhaeltnisId: mvWald.id,
    art: "EINNAHME",
    kategorie: "MIETE",
    betrag: "1.650",
    datum: `${jahr}-01-03`,
    beschreibung: `Miete ${jahr}-01`,
  });

  // 3. Stellplatz in der Tiefgarage des Lindenhofs, vermietet.
  if (linden) {
    const tg = await legeWohnungAn(a, linden.id, { art: "STELLPLATZ", bezeichnung: "TG-Stellplatz 7", lage: "Tiefgarage" });
    await legeMietverhaeltnisAn(a, tg.id, { beginn: "2024-01-01", kaltmiete: "65", mieter: [{ name: "Paul Platzhalter" }] });
  }
}
