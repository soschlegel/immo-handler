import { describe, expect, it } from "vitest";
import { PdfSatz } from "./satz";
import { lesePdf, testPng } from "./test-hilfe";

function beispiel(absaetze: number) {
  const satz = new PdfSatz({ titel: "Testdokument", kopfzeile: "Kopf – Prüfung", fusszeile: "Stand 1.0", erstelltAm: new Date(0) });
  satz.titel("Überschrift mit Umlauten äöü ÄÖÜ ß", "Unterzeile § 535 BGB, 1.234,56 €");
  for (let i = 1; i <= absaetze; i++) {
    satz.ueberschrift(`§ ${i} Abschnitt`);
    satz.absatz(`Absatz ${i}: „Zitat“ – Gedankenstrich, Beträge in € und Verweise auf § ${i}. `.repeat(6), { marke: "(1)" });
  }
  return satz;
}

describe("PdfSatz", () => {
  it("erzeugt ein gültiges A4-PDF mit Metadaten, Kopf- und Fußzeile und korrekten Sonderzeichen", async () => {
    const pdf = await beispiel(2).alsBuffer();
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    const { seiten, text, titel, sprache } = await lesePdf(pdf);
    expect(seiten).toHaveLength(1);
    expect(titel).toBe("Testdokument");
    expect(sprache).toBe("de-DE");
    expect(text).toContain("äöü ÄÖÜ ß");
    expect(text).toContain("§ 535 BGB");
    expect(text).toContain("1.234,56 €");
    expect(text).toContain("„Zitat“");
    expect(text).toContain("Kopf – Prüfung");
    expect(text).toContain("Seite 1 von 1");
    expect(text).toContain("Stand 1.0");
  });

  it("bricht um, zählt „Seite x von y“ und lässt keine Überschrift allein am Seitenende", async () => {
    const satz = beispiel(14);
    const pdf = await satz.alsBuffer();
    const { seiten } = await lesePdf(pdf);
    expect(seiten.length).toBeGreaterThan(2);
    seiten.forEach((s, i) => expect(s).toContain(`Seite ${i + 1} von ${seiten.length}`));
    for (const s of seiten) {
      // Die letzte Überschrift einer Seite hat auf derselben Seite noch ihren Absatz.
      const letzte = [...s.matchAll(/§ (\d+) Abschnitt/g)].at(-1);
      if (letzte) expect(s).toContain(`Absatz ${letzte[1]}:`);
    }
  });

  it("setzt Abschnitte ohne Zählung, Tabellen mit wiederholtem Kopf, Listen, Kasten, Bild und Unterschriften", async () => {
    const satz = new PdfSatz({ titel: "Bausteine", kopfzeile: "Hinweisblatt", nummeriert: false });
    satz.hinweisKasten("Hinweis", ["Erster Absatz im Kasten.", "Zweiter Absatz."]);
    satz.beginneAbschnitt({ kopfzeile: "Hauptteil", nummeriert: true });
    satz.ueberschrift("Tabelle");
    satz.tabelle({
      spalten: [{ titel: "Nr.", anteil: 1 }, { titel: "Kostenart", anteil: 6 }, { titel: "Betrag", anteil: 2, ausrichtung: "right" }],
      zeilen: Array.from({ length: 70 }, (_, i) => [String(i + 1), `Zeile ${i + 1} mit etwas längerem Text`, "12,00 €"]),
    });
    satz.liste(["erster Punkt", "zweiter Punkt"], { nummeriert: true });
    satz.bild(testPng(40, 20), { breite: 200, beschriftung: "Ein Bild" });
    satz.unterschriften([
      { beschriftung: "Vermieter", name: "Max Muster", vorbelegt: "Berlin, 19.12.2026" },
      { beschriftung: "Mieterin", name: "Erika Muster" },
      { beschriftung: "Mieter", name: "Hans Muster" },
    ]);
    const { seiten } = await lesePdf(await satz.alsBuffer());
    expect(seiten.length).toBeGreaterThanOrEqual(3);
    expect(seiten[0]).toContain("Hinweisblatt");
    expect(seiten[0]).not.toContain("Seite 1 von");
    const nummeriert = seiten.length - 1;
    expect(seiten[1]).toContain(`Seite 1 von ${nummeriert}`);
    // Kopf der Tabelle auf jeder Seite, auf der sie weiterläuft.
    const mitZeilen = seiten.filter((s) => /Zeile \d+ mit/.test(s));
    expect(mitZeilen.length).toBeGreaterThan(1);
    for (const s of mitZeilen) expect(s).toContain("Kostenart");
    const text = seiten.join("\n");
    expect(text).toContain("Zeile 70 mit");
    expect(text).toContain("Ein Bild");
    expect(text).toContain("Erika Muster");
    expect(text).toContain("Berlin, 19.12.2026");
  });
});
