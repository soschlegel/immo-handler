// Beispieldaten, Teil Anlage V (Paket „steuer“): Erhaltungsrücklage, Abschreibung, verteilter Erhaltungsaufwand.
// - Lindenhof WE 1: Hausgeld des Vorjahres (12 × 310 €); die Hausgeld-Abrechnung des Vorjahres nennt die Zuführung zur
//   Erhaltungsrücklage (780 €) und eine aus der Rücklage bezahlte Maßnahme (Anteil 1.150 €, Dachrinnen). Im laufenden
//   Jahr gibt es noch keine Abrechnung → „Bitte prüfen: Rücklagenanteil unbekannt“.
// - Lindenhof WE 2: Hausgeld des Vorjahres ohne Abrechnung → Hinweis „Rücklagenanteil unbekannt“.
// - Abschreibungsreihen an WE 1, WE 2 und am Haus am Sonnenhang (dort im Jahr ab 1.4. selbst genutzt → AfA anteilig).
// - Fenstertausch an WE 1 im Vorjahr, auf drei Jahre verteilt (§ 82b EStDV).
// Eigenes Kennzeichen: Eine Datenbank mit älteren Beispieldaten bekommt den Teil nachträglich; zweimal hintereinander
// legt nichts doppelt an. Alle Namen und Beträge sind erfunden.

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeAbschreibungAn } from "@/server/dienste/abschreibungen";
import { legeBuchungAn } from "@/server/dienste/buchungen";
import { KENN_STEUER } from "./steuer";

/** Bezeichnung der Reihe, an der man erkennt, dass dieser Teil schon angelegt ist. */
export const KENN_ANLAGE_V = "Kauf 2019 (Beispiel)";

export async function legeAnlageVBeispieleAn(a: Akteur, jahr: number) {
  if (await db.abschreibung.findFirst({ where: { bezeichnung: KENN_ANLAGE_V }, select: { id: true } })) return;
  const vorjahr = jahr - 1;
  const lindenhof = await db.wohnobjekt.findFirst({ where: { name: "Lindenhof" }, select: { wohnungen: { select: { id: true, bezeichnung: true } } } });
  const we1 = lindenhof?.wohnungen.find((w) => w.bezeichnung === "WE 1");
  const we2 = lindenhof?.wohnungen.find((w) => w.bezeichnung === "WE 2");
  if (!we1 || !we2) return;

  // Abschreibung (Gebäudeanteil laut Kaufvertrag; Baujahr vor 2023 → 2 %)
  await legeAbschreibungAn(a, { wohnungId: we1.id, bezeichnung: KENN_ANLAGE_V, bemessung: "196.000", satz: "2", beginn: "2019-05-01", notiz: "Gebäudeanteil 80 % von Kaufpreis und Nebenkosten" });
  await legeAbschreibungAn(a, { wohnungId: we2.id, bezeichnung: "Kauf 2016 (Beispiel)", bemessung: "171.500", satz: "2", beginn: "2016-09-01" });
  const sonnenhang = await db.wohnung.findFirst({ where: { wohnobjekt: { name: KENN_STEUER } }, select: { id: true } });
  if (sonnenhang) {
    await legeAbschreibungAn(a, { wohnungId: sonnenhang.id, bezeichnung: "Kauf 2018 (Beispiel)", bemessung: "312.000", satz: "2", beginn: "2018-02-01" });
  }

  // Hausgeld des Vorjahres an beiden Einheiten
  for (let m = 1; m <= 12; m++) {
    const datum = `${vorjahr}-${String(m).padStart(2, "0")}-01`;
    await legeBuchungAn(a, { wohnungId: we1.id, art: "AUSGABE", kategorie: "HAUSGELD", betrag: "310", datum, beschreibung: "Hausgeld an Nordlicht" });
    await legeBuchungAn(a, { wohnungId: we2.id, art: "AUSGABE", kategorie: "HAUSGELD", betrag: "290", datum, beschreibung: "Hausgeld an Nordlicht" });
  }
  // Rücklage laut Hausgeld-Abrechnung des Vorjahres (nur die drei Felder; Posten und Beträge bleiben)
  await db.abrechnung.updateMany({
    where: { wohnungId: we1.id, art: "HAUSGELD", jahr: vorjahr },
    data: { ruecklageZufuehrungCent: 78_000, ruecklageEntnahmeCent: 115_000, ruecklageStandCent: 984_000, version: { increment: 1 } },
  });

  // Größerer Erhaltungsaufwand, auf drei Jahre verteilt
  await legeBuchungAn(a, {
    wohnungId: we1.id,
    art: "AUSGABE",
    kategorie: "INSTANDHALTUNG",
    betrag: "7.800",
    datum: `${vorjahr}-09-15`,
    beschreibung: "Fenstertausch Wohnzimmer und Küche (Glaserei Nordwind)",
    verteilungJahre: "3",
  });
}
