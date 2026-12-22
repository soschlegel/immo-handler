// Umkehrfragen bei Vermietung: nötige Miete und höchster Kaufpreis.
//
// Regeln:
// - Keine eigene Formel: Jede Frage sucht per Bisektion über ganze Cent mit der Vorwärtsrechnung
//   (`rechneVermietung`, ggf. mit `rechneKosten`/`rechneFinanzierung`). Ziel ist der auf den Monat gerundete
//   Überschuss (nach bzw. vor Steuern) ≥ 0 – genau die Größe, die das Ergebnis anzeigt.
// - Die Bisektion hält stets f(unten) und f(oben) mit verschiedenem Vorzeichen; das Ergebnis erfüllt darum die
//   Bedingung am gefundenen Wert und verfehlt sie einen Cent daneben – auch wenn f nicht überall monoton ist.
// - Nötige Miete: kleinste Kaltmiete m in 0 … 10 000 000 Cent mit f(m) ≥ 0 und f(m − 1) < 0.
//   f(0) ≥ 0 → 0; f(max) < 0 → „nicht-erreichbar“.
// - Höchster Kaufpreis: größtes P mit f(P) ≥ 0 und f(P + 1 Cent) < 0 (Toleranz 1 Cent). Suchbereich
//   0 … min(50 × max(Jahresmiete, 1 €), MAX_BETRAG_CENT). Gleiches Eigenkapital und gleiche Konditionen,
//   Nebenkosten mit gleichen Sätzen, Investition und sonstige Kosten fest; Darlehen 1 deckt die Lücke
//   (`passeDarlehen1An`, nie unter 0, ohne Darlehen eines mit Vorgaben). Eine feste Rate von Darlehen 1 wird im
//   Verhältnis der Beträge skaliert. f(0) < 0 → „nicht-erreichbar“; f(Grenze) ≥ 0 → „unbegrenzt“.
// - Fällt der Überschuss an fünf Stützstellen nicht mit dem Kaufpreis (hoher Steuersatz, hohe AfA, wenig Tilgung),
//   gibt es einen Hinweis; das Ergebnis gilt nur, wenn die Bedingung am Rand nachgeprüft hält, sonst
//   „nicht-erreichbar“ mit Grund „nicht eindeutig“.

import { type Eingaben, MAX_BETRAG_CENT, type ObjektRahmen } from "./eingaben";
import { rechneFinanzierung } from "./darlehen";
import { passeDarlehen1An, rechneKosten } from "./kosten";
import { anteil, euro } from "./rechnen";
import type { Finanzierung, Gesamtkosten, Umkehr, Umkehrfragen } from "./typen";
import { rechneVermietung } from "./vermietung";

export const MAX_MIETE_UMKEHR_CENT = 10_000_000;
/** Genauigkeit der Kaufpreis-Suche in Cent. */
export const KAUFPREIS_TOLERANZ_CENT = 1;

type Wert = (x: number) => number;

/** Kleinstes x mit f(x) ≥ 0 und f(x − 1) < 0. Voraussetzung: f(unten) < 0 ≤ f(oben). */
function kleinstesMitNichtNegativ(f: Wert, unten: number, oben: number): number {
  let lo = unten;
  let hi = oben;
  while (hi - lo > 1) {
    const mitte = lo + Math.floor((hi - lo) / 2);
    if (f(mitte) >= 0) hi = mitte;
    else lo = mitte;
  }
  return hi;
}

/** Größtes x mit f(x) ≥ 0 und f(x + 1) < 0. Voraussetzung: f(unten) ≥ 0 > f(oben). */
function groesstesMitNichtNegativ(f: Wert, unten: number, oben: number): number {
  let lo = unten;
  let hi = oben;
  while (hi - lo > 1) {
    const mitte = lo + Math.floor((hi - lo) / 2);
    if (f(mitte) >= 0) lo = mitte;
    else hi = mitte;
  }
  return lo;
}

function noetigeMiete(f: Wert, artText: string): Umkehr {
  if (f(0) >= 0) return { status: "ok", wertCent: 0 };
  if (f(MAX_MIETE_UMKEHR_CENT) < 0) {
    return {
      status: "nicht-erreichbar",
      grund: `Auch bei ${euro(MAX_MIETE_UMKEHR_CENT)} Kaltmiete im Monat bleibt kein Überschuss ${artText}.`,
    };
  }
  return { status: "ok", wertCent: kleinstesMitNichtNegativ(f, 0, MAX_MIETE_UMKEHR_CENT) };
}

