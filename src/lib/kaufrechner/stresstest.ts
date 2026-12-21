// Stresstest: feste Varianten, die je genau eine Annahme verschlechtern, mit Vorher-Werten.
//
// Regeln:
// - „Anschlusszins +2 Prozentpunkte“: Anschlusszins jedes Darlehens (null → Sollzins + 1 Punkt) + 200 bp (ohne
//   Obergrenze, höchstens 23 %). Kennzahlen: Laufzeit bis schuldenfrei (Monate, null bei „nie“/„zu-lang“), Zinsen gesamt;
//   bei Eigennutzung zusätzlich getilgt nach 20 Jahren.
// - „3 Monate Leerstand im Jahr“ (nur Vermietung): Mietausfall = 3 Monatsmieten statt des Ausfall-Satzes;
//   Überschuss vor/nach Steuern je Monat.
// - „Instandhaltung verdoppelt“ (nur Vermietung): Rücklage × 2; Überschuss vor/nach Steuern, Nettorendite.

import type { Eingaben, ObjektRahmen } from "./eingaben";
import { anschlusszinsVon, type FinanzierungLauf, rechneFinanzierung, restschuldSummeNach } from "./darlehen";
import type { Eigennutzung, Gesamtkosten, StressVariante, Vermietung } from "./typen";
import { rechneVermietung } from "./vermietung";

type Wert = StressVariante["werte"][number];

function laufzeitWert(lauf: FinanzierungLauf): number | null {
  return lauf.finanzierung.laufzeit.status === "getilgt" ? lauf.finanzierung.laufzeit.monate : null;
}

function anschlusszinsVariante(
  eingaben: Eingaben,
  beginn: string,
  basis: FinanzierungLauf,
  eigennutzung: Eigennutzung | null,
): StressVariante {
  const gestresst: Eingaben = {
    ...eingaben,
    finanzierung: {
      ...eingaben.finanzierung,
      darlehen: eingaben.finanzierung.darlehen.map((d) => ({ ...d, anschlusszinsBp: anschlusszinsVon(d) + 200 })),
    },
  };
  const lauf = rechneFinanzierung(gestresst.finanzierung, beginn);
  const werte: Wert[] = [
    { bezeichnung: "Laufzeit bis schuldenfrei", einheit: "laufzeit", wert: laufzeitWert(lauf), vorher: laufzeitWert(basis) },
    {
      bezeichnung: "Zinsen gesamt",
      einheit: "cent",
      wert: lauf.finanzierung.zinsenGesamtCent,
      vorher: basis.finanzierung.zinsenGesamtCent,
    },
  ];
  if (eigennutzung) {
    const summe = basis.finanzierung.darlehen.reduce((a, d) => a + d.betragCent, 0);
    werte.push({
      bezeichnung: "Getilgt nach 20 Jahren",
      einheit: "cent",
      wert: summe - restschuldSummeNach(lauf.laeufe, 240),
      vorher: eigennutzung.getilgt20JahreCent,
    });
  }
  return { schluessel: "anschlusszins", titel: "Anschlusszins +2 Prozentpunkte", werte };
}

export function rechneStresstest(
  eingaben: Eingaben,
  rahmen: ObjektRahmen,
  beginn: string,
  kosten: Gesamtkosten,
  basis: FinanzierungLauf,
  vermietung: Vermietung | null,
  eigennutzung: Eigennutzung | null,
): StressVariante[] {
  const varianten = [anschlusszinsVariante(eingaben, beginn, basis, eigennutzung)];
  if (!vermietung) return varianten;

  const leer = rechneVermietung(eingaben, rahmen, kosten, basis.finanzierung, { leerstandMonate: 3 }).ergebnis;
  varianten.push({
    schluessel: "leerstand",
    titel: "3 Monate Leerstand im Jahr",
    werte: [
      {
        bezeichnung: "Überschuss vor Steuern je Monat",
        einheit: "cent",
        wert: leer.ueberschussVorSteuernMonatCent,
        vorher: vermietung.ueberschussVorSteuernMonatCent,
      },
      {
        bezeichnung: "Überschuss nach Steuern je Monat",
        einheit: "cent",
        wert: leer.ueberschussNachSteuernMonatCent,
        vorher: vermietung.ueberschussNachSteuernMonatCent,
      },
    ],
  });

  const doppelt = rechneVermietung(eingaben, rahmen, kosten, basis.finanzierung, { ruecklageFaktor: 2 }).ergebnis;
  varianten.push({
    schluessel: "instandhaltung",
    titel: "Instandhaltung verdoppelt",
    werte: [
      {
        bezeichnung: "Überschuss vor Steuern je Monat",
        einheit: "cent",
        wert: doppelt.ueberschussVorSteuernMonatCent,
        vorher: vermietung.ueberschussVorSteuernMonatCent,
      },
      {
        bezeichnung: "Überschuss nach Steuern je Monat",
        einheit: "cent",
        wert: doppelt.ueberschussNachSteuernMonatCent,
        vorher: vermietung.ueberschussNachSteuernMonatCent,
      },
      { bezeichnung: "Nettorendite", einheit: "bp", wert: doppelt.nettoRenditeBp, vorher: vermietung.nettoRenditeBp },
    ],
  });
  return varianten;
}
