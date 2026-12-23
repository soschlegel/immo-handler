// Setzt ein Schreiben (src/lib/schreiben/brief.ts) als PDF (Paket „kaution“): Zahlungserinnerung, Mahnung und
// Abrechnung der Mietkaution. Aufbau wie das Anschreiben der Nebenkostenabrechnung: Absenderzeile, Empfänger, Datum,
// Betreff, Anrede, Absätze, Tabelle mit Summen, Absätze, Gruß, Unterschrift; Fußzeile mit Mustertext und Stand.
// Der letzte Absatz, der Gruß und die Namen bleiben auf einer Seite (Paket „umbruch“, `setzeBriefSchluss`).

import type { Brief } from "@/lib/schreiben/brief";
import { FARBE, PdfSatz } from "./satz";

export async function briefAlsPdf(b: Brief, o: { thema: string; erstelltAm?: Date }): Promise<Buffer> {
  const satz = new PdfSatz({
    titel: b.betreff,
    thema: o.thema,
    stichwoerter: `${o.thema}, ${b.fusszeile}`,
    kopfzeile: b.absender[0] ?? o.thema,
    fusszeile: b.fusszeile,
    nummeriert: true,
    erstelltAm: o.erstelltAm,
  });
  if (b.absender.length) satz.absatz(b.absender.join(" · "), { ausrichtung: "left", farbe: FARBE.gedaempft, abstandDanach: 14 });
  satz.absatz(b.empfaenger.join("\n"), { ausrichtung: "left", abstandDanach: 18 });
  satz.absatz(b.datum, { ausrichtung: "right", abstandDanach: 12 });
  satz.ueberschrift(b.betreff, { folgeZeilen: 4 });
  satz.absatz(b.anrede, { ausrichtung: "left" });
  // Ohne Tabelle und ohne Absätze danach ist der letzte Absatz vor der Tabelle der letzte vor dem Gruß.
  const ohneNach = !b.tabelle && b.nachTabelle.length === 0;
  for (const absatz of ohneNach ? b.vorTabelle.slice(0, -1) : b.vorTabelle) satz.absatz(absatz);
  if (b.tabelle) {
    const t = b.tabelle;
    satz.tabelle({
      spalten: t.spalten.map((s) => ({ titel: s.titel, anteil: s.anteil, ausrichtung: s.rechts ? "right" : "left" })),
      zeilen: t.zeilen,
      groesse: 8.8,
    });
    if (t.summen.length) {
      const rest = t.spalten.slice(0, -1).reduce((s, x) => s + x.anteil, 0);
      const letzte = t.spalten.at(-1)?.anteil ?? 1;
      satz.tabelle({ spalten: [{ anteil: rest, fett: true }, { anteil: letzte, ausrichtung: "right", fett: true }], zeilen: t.summen, rahmen: false });
    }
    satz.abstand(6);
  }
  for (const absatz of b.nachTabelle.slice(0, -1)) satz.absatz(absatz);
  setzeBriefSchluss(satz, { letzterAbsatz: ohneNach ? b.vorTabelle.at(-1) : b.nachTabelle.at(-1), gruss: b.gruss, unterschrift: b.unterschrift });
  return satz.alsBuffer();
}

/**
 * Schluss eines Schreibens: letzter Absatz (wenn angegeben, noch nicht gesetzt), Gruß und Namen als ein Block, damit
 * Gruß und Unterschrift nie allein auf einer Seite stehen. Für alle Schreiben mit Grußformel (auch das Anschreiben
 * der Nebenkostenabrechnung).
 */
export function setzeBriefSchluss(satz: PdfSatz, s: { letzterAbsatz?: string; gruss: string; unterschrift: readonly string[] }): void {
  satz.zusammenhalten([
    ...(s.letzterAbsatz !== undefined ? [{ art: "absatz" as const, text: s.letzterAbsatz }] : []),
    { art: "absatz", text: s.gruss, optionen: { ausrichtung: "left", abstandDanach: 18 } },
    { art: "absatz", text: s.unterschrift.join("\n"), optionen: { ausrichtung: "left" } },
  ]);
}
