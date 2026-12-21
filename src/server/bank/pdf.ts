// Finanzierungsübersicht für die Bank (Paket „kauf3“) mit der PDF-Grundlage: Objekt mit Foto und Grundriss, Kaufpreis
// und Nebenkosten, Investition mit Aufstellung, Finanzierungsbedarf, gewünschte Darlehen (Konditionen als Annahme),
// Miete bzw. Eigennutzung, Kennzahlen, Tilgungsverlauf, optional Bestand und Steuerwirkung. Deutlich als eigene
// Überschlagsrechnung des Antragstellers gekennzeichnet. Keine Angaben zum Einkommen; den Grenzsteuersatz nur, wenn
// die Steuerwirkung ausdrücklich angekreuzt ist. Die Bilddaten (schon geprüft und verkleinert) liefert der Dienst.

import { FARBE, PdfSatz } from "@/server/pdf/satz";

export interface BankPdfDaten {
  titel: string;
  unterzeile: string;
  stand: string;
  foto: Uint8Array | null;
  fotoHinweis: string | null;
  grundriss: Uint8Array | null;
  grundrissHinweis: string | null;
  objekt: [string, string][];
  kosten: [string, string][];
  investition: { zeilen: [string, string][]; summe: string } | null;
  finanzierung: [string, string][];
  darlehen: string[][];
  nutzung: { titel: string; zeilen: [string, string][] };
  kennzahlen: [string, string][];
  tilgung: string[][];
  bestand: { zeilen: string[][]; annahme: string } | null;
  steuer: [string, string][] | null;
  annahmen: string[];
  erstelltAm?: Date;
}

export const HINWEIS_BANK =
  "Eigene Überschlagsrechnung des Antragstellers mit eigenen Annahmen – kein Gutachten, keine Bewertung der Bank, keine Steuer- oder Finanzberatung. Konditionen der Darlehen sind Annahmen.";

const ZWEI = [{ anteil: 3, fett: true }, { anteil: 4, ausrichtung: "right" as const }];

export async function bankPdf(d: BankPdfDaten): Promise<Buffer> {
  const satz = new PdfSatz({
    titel: `Finanzierungsübersicht – ${d.titel}`,
    thema: "Finanzierungsübersicht (eigene Überschlagsrechnung)",
    stichwoerter: "Finanzierung, Kauf, Überschlag",
    kopfzeile: `Finanzierungsübersicht – ${d.titel}`,
    fusszeile: `Stand ${d.stand} · eigene Überschlagsrechnung des Antragstellers`,
    erstelltAm: d.erstelltAm,
  });
  satz.titel("Finanzierungsübersicht", `${d.titel} · ${d.unterzeile}`);
  satz.hinweisKasten("Hinweis", [HINWEIS_BANK]);
  if (d.foto && satz.oeffneBild(d.foto)) satz.bild(d.foto, { maxHoehe: 230, mittig: true });
  else if (d.fotoHinweis) satz.absatz(d.fotoHinweis, { ausrichtung: "left" });

  satz.ueberschrift("Objekt", { folgeZeilen: 3 });
  satz.tabelle({ spalten: ZWEI, zeilen: d.objekt, rahmen: false });

  satz.ueberschrift("Kaufpreis und Nebenkosten", { folgeZeilen: 3 });
  satz.tabelle({ spalten: ZWEI, zeilen: d.kosten });

  if (d.investition) {
    satz.ueberschrift("Investition (Sanierungsschätzung)", { folgeZeilen: 3 });
    satz.tabelle({ spalten: ZWEI, zeilen: [...d.investition.zeilen, ["Summe Investition", d.investition.summe]] });
  }

  satz.ueberschrift("Finanzierungsbedarf", { folgeZeilen: 3 });
  satz.tabelle({ spalten: ZWEI, zeilen: d.finanzierung });

  if (d.darlehen.length > 0) {
    satz.ueberschrift("Gewünschte Darlehen (Konditionen als Annahme)", { folgeZeilen: 2 });
    satz.tabelle({
      spalten: [
        { titel: "Darlehen", anteil: 3 },
        { titel: "Betrag", anteil: 3, ausrichtung: "right" },
        { titel: "Sollzins", anteil: 2, ausrichtung: "right" },
        { titel: "Tilgung bzw. Rate", anteil: 3, ausrichtung: "right" },
        { titel: "Zinsbindung", anteil: 2, ausrichtung: "right" },
        { titel: "Monatsrate", anteil: 3, ausrichtung: "right" },
      ],
      zeilen: d.darlehen,
      groesse: 8.6,
    });
  }

  satz.ueberschrift(d.nutzung.titel, { folgeZeilen: 3 });
  satz.tabelle({ spalten: ZWEI, zeilen: d.nutzung.zeilen });

  satz.ueberschrift("Kennzahlen", { folgeZeilen: 3 });
  satz.tabelle({ spalten: ZWEI, zeilen: d.kennzahlen });

  if (d.tilgung.length > 0) {
    satz.ueberschrift("Tilgungsverlauf (alle Darlehen)", { folgeZeilen: 3 });
    satz.tabelle({
      spalten: [
        { titel: "Jahr", anteil: 2 },
        { titel: "Zinsen", anteil: 3, ausrichtung: "right" },
        { titel: "Tilgung", anteil: 3, ausrichtung: "right" },
        { titel: "Restschuld", anteil: 3, ausrichtung: "right" },
      ],
      zeilen: d.tilgung,
      groesse: 8.6,
    });
  }

  if (d.bestand) {
    satz.ueberschrift("Bestand und Wirkung des Kaufs", { folgeZeilen: 3 });
    satz.tabelle({
      spalten: [{ titel: "", anteil: 4, fett: true }, { titel: "Heute", anteil: 3, ausrichtung: "right" }, { titel: "Mit diesem Kauf", anteil: 3, ausrichtung: "right" }],
      zeilen: d.bestand.zeilen,
    });
    satz.absatz(d.bestand.annahme, { ausrichtung: "left", groesse: 8.3, farbe: FARBE.gedaempft });
  }

  if (d.steuer) {
    satz.ueberschrift("Steuerliche Wirkung (auf Wunsch des Antragstellers)", { folgeZeilen: 3 });
    satz.tabelle({ spalten: ZWEI, zeilen: d.steuer });
  }

  if (d.grundriss && satz.oeffneBild(d.grundriss)) {
    satz.ueberschrift("Grundriss", { folgeZeilen: 6 });
    satz.bild(d.grundriss, { maxHoehe: 420, mittig: true });
  } else if (d.grundrissHinweis) {
    satz.absatz(d.grundrissHinweis, { ausrichtung: "left" });
  }

  if (d.annahmen.length > 0) {
    satz.ueberschrift("So gerechnet", { folgeZeilen: 2 });
    satz.liste(d.annahmen);
  }
  return satz.alsBuffer();
}
