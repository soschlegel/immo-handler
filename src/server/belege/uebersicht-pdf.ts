// Übersicht der Jahresmappe als PDF (pdfkit, PDF-Grundlage): Deckblatt mit Summen und Hinweisen, danach je Art
// eine Tabelle. Für das ZIP (Spalte „Datei“ = Pfad im ZIP) und als Anfang des Sammel-PDFs (Spalte = Seite im PDF
// bzw. „nicht im PDF enthalten, siehe ZIP“). Ohne sharp (darf auch vom Worker geladen werden).

import type { Jahresmappe } from "@/lib/belege/typen";
import { centText, uebersichtKopf, uebersichtSummen, uebersichtZeilen } from "@/lib/belege/uebersicht";
import { formatiereDatum, heute } from "@/lib/datum";
import { GROESSE, PdfSatz } from "@/server/pdf/satz";

export async function uebersichtPdf(m: Jahresmappe, datei: (id: string) => string, o: { erstelltAm?: Date; dateiSpalte?: string } = {}): Promise<Buffer> {
  const kopf = uebersichtKopf(m);
  const erstellt = o.erstelltAm ?? new Date();
  const satz = new PdfSatz({
    titel: kopf.titel,
    kopfzeile: kopf.titel,
    fusszeile: `Stand ${formatiereDatum(heute(erstellt))} · Immobilienverwaltung`,
    thema: "Belege nach Jahr",
    erstelltAm: erstellt,
  });
  satz.titel(kopf.titel, kopf.filter);
  satz.hinweisKasten("Hinweise", kopf.hinweise);
  satz.abstand(8);
  satz.ueberschrift("Summen", { folgeZeilen: 4 });
  satz.tabelle({
    spalten: [{ anteil: 3 }, { anteil: 1, ausrichtung: "right" }],
    zeilen: uebersichtSummen(m).map(([titel, cent]) => [titel, centText(cent)]),
    rahmen: false,
  });
  satz.absatz(
    `${m.summen.anzahlBuchungen} Buchung(en), ${m.summen.anzahlAbrechnungen} Abrechnung(en), ${m.summen.anzahlDokumente} Dokument(e) in der Auswahl.`,
  );

  const zeilen = uebersichtZeilen(m, datei);
  if (zeilen.length === 0) satz.absatz("Keine Einträge für diese Auswahl.");
  for (const g of m.gruppen) {
    satz.abstand(6);
    satz.ueberschrift(g.titel, { folgeZeilen: 3 });
    satz.tabelle({
      spalten: [
        { titel: "Datum", anteil: 13 },
        { titel: "Art / Titel", anteil: 29 },
        { titel: "Ort", anteil: 16 },
        { titel: "Betrag", anteil: 14, ausrichtung: "right" },
        { titel: "Steuer", anteil: 9 },
        { titel: o.dateiSpalte ?? "Datei", anteil: 19 },
      ],
      groesse: GROESSE.klein,
      zeilen: zeilen
        .filter((z) => z.gruppe === g.titel)
        .map((z) => [
          z.datum,
          [z.art, z.titel, z.hinweis].filter(Boolean).join("\n"),
          z.ort,
          z.einnahmeCent !== null ? `+${centText(z.einnahmeCent)}` : z.ausgabeCent !== null ? `−${centText(z.ausgabeCent)}` : "",
          [z.steuerrelevant ? "ja" : "", z.p35a ? "§ 35a" : "", z.lohnanteilCent ? `Lohn ${centText(z.lohnanteilCent)}` : ""].filter(Boolean).join("\n"),
          z.datei,
        ]),
    });
  }
  return satz.alsBuffer();
}