/** Eingaben bei Kaufpreis P: Nebenkosten mit gleichen Sätzen, Darlehen 1 deckt die Lücke (feste Rate skaliert). */
export function eingabenMitKaufpreis(eingaben: Eingaben, rahmen: ObjektRahmen, kaufpreisCent: number): Eingaben {
  const mitPreis: Eingaben = { ...eingaben, kauf: { ...eingaben.kauf, kaufpreisCent } };
  const angepasst = passeDarlehen1An(mitPreis, rahmen);
  const alt = eingaben.finanzierung.darlehen[0];
  const neu = angepasst.finanzierung.darlehen[0];
  if (alt && neu && alt.tilgungsart === "rate" && alt.betragCent > 0) {
    neu.rateCent = Math.min(MAX_BETRAG_CENT, anteil(alt.rateCent, neu.betragCent, alt.betragCent));
  }
  return angepasst;
}

export interface UmkehrLauf {
  umkehr: Umkehrfragen;
  hinweise: string[];
}

export function rechneUmkehr(
  eingaben: Eingaben,
  rahmen: ObjektRahmen,
  beginn: string,
  kosten: Gesamtkosten,
  finanzierung: Finanzierung,
): UmkehrLauf {
  const hinweise: string[] = [];

  // Miete: Kosten und Finanzierung hängen nicht von der Miete ab.
  const beiMiete = (miete: number) =>
    rechneVermietung(
      { ...eingaben, vermietung: { ...eingaben.vermietung, kaltmieteMonatCent: miete } },
      rahmen,
      kosten,
      finanzierung,
    ).ergebnis;

  // Kaufpreis: Kosten und Finanzierung werden je Preis neu gerechnet (teuer: Monatsrechnung der Darlehen). Die Suchen
  // nach und vor Steuern und die Stützstellen fragen dieselben Preise mehrfach ab – je Preis einmal rechnen.
  const jePreis = new Map<number, ReturnType<typeof rechneVermietung>>();
  const beiPreis = (preis: number) => {
    const gemerkt = jePreis.get(preis);
    if (gemerkt) return gemerkt;
    const e = eingabenMitKaufpreis(eingaben, rahmen, preis);
    const k = rechneKosten(e, rahmen);
    const f = rechneFinanzierung(e.finanzierung, beginn).finanzierung;
    const ergebnis = rechneVermietung(e, rahmen, k, f);
    jePreis.set(preis, ergebnis);
    return ergebnis;
  };

  const grenze = Math.min(MAX_BETRAG_CENT, 50 * Math.max(eingaben.vermietung.kaltmieteMonatCent * 12, 100));

  // Stützstellen zur Prüfung, ob der Überschuss mit dem Kaufpreis fällt (Jahreswerte, ungerundet).
  const stuetz = [0, 1, 2, 3, 4].map((i) => beiPreis(Math.floor((grenze * i) / 4)));
  const faelltNach = stuetz.every((stelle, i) => i === 0 || stelle.ueberschussNachSteuernJahrCent <= (stuetz[i - 1]?.ueberschussNachSteuernJahrCent ?? 0));
  const faelltVor = stuetz.every((stelle, i) => i === 0 || stelle.ueberschussVorSteuernJahrCent <= (stuetz[i - 1]?.ueberschussVorSteuernJahrCent ?? 0));
  if (!faelltNach || !faelltVor) {
    hinweise.push(
      "Der Überschuss fällt hier nicht überall mit steigendem Kaufpreis (z. B. hohe Abschreibung und hoher Steuersatz bei wenig Tilgung); der höchste Kaufpreis ist darum nur ein Anhaltspunkt.",
    );
  }

  const hoechsterKaufpreis = (f: Wert, monoton: boolean): Umkehr => {
    if (f(0) < 0) {
      return { status: "nicht-erreichbar", grund: "Schon ohne Kaufpreis deckt die Miete die laufenden Kosten und Raten nicht." };
    }
    if (f(grenze) >= 0) return { status: "unbegrenzt", grenzeCent: grenze };
    const preis = groesstesMitNichtNegativ(f, 0, grenze);
    if (!monoton && !(f(preis) >= 0 && f(preis + KAUFPREIS_TOLERANZ_CENT) < 0)) {
      return { status: "nicht-erreichbar", grund: "nicht eindeutig" };
    }
    return { status: "ok", wertCent: preis };
  };

  return {
    hinweise,
    umkehr: {
      noetigeMieteNachSteuern: noetigeMiete((m) => beiMiete(m).ueberschussNachSteuernMonatCent, "nach Steuern"),
      noetigeMieteVorSteuern: noetigeMiete((m) => beiMiete(m).ueberschussVorSteuernMonatCent, "vor Steuern"),
      hoechsterKaufpreisNachSteuern: hoechsterKaufpreis(
        (p) => beiPreis(p).ergebnis.ueberschussNachSteuernMonatCent,
        faelltNach,
      ),
      hoechsterKaufpreisVorSteuern: hoechsterKaufpreis(
        (p) => beiPreis(p).ergebnis.ueberschussVorSteuernMonatCent,
        faelltVor,
      ),
    },
  };
}
