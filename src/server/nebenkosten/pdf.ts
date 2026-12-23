// Setzt das Schreiben zur Nebenkostenabrechnung als PDF (Paket „nebenkosten“): Anschreiben (Mustertext aus
// `src/lib/nebenkosten/schreiben.ts`), dann die Aufstellung je Kostenart mit Erläuterung der Schlüssel,
// Vorauszahlungen, Ergebnis und CO2-Aufteilung, bei § 35a-Posten eine Anlage mit den Lohnanteilen.

import type { AufstellungsZeile } from "@/lib/nebenkosten/aufstellung";
import type { Schreiben } from "@/lib/nebenkosten/schreiben";
import { setzeBriefSchluss } from "@/server/pdf/brief";
import { FARBE, PdfSatz } from "@/server/pdf/satz";

export interface AufstellungsDaten {
  titel: string;
  angaben: [string, string][];
  zeilen: AufstellungsZeile[];
  summen: [string, string][];
  ergebnis: [string, string];
  erlaeuterungen: string[];
  vermerke: string[];
  co2: string[] | null;
  /** § 35a: Bezeichnung, Art, Lohnanteil des Mieters */
  anlage35a: [string, string, string][];
}

export async function nebenkostenAlsPdf(s: Schreiben, a: AufstellungsDaten, o: { erstelltAm?: Date } = {}): Promise<Buffer> {
  const satz = new PdfSatz({
    titel: s.betreff,
    thema: "Betriebskostenabrechnung",
    stichwoerter: `Betriebskostenabrechnung, ${s.fusszeile}`,
    kopfzeile: s.absender[0] ?? "Betriebskostenabrechnung",
    fusszeile: s.fusszeile,
    nummeriert: true,
    erstelltAm: o.erstelltAm,
  });

  // Anschreiben
  if (s.absender.length) satz.absatz(s.absender.join(" · "), { ausrichtung: "left", farbe: FARBE.gedaempft, abstandDanach: 14 });
  satz.absatz(s.empfaenger.join("\n"), { ausrichtung: "left", abstandDanach: 18 });
  satz.absatz(s.datum, { ausrichtung: "right", abstandDanach: 12 });
  satz.ueberschrift(s.betreff, { folgeZeilen: 4 });
  satz.absatz(s.anrede, { ausrichtung: "left" });
  for (const absatz of s.absaetze.slice(0, -1)) satz.absatz(absatz);
  // Letzter Absatz, Gruß und Namen bleiben zusammen (Paket „umbruch“).
  setzeBriefSchluss(satz, { letzterAbsatz: s.absaetze.at(-1), gruss: s.gruss, unterschrift: s.unterschrift });

  // Aufstellung
  satz.beginneAbschnitt({ kopfzeile: a.titel, fusszeile: s.fusszeile, nummeriert: true });
  satz.titel(a.titel);
  satz.tabelle({ spalten: [{ anteil: 1.6, fett: true }, { anteil: 4.4 }], zeilen: a.angaben, rahmen: false });
  satz.abstand(6);
  satz.tabelle({
    spalten: [
      { titel: "Kostenart", anteil: 2.3 },
      { titel: "Gesamtkosten", anteil: 1.2, ausrichtung: "right" },
      { titel: "Schlüssel und Anteil", anteil: 2.1 },
      { titel: "Zeitanteil", anteil: 1.5 },
      { titel: "Ihr Anteil", anteil: 1.1, ausrichtung: "right" },
    ],
    zeilen: a.zeilen.map((z) => [
      [z.kostenart, z.bezeichnung].filter(Boolean).join("\n"),
      z.gesamt || z.betrag,
      [z.schluessel, z.anteil].filter(Boolean).join("\n"),
      z.zeit || "–",
      z.betrag,
    ]),
    groesse: 8.3,
  });
  satz.abstand(4);
  satz.tabelle({ spalten: [{ anteil: 4.5 }, { anteil: 1.5, ausrichtung: "right" }], zeilen: a.summen, rahmen: false });
  satz.tabelle({ spalten: [{ anteil: 4.5, fett: true }, { anteil: 1.5, ausrichtung: "right", fett: true }], zeilen: [a.ergebnis], rahmen: false });

  if (a.co2) {
    satz.ueberschrift("CO2-Kosten", { ebene: 2, folgeZeilen: a.co2.length });
    for (const t of a.co2) satz.absatz(t);
  }
  if (a.vermerke.length) {
    satz.ueberschrift("Vermerke zur Aufteilung", { ebene: 2, folgeZeilen: 2 });
    satz.liste(a.vermerke);
  }
  satz.ueberschrift("Erläuterung der Verteilung", { ebene: 2, folgeZeilen: 2 });
  satz.liste(a.erlaeuterungen);

  if (a.anlage35a.length) {
    satz.beginneAbschnitt({ kopfzeile: "Anlage: Haushaltsnahe Dienstleistungen und Handwerkerleistungen", fusszeile: s.fusszeile, nummeriert: true });
    satz.titel("Haushaltsnahe Dienstleistungen und Handwerkerleistungen", a.titel);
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
