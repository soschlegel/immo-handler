// Mieterhöhungsverlangen als PDF (Paket „mieterhoehung“): das Schreiben über `setzeBrief`, dahinter auf eigener Seite die
// vorbereitete Zustimmungserklärung zum Unterschreiben. Texte: src/lib/mieterhoehung/schreiben.ts.

import type { Verlangen } from "@/lib/mieterhoehung/schreiben";
import { briefSatz, setzeBrief } from "./brief";

export async function verlangenAlsPdf(v: Verlangen, o: { erstelltAm?: Date; unterschrift?: Uint8Array } = {}): Promise<Buffer> {
  const satz = briefSatz(v.brief, { thema: "Mieterhöhungsverlangen", erstelltAm: o.erstelltAm });
  setzeBrief(satz, v.brief, o.unterschrift);
  const z = v.zustimmung;
  satz.neueSeite();
  satz.absatz(z.empfaenger.join("\n"), { ausrichtung: "left", abstandDanach: 26 });
  satz.ueberschrift(z.titel, { folgeZeilen: 4 });
  for (const absatz of z.absaetze) satz.absatz(absatz, { ausrichtung: "left", abstandDanach: 10 });
  satz.abstand(16);
  satz.unterschriften(z.mieter.flatMap((name) => [{ beschriftung: "Ort, Datum" }, { beschriftung: "Unterschrift", name }]));
  return satz.alsBuffer();
}
