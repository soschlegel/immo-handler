// PDF einer Auswertung für Steuerberater oder Bank (Paket „auswertungen“): dieselben Bausteine wie die Seite (`stelleDar`), Grafiken als
// Vektoren. Kopf mit Umfang, Zeitraum, Sicht und Stand; Hinweis „keine Steuerberatung“ im Kasten und auf jeder Seite.

import { fehlendes, HINWEIS_KEINE_BERATUNG, stelleDar, umfangSatz, type Baustein, type TabellenDaten } from "@/lib/auswertungen/darstellung";
import type { Auswertung } from "@/lib/auswertungen/typen";
import { zeitraumText } from "@/lib/auswertungen/wahl";
import { formatiereDatum } from "@/lib/datum";
import { GROESSE, PdfSatz } from "@/server/pdf/satz";
import { diagrammHoehe, setzeDiagramm } from "./diagramm-pdf";

function setzeTabelle(satz: PdfSatz, t: TabellenDaten) {
  // Erste Spalte breiter, außer bei Jahr und Monat; sieben Spalten in kleinerer Schrift, damit Beträge nicht umbrechen
  const viele = t.spalten.length > 6;
  const erste = ["Jahr", "Monat"].includes(t.spalten[0].titel) ? 1.1 : t.spalten.length > 5 ? 1.7 : 2;
  satz.tabelle({
    spalten: t.spalten.map((s, i) => ({ titel: s.titel, anteil: i === 0 ? erste : s.text ? 1.2 : 1, ausrichtung: i === 0 || s.text ? "left" : "right" })),
    zeilen: t.zeilen.map((z) => z.zellen),
    fettZeilen: t.zeilen.flatMap((z, i) => (z.fett ? [i] : [])),
    groesse: viele ? 7.2 : GROESSE.klein,
  });
}

function setzeBaustein(satz: PdfSatz, b: Baustein) {
  if (b.art === "leer") satz.absatz(b.titel, { ausrichtung: "left" });
  else if (b.art === "kennzahlen") {
    satz.ueberschrift("Auf einen Blick", { folgeZeilen: 6 });
    satz.tabelle({
      spalten: [{ titel: "Kennzahl", anteil: 2 }, { titel: "Wert", anteil: 1.4, ausrichtung: "right" }, { titel: "Bezug", anteil: 2.6 }],
      zeilen: b.eintraege.map((k) => [k.titel, k.wert, [k.zusatz, k.umfang].filter(Boolean).join(", ")]),
      groesse: GROESSE.klein,
    });
  } else if (b.art === "umfang") {
    satz.ueberschrift(b.titel);
    for (const e of b.eintraege) satz.absatz(umfangSatz(e), { ausrichtung: "left", groesse: GROESSE.klein });
  } else if (b.art === "text") {
    if (b.titel) satz.ueberschrift(b.titel);
    for (const s of b.saetze) satz.absatz(s, { ausrichtung: "left" });
  } else {
    // Überschrift, Text und Grafik bleiben zusammen auf einer Seite
    const text = b.text ? satz.absatzHoehe(b.text, { ausrichtung: "left", groesse: GROESSE.klein }) : 0;
    if (b.art === "diagramm") satz.stelleSicher(satz.ueberschriftHoehe(b.titel) + text + diagrammHoehe(satz, b.diagramm));
    satz.ueberschrift(b.titel, { folgeZeilen: b.art === "tabelle" ? 7 : 1 });
    if (b.text) satz.absatz(b.text, { ausrichtung: "left", groesse: GROESSE.klein });
    if (b.art === "diagramm") setzeDiagramm(satz, b.diagramm);
    if (b.tabelle) setzeTabelle(satz, b.tabelle);
  }
}

export async function auswertungPdf(a: Auswertung, o: { erstelltAm?: Date } = {}): Promise<Buffer> {
  const d = stelleDar(a);
  const zeitraum = zeitraumText(a.wahl);
  const wer = [a.bereichTitel, a.eigentuemer?.name].filter(Boolean).join(" · ");
  const satz = new PdfSatz({
    titel: `${d.titel} ${zeitraum} – ${wer}`,
    kopfzeile: `${d.titel} ${zeitraum} · ${wer}`,
    fusszeile: `Stand ${formatiereDatum(a.stand)} · ${HINWEIS_KEINE_BERATUNG}`,
    thema: "Auswertung",
    erstelltAm: o.erstelltAm ?? new Date(),
  });
  satz.titel(d.titel, `Auswertung ${zeitraum}`);
  satz.tabelle({
    spalten: [{ anteil: 1, fett: true }, { anteil: 4 }],
    rahmen: false,
    zeilen: [
      ["Umfang", a.bereichTitel],
      ...(a.eigentuemer ? [["Eigentümer", `${a.eigentuemer.name} (alle Beträge mit seinem Anteil am jeweiligen Ort)`]] : []),
      ["Zeitraum", `${zeitraum}${a.laufendesJahr ? `, das Jahr ${a.wahl.bis} bis heute` : ""}`],
      ["Sicht", d.sicht],
      ["Stand", formatiereDatum(a.stand)],
    ],
  });
  satz.hinweisKasten("Hinweis", [HINWEIS_KEINE_BERATUNG, ...a.hinweise], { groesse: GROESSE.klein });
  for (const b of d.bausteine) setzeBaustein(satz, b);
  const fehlt = fehlendes(d);
  if (fehlt.length > 0) {
    satz.ueberschrift("Fehlende Angaben");
    for (const f of fehlt) satz.absatz(f, { ausrichtung: "left", groesse: GROESSE.klein });
  }
  satz.ueberschrift("So gerechnet", { folgeZeilen: 4 });
  for (const e of d.erklaerungen) satz.absatz(e, { ausrichtung: "left", groesse: GROESSE.klein, abstandDanach: 3 });
  return satz.alsBuffer();
}
