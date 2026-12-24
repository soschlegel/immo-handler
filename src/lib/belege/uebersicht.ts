// Zeilen der Übersicht einer Jahresmappe – gemeinsam für Uebersicht.csv, Uebersicht.pdf und das Sammel-PDF.
// Reine Funktionen. Beträge als Cent; die Darstellung (CSV-Zahl, Euro-Text) wählt der Aufrufer.

import { formatiereDatum } from "@/lib/datum";
import { formatiereAnteil } from "@/lib/eigentum";
import { centText } from "@/lib/geld";
import { ART_BEZEICHNUNG, KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { STEUERERMAESSIGUNG_TEXT } from "@/lib/steuer-report";
import { SICHT_ERKLAERUNG, SICHT_TITEL, STEUER_FILTER_TITEL, BELEG_ART_TITEL, type Jahresmappe, type MappenDokument } from "./typen";
import { abrechnungVermerke, buchungVermerke, dokumentVermerke } from "./vermerke";

export const DOKUMENT_KATEGORIE_TEXT: Record<string, string> = {
  KAUFVERTRAG: "Kaufvertrag",
  MIETVERTRAG: "Mietvertrag",
  KORRESPONDENZ: "Korrespondenz/Bescheid",
  ABRECHNUNG: "Abrechnung",
  RECHNUNG: "Rechnung",
  PROTOKOLL: "Protokoll",
  SONSTIGES: "Sonstiges",
  KAUFEXPOSE: "Verkaufs-Exposé",
  MIETSPIEGEL: "Mietspiegel",
};

export const ABRECHNUNG_ART_TEXT: Record<string, string> = {
  HAUSGELD: "Hausgeldabrechnung",
  NEBENKOSTEN: "Nebenkostenabrechnung",
};

export const HINWEIS_STEUER_REPORT =
  "Beträge vollständig, nicht anteilig gekürzt. Die steuerliche Rechnung (Selbstnutzung taggenau, Buchungen am Objekt) zeigt der Steuer-Report unter Steuer.";

export const GERECHNET_TITEL = "Steuerlich gerechnet (ohne Beleg)";

export const VERMERK_NICHT_IM_PDF = "nicht im PDF enthalten, siehe ZIP";

export interface UebersichtZeile {
  gruppe: string;
  datum: string;
  art: string;
  titel: string;
  ort: string;
  einnahmeCent: number | null;
  ausgabeCent: number | null;
  steuerrelevant: boolean | null;
  p35a: string;
  lohnanteilCent: number | null;
  /** Verweis auf die Datei (Pfad im ZIP, Seite im PDF oder Vermerk) */
  datei: string;
  hinweis: string;
}

/** Kopfzeilen: Titel, Sicht und Filter, Erklärung der Sicht, Hinweis auf den Steuer-Report, Hinweise und Lücken. */
export function uebersichtKopf(m: Jahresmappe): { titel: string; filter: string; hinweise: string[] } {
  const filter = [`Sicht ${SICHT_TITEL[m.sicht]}`, STEUER_FILTER_TITEL[m.steuer], m.art ? BELEG_ART_TITEL[m.art] : "alle Arten"].join(" · ");
  const hinweise = [`Sicht ${SICHT_TITEL[m.sicht]}: ${SICHT_ERKLAERUNG[m.sicht]}`, ...(m.eigentuemer ? [] : [HINWEIS_STEUER_REPORT]), ...m.hinweise];
  if (m.luecken.ausgabenOhneBeleg > 0) hinweise.push(`${m.luecken.ausgabenOhneBeleg} Ausgabe(n) ohne Beleg.`);
  if (m.luecken.dokumenteOhneBelegdatum > 0) {
    hinweise.push(`${m.luecken.dokumenteOhneBelegdatum} Dokument(e) ohne Belegdatum (eingeordnet nach Buchung oder Tag des Hochladens).`);
  }
  if (m.luecken.belegeOhneZahlung) hinweise.push(`${m.luecken.belegeOhneZahlung} Beleg(e) ohne erfasste Zahlung (Rechnungen, Abrechnungen mit Ergebnis).`);
  // Paket „eigentuemer“: Mappe für einen Eigentümer
  if (m.eigentuemer) {
    hinweise.unshift(
      `Eigentümer: ${m.eigentuemer.name}. Nur Objekte und Einheiten mit seinem Anteil; die Einträge stehen mit vollem Betrag, die Summen mit seinem Anteil am jeweiligen Ort (ganze Cent).`,
    );
    if (m.ohneEigentuemer && m.ohneEigentuemer.length > 0) hinweise.push(`Ohne zugeordnete Eigentümer (bei niemandem gezählt): ${m.ohneEigentuemer.join(", ")}.`);
  }
  return { titel: `Jahresmappe ${m.jahr} – ${m.bereichTitel}${m.eigentuemer ? ` – Eigentümer: ${m.eigentuemer.name}` : ""}`, filter, hinweise };
}

/** Summen als Paare Bezeichnung → Cent. */
export function uebersichtSummen(m: Jahresmappe): [string, number][] {
  const summen = m.summen;
  const zeilen: [string, number][] = [
    ["Einnahmen", summen.einnahmenCent],
    ["Ausgaben", summen.ausgabenCent],
    ["davon steuerrelevant: Einnahmen", summen.steuerrelevantEinnahmenCent],
    ["davon steuerrelevant: Ausgaben", summen.steuerrelevantAusgabenCent],
    ["§ 35a (Buchungen): Betrag", summen.p35aBetragCent],
    ["§ 35a (Buchungen): Lohnanteil", summen.p35aLohnanteilCent],
  ];
  if (summen.p35aAbrechnungBetragCent > 0 || summen.p35aAbrechnungLohnanteilCent > 0) {
    zeilen.push(["§ 35a (Posten der Abrechnungen): Betrag", summen.p35aAbrechnungBetragCent]);
    zeilen.push(["§ 35a (Posten der Abrechnungen): Lohnanteil", summen.p35aAbrechnungLohnanteilCent]);
  }
  return zeilen;
}

function dokumentHinweis(d: MappenDokument): string {
  const teile: string[] = [];
  if (d.ohneBelegdatum) teile.push(d.quelle === "buchung" ? "ohne Belegdatum (Jahr der Buchung)" : "ohne Belegdatum (Tag des Hochladens)");
  if (d.belegZu.length > 0) teile.push(`Beleg zu ${d.belegZu.length} Buchung(en)`);
  teile.push(...dokumentVermerke(d).map((v) => v.text));
  return teile.join("; ");
}

/**
 * Alle Zeilen in der Reihenfolge der Mappe (Dokumente einer Abrechnung direkt unter ihr). `datei` liefert den
 * Verweis eines Dokuments (z. B. Pfad im ZIP); für Buchungen steht dort der Verweis ihres Belegs.
 */
export function uebersichtZeilen(m: Jahresmappe, datei: (dokumentId: string) => string): UebersichtZeile[] {
  return uebersichtZeilenRoh(m, datei);
}

/** Paket „eigentuemer“: Anteil des Eigentümers als Teil des Hinweises einer Zeile. */
function mitAnteil(hinweis: string, bp: number | undefined): string {
  return bp === undefined ? hinweis : [`Anteil ${formatiereAnteil(bp)}`, hinweis].filter(Boolean).join("; ");
}

function uebersichtZeilenRoh(m: Jahresmappe, datei: (dokumentId: string) => string): UebersichtZeile[] {
  const zeilen: UebersichtZeile[] = [];
  const dok = (gruppe: string, d: MappenDokument, einzug = ""): UebersichtZeile => ({
    gruppe,
    datum: formatiereDatum(d.datum),
    art: `${einzug}${DOKUMENT_KATEGORIE_TEXT[d.kategorie] ?? d.kategorie}`,
    titel: d.titel,
    ort: d.ort.titel,
    einnahmeCent: null,
    ausgabeCent: null,
    steuerrelevant: d.steuerrelevant,
    p35a: d.steuer35a ? "ja" : "",
    lohnanteilCent: null,
    datei: datei(d.id),
    hinweis: mitAnteil(dokumentHinweis(d), d.anteilBasispunkte),
  });
  for (const g of m.gruppen) {
    for (const e of g.eintraege) {
      if (e.typ === "buchung") {
        zeilen.push({
          gruppe: g.titel,
          datum: formatiereDatum(e.datum),
          art: `${ART_BEZEICHNUNG[e.art]} · ${KATEGORIE_BEZEICHNUNG[e.kategorie]}`,
          titel: e.beschreibung ?? KATEGORIE_BEZEICHNUNG[e.kategorie],
          ort: e.ort.titel,
          einnahmeCent: e.art === "EINNAHME" ? e.betragCent : null,
          ausgabeCent: e.art === "AUSGABE" ? e.betragCent : null,
          steuerrelevant: e.steuerrelevant,
          p35a: e.steuerermaessigung ? STEUERERMAESSIGUNG_TEXT[e.steuerermaessigung] : "",
          lohnanteilCent: e.steuerermaessigung ? e.lohnanteilCent : null,
          datei: e.beleg ? datei(e.beleg.id) : "",
          hinweis: [
            e.anteilBasispunkte !== undefined ? `Anteil ${formatiereAnteil(e.anteilBasispunkte)}` : "",
            e.ohneBeleg ? "ohne Beleg" : "",
            ...buchungVermerke(e, m.sicht).map((v) => v.text),
            e.amObjekt ? "Buchung am Objekt" : "",
            e.mieter ? `Mieter: ${e.mieter}` : "",
          ]
            .filter(Boolean)
            .join("; "),
        });
      } else if (e.typ === "abrechnung") {
        const hinweis = [
          e.anteilBasispunkte !== undefined ? `Anteil ${formatiereAnteil(e.anteilBasispunkte)}` : "",
          e.gesamtCent !== null ? `Gesamtkosten ${centText(e.gesamtCent)}` : "",
          e.ergebnisCent !== null ? `Ergebnis ${centText(e.ergebnisCent)}` : "",
          e.posten35a.anzahl > 0 ? `§ 35a-Posten ${centText(e.posten35a.betragCent)}, Lohnanteil ${centText(e.posten35a.lohnanteilCent)}` : "",
          ...abrechnungVermerke(e, m.sicht, m.jahr).map((v) => v.text),
        ];
        zeilen.push({
          gruppe: g.titel,
          datum: formatiereDatum(e.datum),
          art: ABRECHNUNG_ART_TEXT[e.art] ?? e.art,
          titel: `${ABRECHNUNG_ART_TEXT[e.art] ?? e.art} ${e.jahr} (${formatiereDatum(e.zeitraumVon)}–${formatiereDatum(e.zeitraumBis)})`,
          ort: e.ort.titel,
          einnahmeCent: null,
          ausgabeCent: null,
          steuerrelevant: true,
          p35a: e.posten35a.anzahl > 0 ? "ja" : "",
          lohnanteilCent: e.posten35a.anzahl > 0 ? e.posten35a.lohnanteilCent : null,
          datei: "",
          hinweis: hinweis.filter(Boolean).join("; "),
        });
        for (const d of e.dokumente) zeilen.push(dok(g.titel, d, "↳ "));
      } else {
        zeilen.push(dok(g.titel, e));
      }
    }
  }
  // Paket „steuer“: gerechnete Zeilen ohne Beleg (AfA, verteilte Teile) als eigene Gruppe am Ende
  for (const z of m.gerechnet) {
    zeilen.push({
      gruppe: GERECHNET_TITEL,
      datum: `31.12.${m.jahr}`,
      art: z.art === "afa" ? "Abschreibung" : z.art === "afaBeweglich" ? "Abschreibung (bewegliches Wirtschaftsgut)" : "Verteilter Erhaltungsaufwand",
      titel: z.titel,
      ort: z.ort.titel,
      einnahmeCent: null,
      ausgabeCent: z.cent,
      steuerrelevant: true,
      p35a: "",
      lohnanteilCent: null,
      datei: "",
      hinweis: z.vermerk,
    });
  }
  return zeilen;
}

/** „1.234,56 €“ ohne Abhängigkeit von Intl-Daten (gleich in Tests und Laufzeit); eine Funktion mit `euro` im Kaufrechner. */
export { centText };
