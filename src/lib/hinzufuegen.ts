// „Hinzufügen“ in der Leiste am Handy (Paket „suche“): die häufigsten Dinge, als Auswahl aus den Funktionen der Suche. Was einen Ort
// braucht, öffnet die Suche mit der Funktion; dort wählt man die Einheit bzw. den Mieter. Reine Funktionen.

import { darfFunktion, SUCH_FUNKTIONEN, type FunktionsSicht } from "./such-funktionen";

export interface Hinzufuegen {
  id: HinzufuegenId;
  titel: string;
  text: string;
  /** Seite mit offenem Formular; null = erst den Ort über die Suche wählen */
  href: string | null;
}

const EINTRAEGE = [
  // Ein Eintrag je Zeile; die Id gehört zu SUCH_FUNKTIONEN (Ziel und Rechte stehen nur dort).
  { id: "beleg", titel: "Beleg oder Dokument", text: "fotografieren oder hochladen, landet im Eingang" },
  { id: "mietzahlung", titel: "Mietzahlung", text: "zuerst den Mieter wählen, dann Datum und Betrag" },
  { id: "aufgabe", titel: "Aufgabe", text: "mit Fälligkeit und Ort" },
  { id: "schaden", titel: "Schaden", text: "Mangel oder Reparatur" },
  { id: "zaehlerstand", titel: "Zählerstand", text: "zuerst die Einheit wählen" },
  { id: "anfahrt", titel: "Anfahrt", text: "Fahrt zur Einheit, zuerst die Einheit wählen" },
] as const;
export type HinzufuegenId = (typeof EINTRAEGE)[number]["id"];

/** Was die Person hinzufügen darf; leer = kein „Hinzufügen“ in der Leiste. */
export function hinzufuegenFuer(sicht: FunktionsSicht): (Hinzufuegen & { suchtext: string })[] {
  return EINTRAEGE.flatMap((e) => {
    const f = SUCH_FUNKTIONEN.find((x) => x.id === e.id);
    return f && darfFunktion(f, sicht) ? [{ ...e, href: f.braucht === undefined ? f.href : null, suchtext: `${f.titel} ` }] : [];
  });
}
