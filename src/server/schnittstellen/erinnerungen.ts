// Art „erinnerungen“ für REST und MCP (Paket „erinnerungen“): nur lesen, nur die eigenen Hinweise der Person, der der
// Key gehört („Was steht an?“). Gelesen markieren, Einstellungen und Geräte gibt es nur in der Web-Oberfläche.
// Die Liste blättert über die gerechnete Liste (Texte entstehen beim Lesen und nur für Sichtbares; so zählt `gesamt`
// genau, was angezeigt werden kann) – Muster wie bei den Mietkonten.

import { EingabeFehler } from "@/server/access/fehler";
import { holeMeineErinnerung, listeMeineErinnerungen, type ErinnerungsAnzeige } from "@/server/dienste/erinnerungen";
import type { Art } from "./arten";
import { seiteAusListe } from "./seiten";

function ausgabe(e: ErinnerungsAnzeige) {
  return { id: e.id, anlass: e.anlass, gruppe: e.gruppe, titel: e.titel, text: e.text, ziel: e.ziel, datum: e.datum, gelesen: e.gelesen };
}

export const erinnerungen: Art = {
  name: "erinnerungen",
  einzahl: "erinnerung",
  bezeichnung:
    "Erinnerung der eigenen Person („Was steht an“: fällige Aufgaben, Kündigungstermine, Mietrückstände, Fristen, Wochenübersicht; gruppe neu, ueberfaellig, woche, spaeter)",
  filter: [{ name: "ungelesen", typ: "boolean", beschreibung: "true = nur ungelesene Hinweise." }],
  blaettern: true,
  liste: async (a, f) => {
    if (f.ungelesen !== undefined && typeof f.ungelesen !== "boolean") throw new EingabeFehler({ ungelesen: "Bitte true oder false angeben." });
    const alle = await listeMeineErinnerungen(a);
    return seiteAusListe(f, "Erinnerungen", f.ungelesen === true ? alle.filter((e) => !e.gelesen) : alle, ausgabe);
  },
  hole: async (a, id) => {
    const e = await holeMeineErinnerung(a, id);
    return { ...ausgabe(e), erledigt: e.erledigt };
  },
};
