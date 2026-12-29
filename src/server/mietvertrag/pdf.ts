// Setzt einen zusammengesetzten Mietvertrag als PDF: Kopfzeile, „Seite x von y“, Paragraphen, Anlagen und Unterschriftsfelder. Der
// Aufhebungsvertrag (Paket „kuendigung“) nutzt denselben Satz und stellt ein Hinweisblatt voran (nicht Teil des Vertrags, ohne Seitenzahl);
// beim Mietvertrag entfällt es (Entscheidung des Eigentümers, Paket „vertragpdf“), damit das PDF direkt weitergegeben werden kann.

import type { Tabelle, Vertrag } from "@/lib/mietvertrag/vertrag";
import { absatzMarke } from "@/lib/mietvertrag/vertrag";
import { FARBE, PdfSatz } from "@/server/pdf/satz";
import { UNTERSCHRIFT_MASSE } from "@/server/pdf/satz-typen";

export interface PdfOptionen {
  /** Kurzbezeichnung der Mietsache für Kopfzeile und Metadaten. */
  mietsache: string;
  erstelltAm?: Date;
  /** anderer Vertrag als der Mietvertrag */
  muster?: VertragsMuster;
  /** Paket „neuvermietung“: Entwurf zum Vorlegen – auf jeder Seite gekennzeichnet und ohne Unterschriftsfelder */
  entwurf?: boolean;
  /**
   * Paket „vertragpdf“: Unterschriftsbild im Feld des (einzigen) Vermieters, mit dessen Ort und Datum. Ob es darf, entscheidet
   * src/lib/unterschrift/arten.ts, geladen wird es nur über den Einsetzer.
   */
  unterschrift?: VertragsUnterschrift;
}

export interface VertragsUnterschrift {
  bild: Uint8Array;
  ortDatum: string;
}

export const ENTWURF_KENNZEICHEN = "Entwurf – nicht unterschrieben";
export const ENTWURF_SATZ =
  "Dies ist ein Entwurf zur Ansicht, zum Beispiel zur Vorlage bei einer Stelle, die die Miete übernehmen soll. Er ist nicht unterschrieben und bindet niemanden. Ein Mietvertrag kommt erst zustande, wenn beide Seiten einen Vertrag unterschrieben haben.";

export interface VertragsMuster {
  /** Thema in den Angaben des Dokuments */
  thema: string;
  /** Name in Stichwörtern und Kopfzeile des Hinweisblatts, z. B. „Mietvertrag“ */
  name: string;
  /** Seite vor dem Vertrag; ohne Angabe beginnt das PDF mit dem Vertrag */
  hinweisblatt?: { titel: string; kennzeichnung: string; absaetze: readonly string[] };
}

const MIETVERTRAG: VertragsMuster = { thema: "Wohnraummietvertrag", name: "Mietvertrag" };

function tabelle(satz: PdfSatz, t: Tabelle, einzug: number) {
  satz.tabelle({
    einzug,
    spalten: t.spalten.map((s) => ({ titel: s.titel || undefined, anteil: s.anteil, ausrichtung: s.rechts ? "right" : "left" })),
    zeilen: t.zeilen,
  });
}

export async function mietvertragAlsPdf(v: Vertrag, o: PdfOptionen): Promise<Buffer> {
  const muster = o.muster ?? MIETVERTRAG;
  const kopf = o.mietsache ? `${v.titel} – ${o.mietsache}` : v.titel;
  const vertragsRahmen = { fusszeile: `Fassung ${v.vorlage.version}, Stand ${v.vorlage.stand}`, nummeriert: true };
  if (o.entwurf) {
    const entwurf = new PdfSatz({ titel: `${ENTWURF_KENNZEICHEN}: ${kopf}`, thema: muster.thema, stichwoerter: `${muster.name}, Entwurf, Vorlage ${v.vorlage.version}`, kopfzeile: `${ENTWURF_KENNZEICHEN} · ${kopf}`, ...vertragsRahmen, wasserzeichen: "ENTWURF", erstelltAm: o.erstelltAm });
    setzeInhalt(entwurf, v, { entwurf: true });
    return entwurf.alsBuffer();
  }
  const angaben = { titel: kopf, thema: muster.thema, stichwoerter: `${muster.name}, Vorlage ${v.vorlage.version}`, erstelltAm: o.erstelltAm };
  let satz: PdfSatz;
  if (muster.hinweisblatt) {
    satz = new PdfSatz({ ...angaben, kopfzeile: `Hinweisblatt – nicht Teil des ${muster.name}s`, nummeriert: false });
    satz.titel(muster.hinweisblatt.titel, muster.hinweisblatt.kennzeichnung);
    satz.hinweisKasten("Muster – keine Rechtsberatung", [...muster.hinweisblatt.absaetze]);
    satz.beginneAbschnitt({ kopfzeile: kopf, ...vertragsRahmen });
  } else {
    satz = new PdfSatz({ ...angaben, kopfzeile: kopf, ...vertragsRahmen });
  }
  setzeInhalt(satz, v, { unterschrift: o.unterschrift });
  return satz.alsBuffer();
}

