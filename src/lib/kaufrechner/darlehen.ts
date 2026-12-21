// Tilgungsrechnung eines Darlehens Monat für Monat und die Summe über alle Darlehen.
//
// Regeln:
// - Monatszins = Restschuld × Satz / 120 000 (bp p. a. / 12), auf den Cent gerundet; nominal, kein Effektivzins.
// - Regelmäßige Rate: „tilgung“ → Betrag × (Sollzins + anf. Tilgung) / 120 000; „rate“ → feste Monatsrate.
// - Monate 1 … tilgungsfreiMonate: nur Zinsen (Anlaufrate = Zins des ersten Monats). Danach
//   Zahlung = min(Rate, Restschuld + Zins), Tilgung = Zahlung − Zins.
// - Sondertilgung am Ende jedes Darlehensjahres (Monat 12, 24, …), höchstens die Restschuld, nur während der
//   Zinsbindung (Monat ≤ Zinsbindung × 12). Restschuld Ende Zinsbindung = nach Monat Zinsbindung × 12 (nach
//   Sondertilgung).
// - Nach der Zinsbindung: Anschlusszins (null → Sollzins + 100 bp), gleiche Rate fortgeschrieben.
// - Tilgung ≤ 0 (Rate deckt den Zins nicht): nach der Zinsbindung endgültig „nie“; während der Zinsbindung „nie“,
//   wenn es keine Sondertilgung gibt und die Rate auch den Anschlusszins auf die heutige Restschuld nicht übersteigt.
//   Ein ungedeckter Zins erhöht die Restschuld (negative Tilgung). Bei „nie“ läuft die Rechnung nur noch bis zum
//   Ende der Zinsbindung + 30 Jahre (Horizont für Tabelle und Zinsen), nie endlos.
// - Obergrenze `MAX_MONATE`: danach Restschuld > 0 → „zu-lang“ (Zinsen gesamt über alle 1200 Monate).
// - Jahreszeilen bis zur Tilgung; bei „nie“/„zu-lang“ höchstens bis Ende der Zinsbindung + 30 Jahre.
// - Betrag 0: „getilgt“ nach 0 Monaten, keine Jahreszeilen, Rate 0.

import type { DarlehenEingabe, FinanzierungEingabe } from "./eingaben";
import { anteil, MAX_MONATE, monatPlus, rundeDiv } from "./rechnen";
import type { DarlehenErgebnis, Finanzierung, LaufzeitStatus, PlanJahr } from "./typen";

/** Jahre nach dem Ende der Zinsbindung, bis zu denen „nie“/„zu-lang“ gerechnet bzw. tabelliert wird. */
export const HORIZONT_NACH_ZINSBINDUNG_JAHRE = 30;

export interface DarlehenLauf {
  ergebnis: DarlehenErgebnis;
  /** Restschuld nach Monat m (Index 0 = Betrag); jenseits des Endes gilt der letzte Wert. */
  restNach: number[];
}

/** Restschuld nach Monat m (nach Sondertilgung). */
export function restschuldNach(lauf: DarlehenLauf, monat: number): number {
  const index = Math.min(Math.max(monat, 0), lauf.restNach.length - 1);
  return lauf.restNach[index] ?? 0;
}

export function anschlusszinsVon(d: DarlehenEingabe): number {
  return d.anschlusszinsBp ?? d.sollzinsBp + 100;
}

function kalenderjahr(beginn: string, jahr: number): number {
  return Number(monatPlus(beginn, jahr * 12).slice(0, 4));
}

export function rechneDarlehen(d: DarlehenEingabe, index: number, beginn: string): DarlehenLauf {
  const betrag = d.betragCent;
  const soll = d.sollzinsBp;
  const anschluss = anschlusszinsVon(d);
  const rate = d.tilgungsart === "tilgung" ? anteil(betrag, soll + d.anfTilgungBp, 120_000) : d.rateCent;
  const zinsbindungMonate = d.zinsbindungJahre * 12;
  const horizont = Math.min(MAX_MONATE, zinsbindungMonate + HORIZONT_NACH_ZINSBINDUNG_JAHRE * 12);

  let rest = betrag;
  const restNach = [betrag];
  const jahre: PlanJahr[] = [];
  let zinsenGesamt = 0;
  let nie = false;
  let monat = 0;

  while (rest > 0 && monat < (nie ? horizont : MAX_MONATE)) {
    monat += 1;
    const satz = monat <= zinsbindungMonate ? soll : anschluss;
    const zins = anteil(rest, satz, 120_000);
    let tilgung = 0;
    if (monat > d.tilgungsfreiMonate) {
      const zahlung = Math.min(rate, rest + zins);
      tilgung = zahlung - zins;
      if (tilgung <= 0 && !nie) {
        if (monat > zinsbindungMonate) nie = true;
        else if (d.sondertilgungJahrCent === 0 && rate <= anteil(rest, anschluss, 120_000)) nie = true;
      }
    }
    rest -= tilgung;
    let sonder = 0;
    if (monat % 12 === 0 && monat <= zinsbindungMonate) {
      sonder = Math.min(d.sondertilgungJahrCent, rest);
      rest -= sonder;
    }
    zinsenGesamt += zins;
    restNach.push(rest);

    const jahrNr = Math.ceil(monat / 12);
    let zeile = jahre[jahre.length - 1];
    if (!zeile || zeile.jahr !== jahrNr) {
      zeile = {
        jahr: jahrNr,
        kalenderjahr: kalenderjahr(beginn, jahrNr),
        zinsenCent: 0,
        tilgungCent: 0,
        sondertilgungCent: 0,
        rateCent: 0,
        restschuldCent: 0,
      };
      jahre.push(zeile);
    }
    zeile.zinsenCent += zins;
    zeile.tilgungCent += tilgung;
    zeile.sondertilgungCent += sonder;
    zeile.rateCent += zins + tilgung;
    zeile.restschuldCent = rest;
  }

  const status: LaufzeitStatus = rest === 0 ? "getilgt" : nie ? "nie" : "zu-lang";
  const jahreSichtbar = status === "getilgt" ? jahre : jahre.slice(0, Math.ceil(horizont / 12));
  const lauf: DarlehenLauf = {
    restNach,
    ergebnis: {
      index,
      name: d.name,
      betragCent: betrag,
      rateCent: betrag === 0 ? 0 : rate,
      anlaufRateCent: d.tilgungsfreiMonate > 0 ? anteil(betrag, soll, 120_000) : 0,
      anschlusszinsBp: anschluss,
      restschuldZinsbindungCent: 0,
      zinsbindungEnde: monatPlus(beginn, zinsbindungMonate),
      laufzeit:
        status === "getilgt"
          ? { status, monate: monat, ende: monatPlus(beginn, monat) }
          : { status, monate: null, ende: null },
      zinsenGesamtCent: zinsenGesamt,
      jahre: jahreSichtbar,
    },
  };
  lauf.ergebnis.restschuldZinsbindungCent = restschuldNach(lauf, zinsbindungMonate);
  return lauf;
}

