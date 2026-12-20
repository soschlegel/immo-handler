// Beispieldaten, Teil steuer (Paket „steuer“): § 35a an Buchungen und Buchungen am selbstständigen Haus.
// - PV-Anlage am selbst genutzten Reihenhaus 7c (Buchung an der Einheit, Handwerkerleistung mit Lohnanteil).
// - Selbstständiges Haus „Haus am Sonnenhang“ ohne WEG: bis 31.3. vermietet, ab 1.4. selbst genutzt; Versicherung
//   am Objekt zählt im Steuer-Report anteilig, die PV-Montage am Objekt erscheint im Teil „Selbst genutzt“.
// Eigenes Kennzeichen, damit eine Datenbank mit älteren Beispieldaten diesen Teil nachträglich bekommt.
// Alle Namen und Adressen sind erfunden.

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { legeSelbstnutzungAn } from "@/server/dienste/selbstnutzungen";
import { legeHausAn } from "@/server/dienste/wohnobjekte";

/** Name des Wohnobjekts, an dem man erkennt, dass dieser Teil schon angelegt ist. */
export const KENN_STEUER = "Haus am Sonnenhang";

export async function legeSteuerBeispieleAn(a: Akteur, jahr: number) {
  if (await db.wohnobjekt.findFirst({ where: { name: KENN_STEUER }, select: { id: true } })) return;

  // 1. PV-Anlage am selbst genutzten Reihenhaus (Teil „Häuser“)
  const reihenhaus = await db.wohnung.findFirst({ where: { bezeichnung: "Haus 7c", wohnobjekt: { name: "Reihenhäuser Am Anger" } }, select: { id: true } });
  if (reihenhaus) {
    await legeBuchungAn(a, {
      wohnungId: reihenhaus.id,
      art: "AUSGABE",
      kategorie: "INSTANDHALTUNG",
      betrag: "14.800",
      datum: `${jahr}-05-20`,
      beschreibung: "PV-Anlage 9,8 kWp: Montage und Anschluss (Solartechnik Elbblick)",
      steuerrelevant: "nein",
      steuerermaessigung: "HANDWERKERLEISTUNG",
      lohnanteil: "3.200",
    });
  }

  // 2. Selbstständiges Haus ohne WEG mit Nutzungswechsel im Jahr
  const { wohnobjekt, wohnung } = await legeHausAn(a, {
    name: KENN_STEUER,
    strasse: "Am Sonnenhang 12",
    plz: "21509",
    ort: "Glinde",
    baujahr: "1995",
    wohnflaecheQm: "142",
    zimmer: "5",
    grundstuecksflaecheQm: "610",
  });
  await legeMietverhaeltnisAn(a, wohnung.id, {
    beginn: "2019-04-01",
    ende: `${jahr}-03-31`,
    kaltmiete: "1.480",
    nebenkostenVorauszahlung: "240",
    mieter: [{ name: "Lea Beispiel" }],
  });
  await legeSelbstnutzungAn(a, wohnung.id, { beginn: `${jahr}-04-01`, notiz: "Eigene Nutzung nach Auszug der Mieterin" });
  await legeBuchungAn(a, {
    wohnobjektId: wohnobjekt.id,
    art: "AUSGABE",
    kategorie: "VERSICHERUNG",
    betrag: "730",
    datum: `${jahr}-01-15`,
    beschreibung: "Wohngebäudeversicherung",
  });
  await legeBuchungAn(a, {
    wohnobjektId: wohnobjekt.id,
    art: "AUSGABE",
    kategorie: "INSTANDHALTUNG",
    betrag: "11.250",
    datum: `${jahr}-07-08`,
    beschreibung: "PV-Anlage 7,2 kWp mit Speicher: Montage (Solartechnik Elbblick)",
    steuerrelevant: "nein",
    steuerermaessigung: "HANDWERKERLEISTUNG",
    lohnanteil: "2.450",
  });
}
