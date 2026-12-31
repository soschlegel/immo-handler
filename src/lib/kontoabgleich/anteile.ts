// Anteile einer Verknüpfung Kontoumsatz–Buchung (Paket „abgleich“). Reine Funktionen, Geld in ganzen Cent, immer positiv.
//
// Regeln:
// 1. Rest einer Buchung = Betrag − Summe der Anteile aller verknüpften Umsätze, nie unter 0 (wird eine Buchung nach dem
//    Verknüpfen verkleinert, ist sie ausgeschöpft). Solange ein Rest bleibt, gilt die Buchung als „vorhanden“.
//    Beispiel: Jahresbuchung Grundsteuer 73,00 €, drei Raten zu 18,25 € verknüpft → Rest 18,25 €.
// 2. Die Anteile eines Umsatzes ergeben zusammen genau seinen Betrag, jeder höchstens den Rest seiner Buchung.
// 3. Vorschlag der Anteile (`verteileAnteile`):
//    a) Ergeben die Reste zusammen den Betrag, wird jede Buchung ganz angerechnet (Miete 430,00 € + Vorauszahlung
//       180,00 € ← Umsatz 610,00 €; ebenso die letzte Rate des Jahres – sie gleicht Rundungen aus).
//    b) Sonst zuerst, was der Umsatz selbst nennt (`vorgabenAus`): Darlehensrate Zins und Tilgung – eine kleine Buchung
//       „Sonstiges“ (z. B. Kontoauszugspreis) wird ganz angerechnet und vom Zins abgezogen, weil Banken „Zins/Entg.“
//       zusammen nennen –, Hausgeld und Rücklage, Miete und Nachzahlung, die Zeilen einer Aufteilung.
//    c) Was dann noch fehlt, im Verhältnis der übrigen Reste. Beispiel: Rate 775,00 € ohne Angabe von Zins und Tilgung,
//       Jahresbuchungen Zins 3.100,00 € und Tilgung 6.200,00 € → 258,33 € + 516,67 €.
//    Reicht der Rest aller Buchungen nicht, bleibt `ungedecktCent` übrig (nie stillschweigend).

import { verteile } from "./aufteilung";
import type { Vorschlag } from "./typen";

export interface AnteilBuchung {
  id: string;
  kategorie: string;
  restCent: number;
  beschreibung?: string | null;
}

export interface Anteil {
  buchungId: string;
  cent: number;
}

/** Was der Umsatz selbst nennt: dieser Betrag gehört zu diesen Buchungen. */
export interface AnteilVorgabe {
  buchungIds: string[];
  cent: number;
}

export interface Verteilung {
  anteile: Anteil[];
  /** Teil des Umsatzes, für den kein Rest da ist (0 = ganz gedeckt) */
  ungedecktCent: number;
}

/** Regel 1. */
export const restVon = (betragCent: number, verknuepftCent: number) => Math.max(0, betragCent - verknuepftCent);

const RUECKLAGE = /r(?:ü|ue)cklage|zuf(?:ü|ue)hrung/i;
/** Nennt die Beschreibung die Zuführung zur Rücklage (eigene Buchung neben dem Hausgeld)? */
export const nenntRuecklage = (text: string | null | undefined) => !!text && RUECKLAGE.test(text);

/** Regel 3b: Vorgaben aus dem Vorschlag für die gewählten Buchungen. */
export function vorgabenAus(v: Vorschlag, buchungen: readonly AnteilBuchung[]): AnteilVorgabe[] {
  const z = v.ziel;
  const ids = (f: (b: AnteilBuchung) => boolean) => buchungen.filter(f).map((b) => b.id);
  if (v.art === "DARLEHEN" && z.zinsCent !== undefined && z.tilgungCent !== undefined) {
    const entgelt = buchungen.filter((b) => b.kategorie !== "DARLEHENSZINSEN" && b.kategorie !== "TILGUNG");
    const entgeltCent = Math.min(z.zinsCent, entgelt.reduce((s, b) => s + b.restCent, 0));
    return [
      { buchungIds: entgelt.map((b) => b.id), cent: entgeltCent },
      { buchungIds: ids((b) => b.kategorie === "DARLEHENSZINSEN"), cent: z.zinsCent - entgeltCent },
      { buchungIds: ids((b) => b.kategorie === "TILGUNG"), cent: z.tilgungCent },
    ];
  }
  if (v.art === "HAUSGELD" && z.hausgeldCent !== undefined && z.ruecklageCent) {
    const r = ids((b) => nenntRuecklage(b.beschreibung));
    // nur, wenn die Rücklage eine eigene Buchung hat; sonst steckt sie im Hausgeld
    if (r.length > 0 && r.length < buchungen.length) {
      return [
        { buchungIds: r, cent: z.ruecklageCent },
        { buchungIds: ids((b) => !nenntRuecklage(b.beschreibung)), cent: z.hausgeldCent },
      ];
    }
  }
  if (v.art === "MIETE_MIT_NACHZAHLUNG" && z.mieteCent !== undefined && z.nachzahlungCent !== undefined) {
    return [
      { buchungIds: ids((b) => b.kategorie === "NEBENKOSTEN_ABRECHNUNG"), cent: z.nachzahlungCent },
      { buchungIds: ids((b) => b.kategorie !== "NEBENKOSTEN_ABRECHNUNG"), cent: z.mieteCent },
    ];
  }
  if (v.art === "AUFTEILUNG" && v.aufteilung?.zeilen) {
    const da = new Set(buchungen.map((b) => b.id));
    return v.aufteilung.zeilen.map((x) => ({ buchungIds: (x.vorhandene ?? []).filter((id) => da.has(id)), cent: x.betragCent }));
  }
  return [];
}

/** Regel 3: Betrag (positiv) auf die Buchungen verteilen; Buchungen ohne Anteil fehlen im Ergebnis. */
export function verteileAnteile(betragCent: number, buchungen: readonly AnteilBuchung[], vorgaben: readonly AnteilVorgabe[] = []): Verteilung {
  const cent = new Map(buchungen.map((b) => [b.id, 0]));
  const rest = (b: AnteilBuchung) => Math.max(0, b.restCent) - cent.get(b.id)!;
  let offen = betragCent;
  /** Höchstens die Reste; die größte Nachkommastelle zuerst (`verteile`). */
  const anrechnen = (liste: AnteilBuchung[], wunsch: number) => {
    const reste = liste.map(rest);
    const summe = Math.min(wunsch, offen, reste.reduce((s, r) => s + r, 0));
    if (summe <= 0) return;
    verteile(summe, reste).forEach((c, i) => cent.set(liste[i].id, cent.get(liste[i].id)! + c));
    offen -= summe;
  };
  if (buchungen.reduce((s, b) => s + Math.max(0, b.restCent), 0) > betragCent) {
    for (const v of vorgaben) anrechnen(buchungen.filter((b) => v.buchungIds.includes(b.id)), v.cent);
  }
  anrechnen([...buchungen], offen);
  return { anteile: buchungen.map((b) => ({ buchungId: b.id, cent: cent.get(b.id)! })).filter((a) => a.cent > 0), ungedecktCent: offen };
}

/** Vorschlag der Anteile für die vorhandenen Buchungen eines Vorschlags (Prüfliste). */
export function anteilVorschlag(betragCent: number, v: Vorschlag, vorhandene: readonly AnteilBuchung[]): Verteilung {
  return verteileAnteile(Math.abs(betragCent), vorhandene, vorgabenAus(v, vorhandene));
}
