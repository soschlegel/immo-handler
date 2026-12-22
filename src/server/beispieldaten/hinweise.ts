// Beispieldaten, Teil „Bitte prüfen“ (Paket „hinweise“): Am TG-Stellplatz 7 (Lindenhof) und an der Garage 1
// (Ulmenstraße) steht „Bewusst ohne Abschreibung“ mit Grund, damit der Steuer-Report zeigt, dass diese Einheiten nicht
// unter „keine Abschreibung erfasst“ erscheinen. Mehrfach aufrufbar: Ist der Haken schon gesetzt (oder hat die Einheit
// eine Reihe), geschieht nichts. Alle Namen sind erfunden.

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { setzeOhneAbschreibung } from "@/server/dienste/ohne-abschreibung";

const EINHEITEN = [
  { bezeichnung: "TG-Stellplatz 7", grund: "Stellplatz im Teileigentum, Gebäudeanteil in WE 1 enthalten" },
  { bezeichnung: "Garage 1", grund: "Fertiggarage, bereits voll abgeschrieben" },
];

export async function legeHinweisBeispieleAn(a: Akteur) {
  for (const e of EINHEITEN) {
    const w = await db.wohnung.findFirst({
      where: { bezeichnung: e.bezeichnung, art: "STELLPLATZ", ohneAbschreibung: false, abschreibungen: { none: {} }, wohnobjekt: { abschreibungen: { none: {} } } },
      select: { id: true, version: true },
    });
    if (w) await setzeOhneAbschreibung(a, w.id, w.version, { ohneAbschreibung: "ja", ohneAbschreibungGrund: e.grund });
  }
}
