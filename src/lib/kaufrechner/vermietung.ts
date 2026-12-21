// Kennzahlen bei Vermietung für das erste volle Jahr (Monate 1–12 ab Beginn der Finanzierung).
//
// Regeln (alle Beträge ganze Cent, jede Multiplikation mit einem Satz sofort gerundet):
// - Jahresmiete Soll = Kaltmiete × 12; Mietausfall = Jahresmiete × Ausfall-Satz (Stresstest Leerstand: n Monate
//   Kaltmiete statt Satz); nicht umlagefähig = Monatswert × 12.
// - Rücklage/Jahr = (Satz je m² + Zuschlag aus mittelfristigen Maßnahmen, Paket „kauf3“, `sanierung.ts`) × Wohnfläche
//   (Hundertstel m² / 100, gerundet); ohne Fläche 0 (`ruecklageOhneFlaeche`).
// - Kaufpreisfaktor = Kaufpreis × 100 / Jahresmiete (Hundertstel); Brutto = Jahresmiete / Kaufpreis;
//   Netto = Reinertrag / Gesamtkosten mit Reinertrag = Jahresmiete − Ausfall − nicht umlagefähig − Rücklage.
// - Überschuss vor Steuern (Jahr) = Reinertrag − Zinsen Jahr 1 − Tilgung Jahr 1 (ohne Sondertilgung, freiwillig).
// - AfA: Satz aus dem Szenario oder Vorgabe aus dem Baujahr. Bemessung = (Kaufpreis + Nebenkosten) × (1 − Bodenanteil),
//   dazu die Anfangsinvestition, wenn die Ausgaben der ersten drei Jahre netto 15 % der Anschaffungskosten des Gebäudes
//   übersteigen (anschaffungsnah, § 6 Abs. 1 Nr. 1a EStG; Regeln in `anschaffungsnah.ts`, seit Paket „kauf3“ mit
//   Nebenkosten in der Basis und netto). Sonst Erhaltungsaufwand im Jahr der Zahlung.
// - Steuerergebnis Jahr 1 = Jahresmiete − Ausfall − Zinsen Jahr 1 − AfA − nicht umlagefähig (Rücklage erst bei
//   Verwendung abziehbar) − Anfangsinvestition als Erhaltungsaufwand (nur unter der Grenze und mit der Option „im
//   ersten Jahr abziehen“). Steuerwirkung = −Ergebnis × Grenzsteuersatz (positiv = Ersparnis).
// - Überschuss nach Steuern (Jahr) = vor Steuern + Steuerwirkung. Gerundet auf den Monat (/12) wird erst am Ende,
//   damit die Umkehrfragen genau dieselbe Größe treffen.
// - EK-Rendite = (Überschuss nach Steuern im Jahr + Tilgung Jahr 1) / EK; ohne EK null.
// - Steigerung wirkt erst ab Jahr 2 und betrifft diese Werte nicht.

import type { Eingaben, ObjektRahmen } from "./eingaben";
import { afaVorgabeBp } from "./afa";
import { rechneAnschaffungsnah } from "./anschaffungsnah";
import { anteil, bpVon, rundeDiv, verhaeltnisBp } from "./rechnen";
import { ruecklageZuschlagQmJahrCent } from "./sanierung";
import type { Finanzierung, Gesamtkosten, Vermietung } from "./typen";

/** Abweichungen für den Stresstest. */
export interface VermietungAnpassung {
  /** Leerstand in Monaten je Jahr statt des Mietausfall-Satzes */
  leerstandMonate?: number;
  /** Faktor für die Instandhaltungsrücklage */
  ruecklageFaktor?: number;
}

export interface VermietungLauf {
  ergebnis: Vermietung;
  ueberschussVorSteuernJahrCent: number;
  ueberschussNachSteuernJahrCent: number;
}

