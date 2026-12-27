// Setzt ein Schreiben an Mieter (src/lib/schreiben/brief.ts) als PDF: Zahlungserinnerung, Mahnung, Abrechnung der Mietkaution
// und Anschreiben der Nebenkostenabrechnung. Aufbau: Absenderzeile (eine Zeile), Empfänger, Ort und Datum, Betreff, Anrede,
// Absätze, Tabelle mit Summen, Absätze, Gruß, Namen, Anlagen. Kopfzeile mit Titel, Mieter und Seitenzahl; keine Fußzeile –
// Version und Stand des Mustertexts stehen nur in den Angaben des Dokuments (Paket „schreiben2“).
// Auf Wunsch steht das Unterschriftsbild des Vermieters zwischen Gruß und Namen (Paket „unterschrift“; ob es darf, entscheidet
// src/lib/unterschrift/arten.ts, eingesetzt wird es nur über src/server/dienste/unterschrift-einsetzen.ts).
// Der letzte Absatz, der Gruß, die Namen und die Anlagen bleiben auf einer Seite (Paket „umbruch“, `setzeBriefSchluss`).

import type { Brief, BriefTabelle } from "@/lib/schreiben/brief";
import { FARBE, GROESSE, PdfSatz } from "./satz";

/** Leeres Dokument mit den Angaben und der Kopfzeile eines Schreibens. */
export function briefSatz(b: Brief, o: { thema: string; erstelltAm?: Date }): PdfSatz {
  return new PdfSatz({ titel: b.betreff, thema: o.thema, stichwoerter: `${o.thema}, ${b.vorlage}`, kopfzeile: b.kopfzeile, nummeriert: true, seiteOben: true, erstelltAm: o.erstelltAm });
}

export async function briefAlsPdf(b: Brief, o: { thema: string; erstelltAm?: Date; unterschrift?: Uint8Array }): Promise<Buffer> {
  const satz = briefSatz(b, o);
  setzeBrief(satz, b, o.unterschrift);
  return satz.alsBuffer();
}

function setzeTabelle(satz: PdfSatz, t: BriefTabelle): void {
  const spalten = t.spalten.map((s) => ({ titel: s.titel, anteil: s.anteil, ausrichtung: s.rechts ? ("right" as const) : ("left" as const) }));
  if (t.schlicht) {
    const zeilen = [...t.zeilen, ...t.summen];
    satz.tabelle({ spalten, zeilen, kopf: false, rahmen: false, einzug: 14, groesse: GROESSE.text, fettZeilen: t.summen.map((_, i) => t.zeilen.length + i) });
    return;
  }
  satz.tabelle({ spalten, zeilen: t.zeilen, groesse: 8.8 });
  if (t.summen.length) {
    const rest = t.spalten.slice(0, -1).reduce((s, x) => s + x.anteil, 0);
    const letzte = t.spalten.at(-1)?.anteil ?? 1;
    satz.tabelle({ spalten: [{ anteil: rest, fett: true }, { anteil: letzte, ausrichtung: "right", fett: true }], zeilen: t.summen, rahmen: false });
  }
  satz.abstand(6);
}

/** Setzt das ganze Schreiben in ein Dokument (`briefSatz`). */
export function setzeBrief(satz: PdfSatz, b: Brief, unterschrift?: Uint8Array): void {
  if (b.absender.length) satz.eineZeile(b.absender, { groesse: GROESSE.klein, farbe: FARBE.gedaempft, abstandDanach: 10 });
  satz.absatz(b.empfaenger.join("\n"), { ausrichtung: "left", abstandDanach: 18 });
  satz.absatz(b.datum, { ausrichtung: "right", abstandDanach: 12 });
  satz.ueberschrift(b.betreff, { folgeZeilen: 4 });
  if (b.unterzeile) satz.absatz(b.unterzeile, { ausrichtung: "left", abstandDanach: 12 });
  satz.absatz(b.anrede, { ausrichtung: "left" });
  // Ohne Tabelle und ohne Absätze danach ist der letzte Absatz vor der Tabelle der letzte vor dem Gruß.
  const ohneNach = !b.tabelle && b.nachTabelle.length === 0;
  for (const absatz of ohneNach ? b.vorTabelle.slice(0, -1) : b.vorTabelle) satz.absatz(absatz);
  if (b.tabelle) setzeTabelle(satz, b.tabelle);
  for (const absatz of b.nachTabelle.slice(0, -1)) satz.absatz(absatz);
  setzeBriefSchluss(satz, { letzterAbsatz: ohneNach ? b.vorTabelle.at(-1) : b.nachTabelle.at(-1), gruss: b.gruss, unterschrift: b.unterschrift, bild: unterschrift, anlagen: b.anlagen });
}

/** Größte Fläche des Unterschriftsbilds in Punkt (rund 6 × 1,7 cm). */
const UNTERSCHRIFT_MASSE = { maxBreite: 170, maxHoehe: 48 } as const;

/**
 * Schluss eines Schreibens: letzter Absatz (wenn angegeben, noch nicht gesetzt), Gruß, Namen und Anlagen als ein Block, damit
 * Gruß und Unterschrift nie allein auf einer Seite stehen.
 */
export function setzeBriefSchluss(satz: PdfSatz, s: { letzterAbsatz?: string; gruss: string; unterschrift: readonly string[]; bild?: Uint8Array; anlagen?: readonly string[] }): void {
  satz.zusammenhalten([
    ...(s.letzterAbsatz !== undefined ? [{ art: "absatz" as const, text: s.letzterAbsatz }] : []),
    { art: "absatz", text: s.gruss, optionen: { ausrichtung: "left", abstandDanach: s.bild ? 6 : 30 } },
    ...(s.bild ? [{ art: "bild" as const, daten: s.bild, ...UNTERSCHRIFT_MASSE }, { art: "abstand" as const, pt: 4 }] : []),
    { art: "absatz", text: s.unterschrift.join("\n"), optionen: { ausrichtung: "left", abstandDanach: s.anlagen?.length ? 12 : undefined } },
    ...(s.anlagen?.length ? [{ art: "absatz" as const, text: `Anlagen: ${s.anlagen.join(", ")}`, optionen: { ausrichtung: "left" as const, groesse: GROESSE.klein, farbe: FARBE.gedaempft } }] : []),
  ]);
}
