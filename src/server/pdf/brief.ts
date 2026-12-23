// Setzt ein Schreiben (src/lib/schreiben/brief.ts) als PDF (Paket „kaution“): Zahlungserinnerung, Mahnung und
// Abrechnung der Mietkaution. Aufbau wie das Anschreiben der Nebenkostenabrechnung: Absenderzeile, Empfänger, Datum,
// Betreff, Anrede, Absätze, Tabelle mit Summen, Absätze, Gruß, Unterschrift; Fußzeile mit Mustertext und Stand.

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
  for (const absatz of b.vorTabelle) satz.absatz(absatz);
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
  for (const absatz of b.nachTabelle) satz.absatz(absatz);
  satz.stelleSicher(satz.textzeile * (3 + b.unterschrift.length));
  satz.absatz(b.gruss, { ausrichtung: "left", abstandDanach: 18 });
  satz.absatz(b.unterschrift.join("\n"), { ausrichtung: "left" });
  return satz.alsBuffer();
}
