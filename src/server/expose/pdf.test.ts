import { describe, expect, it } from "vitest";
import { lesePdf, testPng } from "@/server/pdf/test-hilfe";
import { exposeAlsPdf, type ExposePdfDaten } from "./pdf";

const normal = (s: string) => s.replace(/\u00a0/g, " ").replace(/\s+/g, " ");

function daten(o: Partial<ExposePdfDaten> = {}): ExposePdfDaten {
  return {
    titel: "Helle Wohnung mit Balkon",
    unterzeile: "Lindenweg 3, 12345 Musterstadt · 2. OG",
    stand: "20.12.2026",
    titelbild: testPng(400, 300),
    eckdaten: [
      ["Art", "Wohnung"],
      ["Wohnfläche", "65,5 m²"],
    ],
    texte: [
      { titel: "Objektbeschreibung", text: "Größe, Küche, Bäder – Umlaute äöüß.\n\nZweiter Absatz." },
      { titel: "Ausstattung", text: null, liste: ["Balkon", "Keller"] },
      { titel: "Lage", text: null },
    ],
    fotos: Array.from({ length: 7 }, (_, i) => ({ daten: testPng(40 + i, 30), beschriftung: `Foto ${i + 1}` })),
    grundriss: testPng(300, 200, [250, 250, 250]),
    energieausweis: [["Energieausweis", "liegt noch nicht vor"]],
    kontakt: { name: "Vera Vermieter", telefon: "0123 456", email: null },
    rundgangUrl: "https://rundgang.example.com/x",
    erstelltAm: new Date("2026-12-20T10:00:00Z"),
    ...o,
  };
}

describe("Exposé als PDF", () => {
  it("enthält alle Abschnitte, Umlaute, Metadaten; leere Abschnitte entfallen", async () => {
    const pdf = await lesePdf(await exposeAlsPdf(daten()));
    const text = normal(pdf.text);
    expect(pdf.titel).toBe("Exposé – Helle Wohnung mit Balkon");
    expect(pdf.sprache).toBe("de-DE");
    for (const t of ["Eckdaten", "65,5 m²", "Umlaute äöüß", "Ausstattung", "Balkon", "Fotos", "Foto 7", "Grundriss", "liegt noch nicht vor", "Virtueller Rundgang", "Telefon 0123 456", "Stand 20.12.2026"]) {
      expect(text).toContain(t);
    }
    expect(text).not.toContain("Lage");
  });

  it("lange Texte laufen über mehrere Seiten, Überschriften stehen nie allein am Seitenende", async () => {
    const lang = Array.from({ length: 14 }, (_, i) => `Absatz ${i + 1}: ${"Ein ruhiger, heller Raum mit viel Platz. ".repeat(12)}`).join("\n\n");
    const pdf = await lesePdf(await exposeAlsPdf(daten({ texte: [{ titel: "Objektbeschreibung", text: lang }, { titel: "Lage", text: "Ruhig." }] })));
    expect(pdf.seiten.length).toBeGreaterThan(3);
    for (const seite of pdf.seiten) {
      const zeilen = normal(seite).trim();
      // Keine Seite endet mit einer Überschrift vor der Fußzeile.
      expect(zeilen).not.toMatch(/(Lage|Fotos|Grundriss|Energieausweis|Kontakt) Stand 20\.12\.2026 · Angaben ohne Gewähr/);
    }
  });

  it("Stellplatz: ohne Energieausweis-Abschnitt, ohne Fotos und Rundgang", async () => {
    const pdf = await lesePdf(
      await exposeAlsPdf(daten({ titelbild: null, fotos: [], grundriss: null, energieausweis: null, rundgangUrl: null, kontakt: null })),
    );
    const text = normal(pdf.text);
    expect(text).not.toContain("Energieausweis");
    expect(text).not.toContain("Rundgang");
    expect(pdf.seiten).toHaveLength(1);
  });
});
