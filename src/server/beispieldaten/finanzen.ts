// Beispieldaten, Teil Finanzen: Darlehen, Grundsteuer und Buchungen des laufenden Jahres für WE 1 und das Wohnobjekt.

import type { Akteur } from "@/server/access/regeln";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { legeDarlehenAn } from "@/server/dienste/darlehen";
import { legeGrundsteuerAn } from "@/server/dienste/grundsteuer";
import type { Bestand } from "./bestand";

export async function legeFinanzenAn(a: Akteur, b: Bestand, jahr: number) {
  await legeDarlehenAn(a, {
    wohnungId: b.we1.id,
    bank: "Musterbank AG",
    darlehensnummer: "DL-4471-0815",
    betrag: "180.000",
    zinssatz: "1,85",
    zinsbindungBis: "2029-05-31",
    rate: "720",
    beginn: "2019-06-01",
    restschuld: "132.450",
    restschuldStand: `${jahr}-06-30`,
  });
  for (const j of [jahr - 1, jahr]) await legeGrundsteuerAn(a, { wohnungId: b.we1.id, jahr: String(j), betrag: "312,40", aktenzeichen: "22/123/45678" });
  await legeGrundsteuerAn(a, { wohnungId: b.we2.id, jahr: String(jahr), betrag: "384,10" });
  // Paket „aufteilen“: WE 2 und WE 3 bucht die Stadtkasse in einer Lastschrift ab (Beispiel-CSV, Kassenzeichen 22/123/99001)
  await legeGrundsteuerAn(a, { wohnungId: b.we3.id, jahr: String(jahr), betrag: "186,40" });

  const monat = (m: number) => `${jahr}-${String(m).padStart(2, "0")}`;
  for (let m = 1; m <= 12; m++) {
    await legeBuchungAn(a, { wohnungId: b.we1.id, mietverhaeltnisId: b.mvErika.id, art: "EINNAHME", kategorie: "MIETE", betrag: "850", datum: `${monat(m)}-03`, beschreibung: `Miete ${monat(m)}` });
    await legeBuchungAn(a, { wohnungId: b.we1.id, art: "AUSGABE", kategorie: "HAUSGELD", betrag: "310", datum: `${monat(m)}-01`, beschreibung: "Hausgeld an Nordlicht" });
  }
  await legeBuchungAn(a, { wohnungId: b.we1.id, art: "AUSGABE", kategorie: "DARLEHENSZINSEN", betrag: "2.468,12", datum: `${jahr}-12-30`, beschreibung: "Zinsen laut Jahreskontoauszug" });
  await legeBuchungAn(a, { wohnungId: b.we1.id, art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "238,50", datum: `${jahr}-02-14`, beschreibung: "Thermostatventile Bad und Küche" });
  await legeBuchungAn(a, { wohnobjektId: b.linden.id, art: "AUSGABE", kategorie: "VERSICHERUNG", betrag: "218", datum: `${jahr}-03-01`, beschreibung: "Haus- und Grundbesitzerhaftpflicht" });
  await legeBuchungAn(a, { wohnobjektId: b.linden.id, art: "AUSGABE", kategorie: "FAHRTKOSTEN", betrag: "54", datum: `${jahr}-06-18`, beschreibung: "Fahrt zur Eigentümerversammlung" });
}