/** Der Vertrag selbst; beim Entwurf steht statt der Unterschriftsfelder der Hinweis, dass nichts unterschrieben ist. */
function setzeInhalt(satz: PdfSatz, v: Vertrag, { entwurf = false, unterschrift }: { entwurf?: boolean; unterschrift?: VertragsUnterschrift }): void {
  satz.titel(v.titel, entwurf ? ENTWURF_KENNZEICHEN : undefined);
  satz.absatz("Zwischen", { ausrichtung: "left" });
  satz.tabelle({
    spalten: [
      { anteil: 1.2, fett: true },
      { anteil: 4.8 },
    ],
    zeilen: [["Vermieter", v.parteien.vermieter.join("\n")]],
    rahmen: false,
  });
  satz.absatz(v.parteien.mehrereVermieter ? "– nachfolgend gemeinsam „Vermieter“ –" : "– nachfolgend „Vermieter“ –", { ausrichtung: "left", farbe: FARBE.gedaempft });
  satz.absatz("und", { ausrichtung: "left" });
  satz.tabelle({
    spalten: [
      { anteil: 1.2, fett: true },
      { anteil: 4.8 },
    ],
    zeilen: v.parteien.mieter.map((m, i) => [v.parteien.mieter.length > 1 ? `Mieter ${i + 1}` : "Mieter", m.join("\n")]),
    rahmen: false,
  });
  satz.absatz(
    v.parteien.mieter.length > 1 ? "– nachfolgend gemeinsam „Mieter“ –" : "– nachfolgend „Mieter“ –",
    { ausrichtung: "left", farbe: FARBE.gedaempft },
  );
  satz.absatz(v.einleitung ?? "schließen folgenden Mietvertrag:", { ausrichtung: "left", abstandDanach: 8 });

  // Anlagen und Unterschriften bleiben mit dem letzten Paragraphen zusammen, damit die Unterschriften nicht
  // allein auf einer Seite stehen.
  // Das erste Feld ist das des Vermieters; mit Bild sind die Felder so hoch, dass es so groß steht wie in den anderen Schreiben.
  const felder = v.unterschriften.map((u, i) => ({ beschriftung: u.beschriftung, name: u.name, ...(unterschrift && i === 0 ? { bild: unterschrift.bild, bildMax: UNTERSCHRIFT_MASSE } : {}) }));
  const hoehe = unterschrift ? UNTERSCHRIFT_MASSE.maxHoehe + 6 : undefined;
  const schlussHoehe = satz.unterschriftenHoehe(felder, { hoehe }) + satz.textzeile * (v.anlagen.length + (unterschrift ? 8 : 7));
  for (const p of v.paragraphen) {
    if (p === v.paragraphen.at(-1)) {
      const noetig = 40 + p.absaetze.reduce((s, a, i) => s + satz.absatzHoehe(a.text, { marke: !!absatzMarke(p, i) }), 0) + schlussHoehe;
      if (noetig < satz.seitenhoehe) satz.stelleSicher(noetig);
    }
    satz.ueberschrift(`§ ${p.nummer} ${p.titel}`);
    p.absaetze.forEach((a, i) => {
      const marke = absatzMarke(p, i);
      satz.absatz(a.text, { marke, abstandDanach: a.liste || a.tabelle ? 3 : 5 });
      if (a.liste) satz.liste(a.liste, { einzug: marke ? 22 : 0 });
      if (a.tabelle) tabelle(satz, a.tabelle, marke ? 22 : 0);
    });
  }

  const linie = "______________________________";
  const ortDatum = [v.abschluss.ort, v.abschluss.datum].filter(Boolean).join(", ");
  // Mit Bild unterschreibt der Vermieter am Tag des Erzeugens. Hat die App das Datum ergänzt, gilt es nur für ihn; der Mieter trägt seins selbst ein.
  const zeilen = !unterschrift
    ? [`Ort, Datum: ${ortDatum || linie}`]
    : v.abschluss.ort && v.abschluss.datum
      ? [`Ort, Datum: ${ortDatum}`]
      : [`Ort, Datum (Vermieter): ${unterschrift.ortDatum}`, `Ort, Datum (Mieter): ${linie}`];
  satz.stelleSicher(schlussHoehe);
  if (v.anlagen.length) {
    satz.ueberschrift("Anlagen", { ebene: 2, folgeZeilen: v.anlagen.length });
    satz.liste(v.anlagen, { nummeriert: true, einzug: 0 });
  }
  if (entwurf) {
    satz.hinweisKasten(ENTWURF_KENNZEICHEN, [ENTWURF_SATZ]);
    return;
  }
  // Überschrift, Satz „Ort, Datum“ und Unterschriftsfelder bleiben auch bei vielen Parteien zusammen (Paket „umbruch“).
  satz.zusammenhalten([
    { art: "ueberschrift", text: "Unterschriften", ebene: 2 },
    ...zeilen.map((text) => ({ art: "absatz" as const, text, optionen: { ausrichtung: "left" as const, abstandDanach: 4 } })),
    { art: "unterschriften", felder, spalten: 2, hoehe },
  ]);
}