/** Rangfolge für die Gesamtlaufzeit: „nie“ vor „zu-lang“ vor „getilgt“. */
const RANG: Record<LaufzeitStatus, number> = { getilgt: 0, "zu-lang": 1, nie: 2 };

export interface FinanzierungLauf {
  finanzierung: Finanzierung;
  laeufe: DarlehenLauf[];
}

export function rechneFinanzierung(eingabe: FinanzierungEingabe, beginn: string): FinanzierungLauf {
  const laeufe = eingabe.darlehen.map((d, i) => rechneDarlehen(d, i, beginn));
  const ergebnisse = laeufe.map((l) => l.ergebnis);

  // Summe je Planjahr. Ein getilgtes Darlehen trägt nach seinem Ende 0 bei; ein nicht getilgtes, dessen Tabelle am
  // Horizont endet, trägt danach seine letzte Restschuld bei (sonst fiele die Summe scheinbar).
  const laenge = ergebnisse.reduce((a, e) => Math.max(a, e.jahre.length), 0);
  const jahre: PlanJahr[] = [];
  for (let i = 0; i < laenge; i++) {
    const summe: PlanJahr = {
      jahr: i + 1,
      kalenderjahr: kalenderjahr(beginn, i + 1),
      zinsenCent: 0,
      tilgungCent: 0,
      sondertilgungCent: 0,
      rateCent: 0,
      restschuldCent: 0,
    };
    for (const e of ergebnisse) {
      const z = e.jahre[i];
      if (z) {
        summe.zinsenCent += z.zinsenCent;
        summe.tilgungCent += z.tilgungCent;
        summe.sondertilgungCent += z.sondertilgungCent;
        summe.rateCent += z.rateCent;
        summe.restschuldCent += z.restschuldCent;
      } else if (e.laufzeit.status !== "getilgt") {
        summe.restschuldCent += e.jahre[e.jahre.length - 1]?.restschuldCent ?? e.betragCent;
      }
    }
    jahre.push(summe);
  }

  let laufzeit: Finanzierung["laufzeit"] = { status: "getilgt", monate: 0, ende: beginn };
  for (const e of ergebnisse) {
    const l = e.laufzeit;
    if (RANG[l.status] > RANG[laufzeit.status]) laufzeit = l;
    else if (l.status === "getilgt" && laufzeit.status === "getilgt" && (l.monate ?? 0) > (laufzeit.monate ?? 0)) {
      laufzeit = l;
    }
  }

  const zinsenJahr1 = ergebnisse.reduce((a, e) => a + (e.jahre[0]?.zinsenCent ?? 0), 0);
  const tilgungJahr1 = ergebnisse.reduce((a, e) => a + (e.jahre[0]?.tilgungCent ?? 0), 0);
  return {
    laeufe,
    finanzierung: {
      darlehen: ergebnisse,
      rateGesamtCent: ergebnisse.reduce((a, e) => a + e.rateCent, 0),
      rateJahr1MonatCent: rundeDiv(zinsenJahr1 + tilgungJahr1, 12),
      zinsenJahr1Cent: zinsenJahr1,
      tilgungJahr1Cent: tilgungJahr1,
      laufzeit: { ...laufzeit },
      zinsenGesamtCent: ergebnisse.reduce((a, e) => a + e.zinsenGesamtCent, 0),
      jahre,
      beginn,
    },
  };
}

/** Summe der Restschulden aller Darlehen nach Monat m. */
export function restschuldSummeNach(laeufe: DarlehenLauf[], monat: number): number {
  return laeufe.reduce((a, l) => a + restschuldNach(l, monat), 0);
}