export function rechneVermietung(
  eingaben: Eingaben,
  rahmen: ObjektRahmen,
  kosten: Gesamtkosten,
  finanzierung: Finanzierung,
  anpassung: VermietungAnpassung = {},
): VermietungLauf {
  const v = eingaben.vermietung;
  const kaufpreis = kosten.kaufpreisCent;
  const jahresmiete = v.kaltmieteMonatCent * 12;
  const ausfall =
    anpassung.leerstandMonate === undefined
      ? bpVon(jahresmiete, v.mietausfallBp)
      : v.kaltmieteMonatCent * anpassung.leerstandMonate;
  const nichtUmlagefaehig = v.nichtUmlagefaehigMonatCent * 12;
  const flaeche = rahmen.wohnflaecheHundertstelQm;
  const ohneFlaeche = flaeche === null || flaeche <= 0;
  const zuschlagQm = ruecklageZuschlagQmJahrCent(eingaben, flaeche);
  const ruecklage = ohneFlaeche ? 0 : anteil(v.ruecklageQmJahrCent + zuschlagQm, flaeche, 100) * (anpassung.ruecklageFaktor ?? 1);

  const reinertrag = jahresmiete - ausfall - nichtUmlagefaehig - ruecklage;
  const vorSteuern = reinertrag - finanzierung.zinsenJahr1Cent - finanzierung.tilgungJahr1Cent;

  const afaVorgabe = v.afaBp === null;
  const afaBp = v.afaBp ?? afaVorgabeBp(rahmen.baujahr);
  const gebaeudeBp = 10_000 - eingaben.kauf.bodenanteilBp;
  const grenze = rechneAnschaffungsnah(eingaben, kosten);
  const anschaffungsnah = grenze.ueberschritten && kosten.investitionCent > 0;
  const bemessung =
    bpVon(kaufpreis + kosten.nebenkosten.summeCent, gebaeudeBp) + (anschaffungsnah ? kosten.investitionCent : 0);
  const afaJahr = bpVon(bemessung, afaBp);
  const erhaltung = !grenze.ueberschritten && eingaben.sanierung.erhaltungImErstenJahr ? kosten.investitionCent : 0;

  const steuerErgebnis = jahresmiete - ausfall - finanzierung.zinsenJahr1Cent - afaJahr - nichtUmlagefaehig - erhaltung;
  const steuerwirkung = 0 - bpVon(steuerErgebnis, v.grenzsteuersatzBp);
  const nachSteuern = vorSteuern + steuerwirkung;
  const ek = kosten.eigenkapitalCent;

  return {
    ueberschussVorSteuernJahrCent: vorSteuern,
    ueberschussNachSteuernJahrCent: nachSteuern,
    ergebnis: {
      jahresmieteSollCent: jahresmiete,
      kaufpreisfaktorHundertstel: jahresmiete > 0 ? anteil(kaufpreis, 100, jahresmiete) : null,
      bruttoRenditeBp: verhaeltnisBp(jahresmiete, kaufpreis),
      nettoRenditeBp: verhaeltnisBp(reinertrag, kosten.gesamtCent),
      mietausfallJahrCent: ausfall,
      nichtUmlagefaehigJahrCent: nichtUmlagefaehig,
      ruecklageJahrCent: ruecklage,
      ruecklageOhneFlaeche: ohneFlaeche,
      ueberschussVorSteuernMonatCent: rundeDiv(vorSteuern, 12),
      afaBp,
      afaVorgabe,
      afaBemessungCent: bemessung,
      afaJahrCent: afaJahr,
      investitionAnschaffungsnah: anschaffungsnah,
      erhaltungJahr1Cent: erhaltung,
      ruecklageZuschlagQmJahrCent: zuschlagQm,
      steuerErgebnisJahr1Cent: steuerErgebnis,
      steuerwirkungJahrCent: steuerwirkung,
      ueberschussNachSteuernMonatCent: rundeDiv(nachSteuern, 12),
      eigenkapitalRenditeBp: ek > 0 ? anteil(nachSteuern + finanzierung.tilgungJahr1Cent, 10_000, ek) : null,
    },
  };
}
