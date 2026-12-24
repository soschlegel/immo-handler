// Beispieldaten, Teil bewegliche Wirtschaftsgüter und Anfahrten (Paket „steuer2“). Alles erfunden:
// - Lindenhof WE 1 und WE 2: je eine Einbauküche, 2.000 € über 10 Jahre, angeschafft im Oktober 2023 → 2023: 50 €,
//   2024 bis 2032: je 200 €, 2033: 150 €.
// - Lindenhof: Entfernung 23 km; im laufenden Jahr eine Anfahrt für WE 1 (13,80 €) und eine für WE 1 und WE 2 zusammen
//   (je 6,90 €).
// Eigenes Kennzeichen: Eine Datenbank mit älteren Beispieldaten bekommt den Teil nachträglich, nichts entsteht doppelt.

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeAbschreibungAn } from "@/server/dienste/abschreibungen";
import { erfasseAnfahrt } from "@/server/dienste/anfahrten";
import { mitgelieferterSatz } from "@/lib/fahrten/kilometersatz";
import { setzeKilometersatz } from "@/server/dienste/kilometersatz";

export const KENN_KUECHE = "Einbauküche (Beispiel)";

export async function legeSteuer2BeispieleAn(a: Akteur, jahr: number) {
  if (await db.abschreibung.findFirst({ where: { bezeichnung: KENN_KUECHE }, select: { id: true } })) return;
  const lindenhof = await db.wohnobjekt.findFirst({ where: { name: "Lindenhof" }, select: { wohnungen: { select: { id: true, bezeichnung: true } } } });
  const we1 = lindenhof?.wohnungen.find((w) => w.bezeichnung === "WE 1");
  const we2 = lindenhof?.wohnungen.find((w) => w.bezeichnung === "WE 2");
  if (!we1 || !we2) return;
  for (const w of [we1, we2]) {
    await legeAbschreibungAn(a, { wohnungId: w.id, art: "BEWEGLICH", bezeichnung: KENN_KUECHE, bemessung: "2.000", nutzungsdauer: "10", beginn: "2023-10-16" });
  }
  // Nach dem Jahr des mitgelieferten Satzes braucht das laufende Jahr einen eigenen
  if (mitgelieferterSatz(jahr) === null && !(await db.kilometersatzAnpassung.findUnique({ where: { jahr } }))) await setzeKilometersatz(a, { jahr: String(jahr), satz: "0,30" });
  await erfasseAnfahrt(a, we1.id, { datum: `${jahr}-02-12`, grund: "HANDWERKER", naeheres: "Therme gewartet", entfernung: "23", entfernungSpeichern: "ja" });
  await erfasseAnfahrt(a, we1.id, { datum: `${jahr}-01-08`, grund: "ZAEHLERABLESUNG", weitereEinheiten: [we2.id] });
}
