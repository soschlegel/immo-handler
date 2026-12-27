// Setzt das Schreiben zur Nebenkostenabrechnung als PDF (Pakete „nebenkosten“ und „schreiben2“): Anschreiben (Mustertext aus
// `src/lib/nebenkosten/schreiben.ts`), dann die Aufstellung je Kostenart mit Summe, Abzügen, Ergebnis und Erläuterungen, bei
// § 35a-Posten ein Blatt mit den Lohnanteilen.

import type { AufstellungsTabelle } from "@/lib/nebenkosten/aufstellung-spalten";
import type { Brief } from "@/lib/schreiben/brief";
import { briefSatz, setzeBrief } from "@/server/pdf/brief";
import type { PdfSatz } from "@/server/pdf/satz";

export interface AufstellungsDaten {
  titel: string;
  /** Zeilen unter dem Titel: Mietsache und Mieter, Zeiträume */
  unterzeilen: string[];
  tabelle: AufstellungsTabelle;
  /** fette Schlusszeile der Tabelle */
  summe: [string, string];
  abzuege: [string, string][];
  ergebnis: [string, string];
  /** „Verteilung: …“, „Mieterwechsel: …“ */
  erlaeuterungen: { titel: string; text: string }[];
  vermerke: string[];
  /** § 35a: Bezeichnung, Art, Lohnanteil des Mieters */
  anlage35a: [string, string, string][];
}

const LISTE = { groesse: 8.8, einzug: 0, ausrichtung: "left" } as const;

function setzeAufstellung(satz: PdfSatz, a: AufstellungsDaten): void {
  satz.titel(a.titel, a.unterzeilen.join("\n"));
  const n = a.tabelle.spalten.length;
  satz.tabelle({
    spalten: a.tabelle.spalten.map((s) => ({ titel: s.titel, anteil: s.anteil, ausrichtung: s.rechts ? "right" : "left" })),
    zeilen: [...a.tabelle.zeilen, [a.summe[0], ...Array<string>(n - 2).fill(""), a.summe[1]]],
    fettZeilen: [a.tabelle.zeilen.length],
    groesse: 8.3,
  });
  const rechnung = [...a.abzuege, a.ergebnis];
  satz.stelleSicher(rechnung.length * 18);
  satz.tabelle({ spalten: [{ anteil: 4.5 }, { anteil: 1.5, ausrichtung: "right" }], zeilen: rechnung, rahmen: false, fettZeilen: [rechnung.length - 1] });
  if (a.vermerke.length) {
    satz.ueberschrift("Vermerke zur Aufteilung", { ebene: 2, folgeZeilen: 2 });
    satz.liste(a.vermerke, LISTE);
  }
  satz.ueberschrift("Erläuterungen", { ebene: 2, folgeZeilen: 2 });
  satz.liste(a.erlaeuterungen.map((e) => `${e.titel}: ${e.text}`), LISTE);
}

export async function nebenkostenAlsPdf(s: Brief, a: AufstellungsDaten, o: { erstelltAm?: Date; unterschrift?: Uint8Array } = {}): Promise<Buffer> {
  const satz = briefSatz(s, { thema: "Betriebskostenabrechnung", erstelltAm: o.erstelltAm });
  setzeBrief(satz, s, o.unterschrift);
  const rahmen = { kopfzeile: s.kopfzeile, nummeriert: true, seiteOben: true };
  satz.beginneAbschnitt(rahmen);
  setzeAufstellung(satz, a);
  if (a.anlage35a.length) {
    satz.beginneAbschnitt(rahmen);
    satz.titel("Haushaltsnahe Dienstleistungen und Handwerkerleistungen", a.unterzeilen[0]);
    satz.absatz(
      "In Ihren Betriebskosten sind die folgenden Arbeitskosten enthalten (Ihr Anteil). Ob und in welcher Höhe Sie sie in Ihrer Steuererklärung geltend machen können, klären Sie bitte selbst oder mit Ihrer Steuerberatung.",
    );
    satz.tabelle({
      spalten: [
        { titel: "Posten", anteil: 3 },
        { titel: "Art", anteil: 2 },
        { titel: "Arbeitskosten (Ihr Anteil)", anteil: 1.4, ausrichtung: "right" },
      ],
      zeilen: a.anlage35a,
    });
  }
  return satz.alsBuffer();
}
