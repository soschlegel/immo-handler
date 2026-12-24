// Spalten der Aufstellung im Schreiben (Paket „schreiben2“). Reine Funktionen.
//
// Regeln:
// 1. Immer: Kostenart, Kosten des Hauses, Verteilung, „Ihr Anteil“.
// 2. „Ihre Mietzeit“ nur, wenn die Mietzeit nicht den ganzen Abrechnungszeitraum umfasst (sonst stünde überall „ganz“).
// 3. „Wohnung im Jahr“ (Haus, Stellplatz) nur, wenn der Betrag bei mindestens einem Posten vom Anteil des Mieters abweicht oder die
//    Mietzeit geteilt ist, und nur, wenn er sich bei mindestens einem Posten von den Kosten des Hauses unterscheidet (bei einem
//    einzeln vermieteten Haus nicht); sonst stünde dieselbe Zahl zweimal da.
// 4. Umfasst der Abrechnungszeitraum genau ein Kalenderjahr, steht es im Titel („Haus gesamt 2025“); sonst heißt es „im Zeitraum“.
//    Bei einem vermieteten Haus heißt die Spalte „Kosten 2025“.
// 5. Unbekannte Beträge erscheinen als „–“.

import { euroText } from "@/lib/geld";
import { EINHEIT_ART_TEXT, istEinheitArt } from "@/lib/nutzung";
import type { AufstellungsZeile } from "./aufstellung";

export interface AufstellungsSpalte {
  titel: string;
  anteil: number;
  rechts?: boolean;
}

export interface AufstellungsTabelle {
  spalten: AufstellungsSpalte[];
  zeilen: string[][];
}

export function aufstellungsTabelle(zeilen: readonly AufstellungsZeile[], o: { art: string; teil: boolean; jahr: number | null }): AufstellungsTabelle {
  const art = istEinheitArt(o.art) ? o.art : "WOHNUNG";
  const mitEinheit = (o.teil || zeilen.some((z) => z.einheitCent !== null && z.einheitCent !== z.betragCent)) && !zeilen.every((z) => z.einheitCent !== null && z.einheitCent === z.gesamtCent);
  const cent = (c: number | null) => (c === null ? "–" : euroText(c));
  const alle: (AufstellungsSpalte & { an: boolean; wert: (z: AufstellungsZeile) => string })[] = [
    { an: true, titel: "Kostenart", anteil: 2.35, wert: (z) => z.bezeichnung },
    { an: true, titel: `${art === "HAUS" ? "Kosten" : "Haus gesamt"} ${o.jahr ?? "im Zeitraum"}`, anteil: 1.3, rechts: true, wert: (z) => cent(z.gesamtCent) },
    { an: true, titel: "Verteilung", anteil: 2.15, wert: (z) => z.verteilung || "–" },
    { an: mitEinheit, titel: `${EINHEIT_ART_TEXT[art]} im ${o.jahr === null ? "Zeitraum" : "Jahr"}`, anteil: 1.2, rechts: true, wert: (z) => cent(z.einheitCent) },
    { an: o.teil, titel: "Ihre Mietzeit", anteil: 1.55, wert: (z) => z.mietzeit || "–" },
    { an: true, titel: "Ihr Anteil", anteil: 1.15, rechts: true, wert: (z) => z.betrag },
  ];
  const da = alle.filter((s) => s.an);
  return { spalten: da.map(({ titel, anteil, rechts }) => ({ titel, anteil, rechts })), zeilen: zeilen.map((z) => da.map((s) => s.wert(z))) };
}
